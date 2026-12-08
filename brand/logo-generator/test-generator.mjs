import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { CORE, fallback, generate, generateManifest, motifs, resolveRects, reserved } from './generate.mjs';

assert.equal(fallback.length, 32);
assert.equal(new Set(fallback.map(rects => JSON.stringify(rects))).size, fallback.length);
assert.equal(reserved.length, 7);
const signature = rects => JSON.stringify([...rects].map(rect => [...rect]).sort((a, b) => {
  for (let i = 0; i < 4; i++) if (a[i] !== b[i]) return a[i] - b[i];
  return 0;
}));
const referenceFixtures = JSON.parse(await readFile(new URL('./reference-fixtures.json', import.meta.url), 'utf8'));
const reservedSignatures = new Set(reserved.map(item => signature(item.rects)));
assert.deepEqual(Object.keys(motifs), ['radial-hub', 'relay-bus', 'keystone-arch', 'cantilever-pavilion', 'twin-rails', 'corner-nodes', 'open-portal', 'staggered-bridge', 'tri-dock', 'split-frame', 'north-gate', 'south-gate']);

function validateSvg(svg, theme) {
  assert.ok(Buffer.byteLength(svg, 'utf8') <= 550);
  assert.ok(!/<text\b|<path\b|\brx=|\bstroke=/u.test(svg));
  assert.match(svg, /viewBox="0 0 32 32"/u);
  const colorTokens = [...svg.matchAll(/#[\da-f]{3,8}/giu)].map(match => match[0].toLowerCase());
  assert.ok(colorTokens.every(token => ['#111111', '#f2f2f2'].includes(token)));
  const fills = [...svg.matchAll(/\bfill="([^"]+)"/gu)].map(match => match[1]);
  assert.ok(fills.length > 0 && fills.every(fill => ['#111111', '#f2f2f2', 'currentColor'].includes(fill)));
  if (theme === 'auto') {
    assert.match(svg, /:root\{color:#111111\}@media\(prefers-color-scheme:dark\)\{:root\{color:#f2f2f2\}\}/u);
    assert.match(svg, /<g fill="currentColor">/u);
  } else if (theme === 'currentColor') assert.match(svg, /<g fill="currentColor">/u);
  else assert.match(svg, new RegExp(`<g fill="${theme === 'dark' ? '#f2f2f2' : '#111111'}">`, 'u'));
  execFileSync('python3', ['-c', 'import sys,xml.etree.ElementTree as E; E.fromstring(sys.stdin.read())'], { input: svg });
  const rects = [...svg.matchAll(/<rect x="(\d+)" y="(\d+)"(?: width="(\d+)" height="(\d+)")?\/>/gu)]
    .map(match => [Number(match[1]), Number(match[2]), Number(match[3] ?? 4), Number(match[4] ?? 4)]);
  assert.ok(rects.some(rect => JSON.stringify(rect) === JSON.stringify(CORE)));
  assert.ok(rects.length >= 5 && rects.length <= 9);
  for (const [x, y, width, height] of rects.slice(1)) {
    assert.ok(x >= 2 && y >= 2 && x + width <= 30 && y + height <= 30);
    assert.ok(width >= 4 && height >= 4);
    assert.ok(width === 4 || height === 4);
    assert.ok(x === 2 || y === 2 || x + width === 30 || y + height === 30);
    const gapX = Math.max(11 - (x + width), x - 21, 0);
    const gapY = Math.max(11 - (y + height), y - 21, 0);
    const isSpokeBar = (width === 4 && height === 7) || (width === 7 && height === 4);
    const requiredClearance = isSpokeBar ? 2 : 5;
    assert.ok(gapX >= requiredClearance || gapY >= requiredClearance);
  }
}

const base = resolveRects({ name: 'Atlas' });
assert.deepEqual(base, resolveRects({ name: ' atlas ' }));
assert.deepEqual(base, resolveRects({ name: 'Atlas', role: undefined }));
assert.equal(generate({ name: 'Atlas' }), generate({ name: 'Atlas' }));
for (const theme of ['auto', 'light', 'dark', 'currentColor']) validateSvg(generate({ name: 'Atlas', theme }), theme);

for (const [name, rects] of Object.entries(motifs)) {
  const svg = generate({ name, motif: name });
  validateSvg(svg, 'auto');
  assert.equal(svg, generate({ name, motif: name }));
  assert.doesNotThrow(() => resolveRects({ name, rects }));
  assert.ok(!reservedSignatures.has(signature([CORE, ...resolveRects({ name, rects })])));
}
for (const fixture of referenceFixtures) {
  const svg = generate({ name: fixture.name, motif: fixture.name });
  validateSvg(svg, 'auto');
  assert.match(svg, new RegExp(`viewBox="${fixture.viewBox}"`, 'u'));
  const actualRects = [...svg.matchAll(/<rect x="(\d+)" y="(\d+)"(?: width="(\d+)" height="(\d+)")?\/>/gu)]
    .map(match => [Number(match[1]), Number(match[2]), Number(match[3] ?? 4), Number(match[4] ?? 4)]);
  const sortRects = rects => [...rects].sort((a, b) => {
    for (let i = 0; i < 4; i++) if (a[i] !== b[i]) return a[i] - b[i];
    return 0;
  });
  assert.deepEqual(actualRects[0], fixture.rects[0], `${fixture.name} core`);
  assert.deepEqual(sortRects(actualRects.slice(1)), sortRects(fixture.rects.slice(1)), `${fixture.name} exact perimeter`);
  assert.ok(Buffer.byteLength(svg, 'utf8') <= fixture.maxBytes, fixture.name);
}
for (const rects of fallback) {
  const perimeter = new Set(rects.map(rect => JSON.stringify(rect)));
  assert.ok(rects.every(([x, y, width, height]) => perimeter.has(JSON.stringify([28 - x, 28 - y, width, height]))));
  for (const theme of ['light', 'dark', 'auto']) validateSvg(generate({ name: 'Fallback', rects, theme }), theme);
  assert.doesNotThrow(() => resolveRects({ name: 'Fallback', rects }));
  assert.ok(!reservedSignatures.has(signature([CORE, ...rects])));
}
for (const item of reserved) {
  assert.throws(() => generate({ name: 'Custom', rects: item.rects }), /reserved/u, item.name);
  const fallbackSvg = generate({ name: item.name });
  const fallbackGeometry = [...fallbackSvg.matchAll(/<rect x="(\d+)" y="(\d+)"(?: width="(\d+)" height="(\d+)")?\/>/gu)]
    .map(match => [Number(match[1]), Number(match[2]), Number(match[3] ?? 4), Number(match[4] ?? 4)]);
  assert.ok(!reservedSignatures.has(signature(fallbackGeometry)), item.name);
}
assert.throws(() => generate({ name: 'Bad theme', theme: 'blue' }), /Theme/u);
assert.throws(() => generate({ name: 'Bad motif', motif: 'missing' }), /Unknown motif/u);
assert.throws(() => generate({ name: 'Bad rects', rects: [[2, 2, 4, 4]] }), /4–8/u);

const temp = await mkdtemp(join(tmpdir(), 'onsager-marks-'));
try {
  const manifest = join(temp, 'manifest.jsonl');
  await writeFile(manifest, '{"name":"One","motif":"radial-hub"}\n{"name":"Two","role":"sample"}\n');
  await generateManifest(manifest, { out: join(temp, 'out') });
  assert.ok((await readFile(join(temp, 'out', 'one', 'logo.svg'), 'utf8')).includes('currentColor'));
  assert.ok((await readFile(join(temp, 'out', 'two', 'logo.svg'), 'utf8')).includes('currentColor'));
} finally { await rm(temp, { recursive: true, force: true }); }

console.log(`PASS: ${reserved.length} reserved marks, ${Object.keys(motifs).length} named motifs, ${fallback.length} fallback arrangements, four themes, XML, monochrome, determinism, collision rejection, manifest, geometry, and 550 B limit`);
