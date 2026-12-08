import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { CORE, fallback, generate, generateManifest, motifs, renderSvgForPng, resolveRects, reserved } from './generate.mjs';

assert.equal(fallback.length, 32);
assert.equal(new Set(fallback.map(rects => JSON.stringify(rects))).size, fallback.length);
assert.equal(reserved.length, 13);
const signature = rects => JSON.stringify([...rects].map(rect => [...rect]).sort((a, b) => {
  for (let i = 0; i < 4; i++) if (a[i] !== b[i]) return a[i] - b[i];
  return 0;
}));
const referenceFixtures = JSON.parse(await readFile(new URL('./reference-fixtures.json', import.meta.url), 'utf8'));
const reservedSignatures = new Set(reserved.map(item => signature(item.rects)));
assert.deepEqual(Object.keys(motifs), ['radial-hub', 'relay-bus', 'keystone-arch', 'cantilever-pavilion', 'twin-rails', 'corner-nodes', 'open-portal', 'staggered-bridge', 'tri-dock', 'split-frame', 'north-gate', 'south-gate']);

function validateSvg(svg, theme) {
  assert.ok(Buffer.byteLength(svg, 'utf8') <= 550);
  const rootTag = svg.match(/^<svg\b([^>]*)>/u)?.[1];
  assert.ok(rootTag, 'SVG must have a root svg element');
  const rootAttributes = [...rootTag.matchAll(/\s([\w:-]+)="([^"]*)"/gu)];
  assert.deepEqual(rootAttributes.map(([, key]) => key), ['xmlns', 'viewBox', 'aria-label'], 'SVG root must have only its expected attributes');
  assert.ok(!/<text\b|\brx=|\bstroke=/u.test(svg));
  assert.ok(!/\b(?:width|height)\s*:\s*\d+(?:\.\d+)?\s*(?:;|\})/u.test(svg), 'SVG styles must not use unitless width or height');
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
  assert.deepEqual([...svg.matchAll(/<(?!\/?(?:svg|style|title|g)\b|rect\b|path\b)[^>]+>/gu)].map(match => match[0]), [], 'SVG must not contain unexpected elements');
  assert.equal((svg.match(/<g\b/gu) ?? []).length, 1, 'SVG must contain one group');
  const group = svg.match(/<g\b[^>]*>(.*?)<\/g>/u)?.[1];
  assert.ok(group !== undefined, 'SVG must contain one closed group');
  assert.equal(group.replace(/<rect\b[^>]*\/>|<path\b[^>]*\/>/gu, ''), '', 'group must contain only rect or path elements');
  const rectTags = [...svg.matchAll(/<rect\b[^>]*\/>/gu)].map(match => match[0]);
  assert.equal((svg.match(/<rect\b/gu) ?? []).length, rectTags.length, 'all rect elements must be self-closing');
  const rects = rectTags.map(tag => {
    const attributes = Object.fromEntries([...tag.matchAll(/\s(x|y|width|height)="(\d+)"/gu)].map(match => [match[1], Number(match[2])]));
    for (const attribute of ['x', 'y', 'width', 'height']) assert.ok(attribute in attributes, `rect must specify ${attribute}: ${tag}`);
    return [attributes.x, attributes.y, attributes.width, attributes.height];
  });
  const pathTags = [...svg.matchAll(/<path\b[^>]*\/>/gu)].map(match => match[0]);
  assert.equal((svg.match(/<path\b/gu) ?? []).length, pathTags.length, 'all path elements must be self-closing');
  assert.ok(pathTags.length <= 1, 'SVG must contain at most one path');
  const paths = pathTags.map(tag => {
    const attributes = [...tag.matchAll(/\s([\w:-]+)="([^"]*)"/gu)];
    assert.deepEqual(attributes.map(([, key]) => key), ['d'], 'path must have only a d attribute');
    assert.ok(attributes[0][2], 'path d must not be empty');
    return attributes[0][2];
  });
  const pathRects = paths.flatMap(path => {
    const commands = [...path.matchAll(/M(\d+)\s+(\d+)h(\d+)v(\d+)h-(\d+)z/gu)];
    assert.equal(commands.map(command => command[0]).join(''), path, 'path must contain only explicit rectangular subpaths');
    return commands.map(([, x, y, width, height, closingWidth]) => {
      assert.equal(Number(closingWidth), Number(width), 'path closing h- must equal its width');
      return [Number(x), Number(y), Number(width), Number(height)];
    });
  });
  const geometry = [...rects, ...pathRects];
  assert.ok(geometry.some(rect => JSON.stringify(rect) === JSON.stringify(CORE)));
  assert.ok(geometry.length >= 5 && geometry.length <= 9);
  for (const [x, y, width, height] of geometry.filter(rect => JSON.stringify(rect) !== JSON.stringify(CORE))) {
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

assert.throws(() => validateSvg('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" aria-label="ok"><title>ok</title><g fill="currentColor"><rect x="11" y="11" width="10" height="10"/><rect x="2" y="2" data-width="4" height="4"/><rect x="2" y="26" width="4" height="4"/><rect x="26" y="2" width="4" height="4"/><rect x="26" y="26" width="4" height="4"/></g></svg>', 'currentColor'), /rect must specify width/u);
assert.throws(() => validateSvg('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" aria-label="ok"><title>ok</title><g fill="currentColor"><rect x="11" y="11" width="10" height="10"/><rect x="2" y="2" width="4" height="4"/><rect x="2" y="26" width="4" height="4"/><rect x="26" y="2" width="4" height="4"/><rect x="26" y="26" width="4" height="4"/><path d="M2 14h4v4h-4z"/><path d="M2 18h4v4h-4z"/></g></svg>', 'currentColor'), /at most one path/u);
assert.throws(() => validateSvg('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" aria-label="ok"><title>ok</title><g fill="currentColor"><rect x="11" y="11" width="10" height="10"/><rect x="2" y="2" width="4" height="4"/><rect x="2" y="26" width="4" height="4"/><rect x="26" y="2" width="4" height="4"/><rect x="26" y="26" width="4" height="4"/><path d=""/></g></svg>', 'currentColor'), /path d must not be empty/u);

const base = resolveRects({ name: 'Atlas' });
assert.deepEqual(base, resolveRects({ name: ' atlas ' }));
assert.deepEqual(base, resolveRects({ name: 'Atlas', role: undefined }));
assert.equal(generate({ name: 'Atlas' }), generate({ name: 'Atlas' }));
for (const theme of ['auto', 'light', 'dark', 'currentColor']) validateSvg(generate({ name: 'Atlas', theme }), theme);

for (const [name, rects] of Object.entries(motifs)) {
  const ownerName = name === 'radial-hub' ? 'Follett' : name === 'cantilever-pavilion' ? 'Brooks' : name;
  if (['radial-hub', 'cantilever-pavilion'].includes(name)) {
    assert.throws(() => generate({ name: 'NewLane', motif: name }), /reserved/u);
    assert.doesNotThrow(() => generate({ name: ownerName, motif: name }));
  }
  const svg = generate({ name: ownerName, motif: name });
  validateSvg(svg, 'auto');
  assert.equal(svg, generate({ name: ownerName, motif: name }));
  assert.doesNotThrow(() => resolveRects({ name: ownerName, motif: name }));
  if (!['radial-hub', 'cantilever-pavilion'].includes(name)) {
    assert.ok(!reservedSignatures.has(signature([CORE, ...rects])));
    assert.doesNotThrow(() => resolveRects({ name, rects }));
  }
}
assert.doesNotThrow(() => generate({ name: '  fOLLETT ', motif: 'radial-hub' }));
assert.doesNotThrow(() => generate({ name: 'Brooks', motif: 'cantilever-pavilion' }));
for (const fixture of referenceFixtures) {
  const ownerName = fixture.name === 'radial-hub' ? 'Follett' : 'Brooks';
  const svg = generate({ name: ownerName, motif: fixture.name });
  validateSvg(svg, 'auto');
  assert.match(svg, new RegExp(`viewBox="${fixture.viewBox}"`, 'u'));
  const actualRects = [...svg.matchAll(/<rect\b[^>]*\/>/gu)].map(match => {
    const attributes = Object.fromEntries([...match[0].matchAll(/\b(x|y|width|height)="(\d+)"/gu)].map(attribute => [attribute[1], Number(attribute[2])]));
    for (const attribute of ['x', 'y', 'width', 'height']) assert.ok(attribute in attributes, `rect must specify ${attribute}`);
    return [attributes.x, attributes.y, attributes.width, attributes.height];
  });
  const sortRects = rects => [...rects].sort((a, b) => {
    for (let i = 0; i < 4; i++) if (a[i] !== b[i]) return a[i] - b[i];
    return 0;
  });
  assert.deepEqual(actualRects[0], fixture.rects[0], `${fixture.name} core`);
  assert.deepEqual(sortRects(actualRects.slice(1)), sortRects(fixture.rects.slice(1)), `${fixture.name} exact perimeter`);
  assert.ok(Buffer.byteLength(svg, 'utf8') <= fixture.maxBytes, fixture.name);
}
for (const [fallbackIndex, rects] of fallback.entries()) {
  const perimeter = new Set(rects.map(rect => JSON.stringify(rect)));
  assert.ok(rects.every(([x, y, width, height]) => perimeter.has(JSON.stringify([28 - x, 28 - y, width, height]))));
  let name = `Fallback ${fallbackIndex}`;
  for (let candidate = 0; JSON.stringify(resolveRects({ name })) !== JSON.stringify(rects); candidate++) name = `Fallback ${fallbackIndex} ${candidate}`;
  for (const theme of ['light', 'dark', 'auto']) {
    const svg = generate({ name, theme });
    validateSvg(svg, theme);
    assert.ok(Buffer.byteLength(svg, 'utf8') <= 550);
    const path = svg.match(/<path d="([^"]+)"\/>/u)?.[1];
    if (path) {
      const actualPerimeter = [...path.matchAll(/M(\d+)\s+(\d+)h(\d+)v(\d+)h-(\d+)z/gu)].map(([, x, y, width, height]) => [Number(x), Number(y), Number(width), Number(height)]);
      assert.deepEqual(actualPerimeter.sort((a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2] || a[3] - b[3]), [...rects].sort((a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2] || a[3] - b[3]), `${theme} exact fallback perimeter`);
      assert.deepEqual([...svg.matchAll(/<rect\b[^>]*\/>/gu)].map(match => {
        const attrs = Object.fromEntries([...match[0].matchAll(/\s(x|y|width|height)="(\d+)"/gu)].map(attribute => [attribute[1], Number(attribute[2])]));
        return [attrs.x, attrs.y, attrs.width, attrs.height];
      }), [CORE], `${theme} exact fallback core`);
    } else assert.deepEqual([...svg.matchAll(/<rect\b[^>]*\/>/gu)].map(match => {
      const attrs = Object.fromEntries([...match[0].matchAll(/\b(x|y|width|height)="(\d+)"/gu)].map(attribute => [attribute[1], Number(attribute[2])]));
      return [attrs.x, attrs.y, attrs.width, attrs.height];
    }), [CORE, ...rects], `${theme} exact fallback rectangles`);
  }
  assert.deepEqual(resolveRects({ name }), rects);
  assert.ok(!reservedSignatures.has(signature([CORE, ...rects])));
}
const fallbackZeroCustom = generate({ name: 'Atlas', rects: fallback[0], theme: 'auto' });
validateSvg(fallbackZeroCustom, 'auto');
assert.ok(fallbackZeroCustom.includes(`<path d="${fallback[0].map(([x, y, width, height]) => `M${x} ${y}h${width}v${height}h-${width}z`).join('')}"/>`));
const nonSquareBar = generate({ name: 'a'.repeat(80), rects: [[2, 2, 5, 4], ...fallback[0].slice(1)], theme: 'light' });
validateSvg(nonSquareBar, 'light');
const nonSquarePath = nonSquareBar.match(/<path d="([^"]+)"\/>/u)?.[1];
assert.ok(nonSquarePath, 'non-square bar fixture must use compact path encoding');
assert.ok([...nonSquarePath.matchAll(/M(\d+)\s+(\d+)h(\d+)v(\d+)h-(\d+)z/gu)].some(([, x, y, width, height, closingWidth]) => {
  assert.equal(Number(closingWidth), Number(width));
  return JSON.stringify([Number(x), Number(y), Number(width), Number(height)]) === JSON.stringify([2, 2, 5, 4]);
}), 'compact path encoding must preserve [2,2,5,4] exactly');
assert.equal(Buffer.byteLength(fallbackZeroCustom, 'utf8') <= 550, true);
const pngLongName = renderSvgForPng('a'.repeat(80), fallback.find(rects => rects.length === 8), 'light');
validateSvg(pngLongName, 'light');
assert.ok(pngLongName.includes('<path d='));
for (const item of reserved) {
  assert.throws(() => generate({ name: 'Custom', rects: item.rects }), /reserved/u, item.name);
  assert.throws(() => generate({ name: 'Custom', rects: item.rects.filter(rect => JSON.stringify(rect) !== JSON.stringify(CORE)) }), /reserved/u, `${item.name} perimeter only`);
  assert.doesNotThrow(() => generate({ name: item.name, rects: item.rects }));
  const fallbackSvg = generate({ name: item.name });
  const fallbackGeometry = [...fallbackSvg.matchAll(/<rect\b[^>]*\/>/gu)].map(match => {
    const attributes = Object.fromEntries([...match[0].matchAll(/\b(x|y|width|height)="(\d+)"/gu)].map(attribute => [attribute[1], Number(attribute[2])]));
    for (const attribute of ['x', 'y', 'width', 'height']) assert.ok(attribute in attributes, `rect must specify ${attribute}`);
    return [attributes.x, attributes.y, attributes.width, attributes.height];
  });
  for (const [, path] of fallbackSvg.matchAll(/<path d="([^"]+)"\/>/gu)) {
    fallbackGeometry.push(...[...path.matchAll(/M(\d+)\s+(\d+)h(\d+)v(\d+)h-(\d+)z/gu)].map(([, x, y, width, height]) => [Number(x), Number(y), Number(width), Number(height)]));
  }
  assert.ok(!reservedSignatures.has(signature(fallbackGeometry)), item.name);
}
assert.throws(() => generate({ name: 'Bad theme', theme: 'blue' }), /Theme/u);
assert.throws(() => generate({ name: 'Bad motif', motif: 'missing' }), /Unknown motif/u);
assert.throws(() => generate({ name: 'Bad rects', rects: [[2, 2, 4, 4]] }), /4–8/u);

const temp = await mkdtemp(join(tmpdir(), 'onsager-marks-'));
try {
  const manifest = join(temp, 'manifest.jsonl');
  await writeFile(manifest, '{"name":"One","motif":"relay-bus"}\n{"name":"Two","role":"sample"}\n');
  await generateManifest(manifest, { out: join(temp, 'out') });
  assert.ok((await readFile(join(temp, 'out', 'one', 'logo.svg'), 'utf8')).includes('currentColor'));
  assert.ok((await readFile(join(temp, 'out', 'two', 'logo.svg'), 'utf8')).includes('currentColor'));
} finally { await rm(temp, { recursive: true, force: true }); }

console.log(`PASS: ${reserved.length} reserved marks, ${Object.keys(motifs).length} named motifs, ${fallback.length} fallback arrangements, four themes, XML, monochrome, determinism, collision rejection, manifest, geometry, and 550 B limit`);
