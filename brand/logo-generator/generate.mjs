import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = dirname(fileURLToPath(import.meta.url));
export const roles = JSON.parse(await readFile(join(root, 'roles.json'), 'utf8'));
export const { patterns, fallback, reserved } = JSON.parse(await readFile(join(root, 'patterns.json'), 'utf8'));
export const GRID = Object.freeze({ x: [2, 11, 23], y: [2, 11, 23], width: [7, 10, 7], height: [7, 10, 7] });

function validatePattern(value) {
  if (typeof value !== 'string' || !/^[01]{3}\/[01]{3}\/[01]{3}$/.test(value)) throw new Error(`Invalid 3x3 pattern: ${value}`);
  if (reserved.includes(value)) throw new Error('The Onsager AI reference pattern is reserved');
  return value;
}

export function resolvePattern({ name, role, pattern }) {
  if (pattern === undefined) {
    const index = createHash('sha256').update(`${name}${role}`).digest().readUInt32BE(0) % fallback.length;
    return fallback[index];
  }
  return validatePattern(patterns[pattern] ?? pattern);
}

function escapeXml(value) {
  return String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&apos;');
}

function svgFor(name, family, pattern, theme) {
  const label = escapeXml(name);
  const color = theme === 'dark' ? family.dark : family.light;
  const colorStyle = theme === 'auto'
    ? `:root{color:${family.light}}@media(prefers-color-scheme:dark){:root{color:${family.dark}}}`
    : '';
  const rects = pattern.split('/').flatMap((row, r) => [...row].flatMap((bit, c) => bit === '1'
    ? [`<rect x="${GRID.x[c]}" y="${GRID.y[r]}" width="${GRID.width[c]}" height="${GRID.height[r]}"/>`]
    : [])).join('');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" width="32" height="32" role="img" aria-label="${label}"><title>${label}</title>${colorStyle ? `<style>${colorStyle}</style>` : ''}<g fill="${theme === 'auto' ? 'currentColor' : color}">${rects}</g></svg>`;
  if (Buffer.byteLength(svg, 'utf8') > 1024) throw new Error('Generated SVG exceeds 1024 bytes');
  return svg;
}

export function generate({ name, role, pattern, theme = 'auto' }) {
  if (!name || !roles[role]) throw new Error('A name and known role family are required');
  if (!['auto', 'light', 'dark'].includes(theme)) throw new Error('Theme must be auto, light, or dark');
  return svgFor(name, roles[role], resolvePattern({ name, role, pattern }), theme);
}

export async function generateFiles({ name, role, pattern, out = '.', theme = 'auto', png = false }) {
  const dir = resolve(out);
  await mkdir(dir, { recursive: true });
  const selected = resolvePattern({ name, role, pattern });
  if (theme === 'auto') await writeFile(join(dir, 'logo.svg'), svgFor(name, roles[role], selected, 'auto'));
  else await writeFile(join(dir, `logo-${theme}.svg`), svgFor(name, roles[role], selected, theme));
  if (png) await renderPng(dir, name, role, selected);
}

async function renderPng(dir, name, role, pattern) {
  const modulePath = process.env.PLAYWRIGHT_MODULE ?? '/home/marvin/marvinzhang.dev/node_modules/playwright/index.mjs';
  const { chromium } = await import(modulePath);
  const browser = await chromium.launch({ headless: true });
  try {
    for (const theme of ['light', 'dark']) for (const size of [16, 32, 64]) {
      const page = await browser.newPage({ viewport: { width: size, height: size }, deviceScaleFactor: 1, colorScheme: theme });
      await page.setContent(svgFor(name, roles[role], pattern, theme));
      await page.locator('svg').evaluate((svg, pixels) => {
        svg.setAttribute('width', pixels);
        svg.setAttribute('height', pixels);
      }, size);
      await page.locator('svg').screenshot({ path: join(dir, `favicon-${size}-${theme}.png`) });
      await page.close();
    }
  } finally { await browser.close(); }
}

function parseArgs(argv) {
  const args = {};
  for (let i = 0; i < argv.length; i++) {
    const key = argv[i];
    if (key === '--png') args.png = true;
    else if (key.startsWith('--')) {
      const name = key.slice(2);
      if (['name', 'role', 'pattern', 'theme', 'out', 'manifest'].includes(name)) args[name] = argv[++i];
      else throw new Error(`Unknown option: ${key}`);
    } else throw new Error(`Unexpected argument: ${key}`);
  }
  return args;
}

function slug(name) {
  return String(name).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'mark';
}

export async function generateManifest(file, { out = '.', theme = 'auto', png = false } = {}) {
  const entries = JSON.parse(await readFile(resolve(file), 'utf8'));
  if (!Array.isArray(entries)) throw new Error('Manifest must be a JSON array');
  for (const entry of entries) {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) throw new Error('Each manifest item must be an object');
    await generateFiles({ ...entry, out: join(out, slug(entry.name)), theme, png });
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = parseArgs(process.argv.slice(2));
  if (args.manifest) await generateManifest(args.manifest, args);
  else {
    if (!args.name || !args.role) throw new Error('Usage: node generate.mjs --name <name> --role <role> [--pattern <name|grid>] [--theme auto|light|dark] [--out <dir>] [--png]');
    await generateFiles(args);
  }
}
