import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = dirname(fileURLToPath(import.meta.url));
export const roles = JSON.parse(await readFile(join(root, 'roles.json'), 'utf8'));
export const glyphs = JSON.parse(await readFile(join(root, 'glyphs.json'), 'utf8'));
const frame = '<rect x="1.5" y="1.5" width="29" height="29" rx="7" fill="var(--surface)" stroke="var(--accent)" stroke-width="2"/><g transform="translate(6.5 6.5) scale(0.79)" fill="none" stroke="var(--accent)" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round">';
const colors = { light: { surface: '#ffffff', mark: '#111111' }, dark: { surface: '#1c1c1e', mark: '#f2f2f2' } };

function safeName(name) { return String(name ?? '').replace(/[&<>"']/g, '').trim(); }
function monogram(name) {
  const words = safeName(name).split(/\s+/).filter(Boolean);
  return (words.length > 1 ? words.map(x => x[0]).join('') : (words[0] ?? 'O').slice(0, 2)).toUpperCase().slice(0, 2) || 'O';
}
function drawGlyph(glyph) {
  return glyphs[glyph].map(item => {
    if (/^(circle|ellipse|rect)\b/.test(item)) return `<${item}/>`;
    if (/^M/.test(item)) return `<path d="${item}"/>`;
    return `<${item}/>`;
  }).join('');
}
export function generate({ name, role, glyph, theme = 'auto' }) {
  const roleKnown = Boolean(roles[role]);
  const family = roles[role] ?? roles.harness;
  const selected = glyph ?? family.glyph;
  const monogramMode = selected === 'monogram' || !glyphs[selected] || !roleKnown;
  const art = monogramMode ? `<text x="16" y="20" text-anchor="middle" font-family="system-ui,sans-serif" font-size="12" font-weight="700" fill="var(--accent)" stroke="none">${monogram(name)}</text>` : drawGlyph(selected);
  const accentLight = family.light;
  const accentDark = family.dark;
  const css = theme === 'light'
    ? `:root{--surface:#fff;--accent:${accentLight}}`
    : theme === 'dark'
      ? `:root{--surface:#1c1c1e;--accent:${accentDark}}`
      : `:root{--surface:#fff;--accent:${accentLight}}@media(prefers-color-scheme:dark){:root{--surface:#1c1c1e;--accent:${accentDark}}}`;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><style>${css}</style>${frame}${art}</g></svg>`;
  if (Buffer.byteLength(svg, 'utf8') > 1024) throw new Error('Generated SVG exceeds 1024 bytes');
  return svg;
}

export async function generateFiles({ name, role, glyph, out = '.', theme = 'auto', png = false }) {
  const dir = resolve(out);
  await mkdir(dir, { recursive: true });
  if (theme === 'auto') await writeFile(join(dir, 'logo.svg'), generate({ name, role, glyph, theme }));
  else {
    await writeFile(join(dir, 'logo-light.svg'), generate({ name, role, glyph, theme: 'light' }));
    await writeFile(join(dir, 'logo-dark.svg'), generate({ name, role, glyph, theme: 'dark' }));
  }
  if (png) await renderPng(dir, name, role, glyph);
}

async function renderPng(dir, name, role, glyph) {
  let playwright;
  const custom = process.env.PLAYWRIGHT_MODULE;
  if (custom) playwright = await import(custom);
  else {
    try { playwright = await import('playwright'); }
    catch { playwright = createRequire(join(root, 'package.json'))('/home/marvin/marvinzhang.dev/node_modules/playwright'); }
  }
  const browser = await playwright.chromium.launch({ headless: true });
  try {
    for (const theme of ['light', 'dark']) for (const size of [16, 32, 64]) {
      const page = await browser.newPage({ viewport: { width: size, height: size }, deviceScaleFactor: 1, colorScheme: theme });
      await page.setContent(generate({ name, role, glyph, theme }));
      await page.locator('svg').screenshot({ path: join(dir, `favicon-${size}-${theme}.png`) });
      await page.close();
    }
  } finally { await browser.close(); }
}

function args(argv) {
  const out = {};
  for (let i = 0; i < argv.length; i++) {
    const key = argv[i];
    if (key === '--png') out.png = true;
    else if (key.startsWith('--')) out[key.slice(2)] = argv[++i];
  }
  return out;
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const input = args(process.argv.slice(2));
  if (!input.name || !input.role) throw new Error('Usage: node generate.mjs --name <name> --role <role> [--glyph <glyph>] [--theme auto|light|dark] [--out <dir>] [--png]');
  if (!['auto', 'light', 'dark'].includes(input.theme ?? 'auto')) throw new Error('Theme must be auto, light, or dark');
  await generateFiles(input);
}
