import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = dirname(fileURLToPath(import.meta.url));
const data = JSON.parse(await readFile(join(root, 'motifs.json'), 'utf8'));
export const motifs = data.motifs;
export const fallback = data.fallback;
export const reserved = JSON.parse(await readFile(join(root, 'reserved.json'), 'utf8'));
export const CORE = Object.freeze([11, 11, 10, 10]);
const LIGHT = '#111111';
const DARK = '#f2f2f2';

function tupleKey(rects) {
  return JSON.stringify([...rects].map(rect => [...rect]).sort((a, b) => {
    for (let i = 0; i < 4; i++) if (a[i] !== b[i]) return a[i] - b[i];
    return 0;
  }));
}

function normalizeName(value) {
  return String(value).normalize('NFKC').trim().replace(/\s+/gu, ' ').toLocaleLowerCase('en-US');
}

function fallbackRects(name, role) {
  const salt = role === undefined ? '' : `\0${normalizeName(role)}`;
  const index = createHash('sha256').update(`${normalizeName(name)}${salt}`).digest().readUInt32BE(0) % fallback.length;
  return fallback[index];
}

function validRect(rect) {
  if (!Array.isArray(rect) || rect.length !== 4 || rect.some(v => !Number.isInteger(v))) return false;
  const [x, y, width, height] = rect;
  if (x < 2 || y < 2 || x + width > 30 || y + height > 30) return false;
  if (width < 4 || height < 4 || (width !== 4 && height !== 4)) return false;
  if (![x === 2, y === 2, x + width === 30, y + height === 30].some(Boolean)) return false;
  const gapX = Math.max(11 - (x + width), x - 21, 0);
  const gapY = Math.max(11 - (y + height), y - 21, 0);
  const isSpokeBar = (width === 4 && height === 7) || (width === 7 && height === 4);
  const requiredClearance = isSpokeBar ? 2 : 5;
  return gapX >= requiredClearance || gapY >= requiredClearance;
}

function validateRects(rects, name) {
  if (!Array.isArray(rects) || !rects.every(rect => Array.isArray(rect) && rect.length === 4 && rect.every(Number.isInteger))) {
    throw new Error('A perimeter motif must contain 4–8 valid 4 px bars or nodes');
  }
  const perimeter = rects.filter(rect => tupleKey([rect]) !== tupleKey([CORE]));
  const normalized = perimeter.map(rect => [...rect]).sort((a, b) => {
    for (let i = 0; i < 4; i++) if (a[i] !== b[i]) return a[i] - b[i];
    return 0;
  });
  const key = tupleKey([CORE, ...normalized]);
  const reservedMark = reserved.find(item => tupleKey(item.rects) === key);
  if (reservedMark) {
    if (normalizeName(reservedMark.name) === normalizeName(name)) return normalized;
    throw new Error('This mark is reserved');
  }
  if (normalized.length < 4 || normalized.length > 8 || !normalized.every(validRect)) {
    throw new Error('A perimeter motif must contain 4–8 valid 4 px bars or nodes');
  }
  for (let i = 0; i < normalized.length; i++) {
    for (let j = i + 1; j < normalized.length; j++) {
      const [ax, ay, aw, ah] = normalized[i];
      const [bx, by, bw, bh] = normalized[j];
      if (ax < bx + bw && bx < ax + aw && ay < by + bh && by < ay + ah) throw new Error('Perimeter rectangles may not overlap');
    }
  }
  return normalized;
}

export function resolveRects({ name, role, motif, rects }) {
  if (rects !== undefined && motif !== undefined) throw new Error('Use either --motif or --rects, not both');
  let selected;
  if (rects !== undefined) {
    selected = Array.isArray(rects) ? rects.filter(rect => tupleKey([rect]) !== tupleKey([CORE])) : rects;
  } else if (motif !== undefined) {
    selected = motifs[motif];
    if (!selected) throw new Error(`Unknown motif: ${motif}`);
  } else selected = fallbackRects(name, role);
  return validateRects(selected, name);
}

function escapeXml(value) {
  return String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&apos;');
}

function perimeterGeometry(rects, compact = false) {
  return compact
    ? `<path d="${rects.map(([x, y, width, height]) => `M${x} ${y}h${width}v${height}h-${width}z`).join('')}"/>`
    : rects.map(([x, y, width, height]) => `<rect x="${x}" y="${y}" width="${width}" height="${height}"/>`).join('');
}

export function renderSvgForPng(name, rects, theme) {
  return svgFor(name, rects, theme);
}

function svgFor(name, rects, theme) {
  const label = escapeXml(name);
  const colorStyle = theme === 'auto'
    ? `:root{color:${LIGHT}}@media(prefers-color-scheme:dark){:root{color:${DARK}}}`
    : '';
  const style = colorStyle ? `<style>${colorStyle}</style>` : '';
  const fill = theme === 'auto' || theme === 'currentColor' ? 'currentColor' : theme === 'dark' ? DARK : LIGHT;
  const core = `<rect x="${CORE[0]}" y="${CORE[1]}" width="${CORE[2]}" height="${CORE[3]}"/>`;
  const render = compact => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" aria-label="${label}">${style}<g fill="${fill}">${core}${perimeterGeometry(rects, compact)}</g></svg>`;
  let svg = render(false);
  if (Buffer.byteLength(svg, 'utf8') > 550 && !reserved.some(item => tupleKey(item.rects) === tupleKey([CORE, ...rects]))) svg = render(true);
  if (Buffer.byteLength(svg, 'utf8') > 550) throw new Error('Generated SVG exceeds 550 bytes');
  return svg;
}

function validateInput(name, role, theme) {
  if (typeof name !== 'string' || !name.trim()) throw new Error('A name is required');
  if (role !== undefined && typeof role !== 'string') throw new Error('Role salt must be a string');
  if (!['auto', 'light', 'dark', 'currentColor'].includes(theme)) throw new Error('Theme must be auto, light, dark, or currentColor');
}

export function generate({ name, role, motif, rects, theme = 'auto' }) {
  validateInput(name, role, theme);
  return svgFor(name, resolveRects({ name, role, motif, rects }), theme, motif === undefined && rects === undefined);
}

export async function generateFiles({ name, role, motif, rects, out = '.', theme = 'auto', png = false }) {
  validateInput(name, role, theme);
  const dir = resolve(out);
  await mkdir(dir, { recursive: true });
  const selected = resolveRects({ name, role, motif, rects });
  const filename = theme === 'auto' || theme === 'currentColor' ? 'logo.svg' : `logo-${theme}.svg`;
  await writeFile(join(dir, filename), svgFor(name, selected, theme, motif === undefined && rects === undefined));
  if (png) await renderPng(dir, name, selected);
}

async function renderPng(dir, name, rects) {
  const modulePath = process.env.PLAYWRIGHT_MODULE ?? 'playwright';
  const { chromium } = await import(modulePath);
  const browser = await chromium.launch({ headless: true });
  try {
    for (const theme of ['light', 'dark']) for (const size of [16, 32, 64]) {
      const page = await browser.newPage({ viewport: { width: size, height: size }, deviceScaleFactor: 1, colorScheme: theme });
      await page.setContent(svgFor(name, rects, theme));
      await page.locator('svg').evaluate((svg, pixels) => {
        svg.setAttribute('width', pixels);
        svg.setAttribute('height', pixels);
      }, size);
      await page.locator('svg').screenshot({ path: join(dir, `favicon-${size}-${theme}.png`), omitBackground: true });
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
      if (['name', 'role', 'motif', 'rects', 'theme', 'out', 'manifest'].includes(name)) args[name] = argv[++i];
      else throw new Error(`Unknown option: ${key}`);
    } else throw new Error(`Unexpected argument: ${key}`);
  }
  if (args.rects !== undefined) args.rects = JSON.parse(args.rects);
  return args;
}

function slug(name) {
  return String(name).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'mark';
}

export async function generateManifest(file, { out = '.', theme = 'auto', png = false } = {}) {
  const lines = (await readFile(resolve(file), 'utf8')).split(/\r?\n/u).filter(line => line.trim());
  for (const line of lines) {
    const entry = JSON.parse(line);
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) throw new Error('Each manifest line must be an object');
    await generateFiles({ ...entry, out: join(out, slug(entry.name)), theme, png });
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = parseArgs(process.argv.slice(2));
  if (args.manifest) await generateManifest(args.manifest, args);
  else {
    if (!args.name) throw new Error('Usage: node generate.mjs --name <name> [--role <role>] [--motif <name>|--rects <json>] [--theme auto|light|dark|currentColor] [--out <dir>] [--png]');
    await generateFiles(args);
  }
}
