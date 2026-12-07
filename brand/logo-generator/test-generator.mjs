import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { fallback, generate, GRID, patterns, reserved, roles, resolvePattern } from './generate.mjs';

const reservedPattern = '101/010/101';
assert.deepEqual(reserved, [reservedPattern]);
assert.ok(!Object.values(patterns).includes(reservedPattern));
assert.equal(fallback.length, 24);
assert.equal(new Set(fallback).size, fallback.length);
for (const pattern of fallback) {
  assert.match(pattern, /^[01]{3}\/[01]{3}\/[01]{3}$/);
  assert.ok(!reserved.includes(pattern));
  const rows = pattern.split('/');
  assert.ok(rows[0].includes('1') && rows[2].includes('1'));
  assert.ok(rows.some(row => row[0] === '1') && rows.some(row => row[2] === '1'));
  const count = [...pattern].filter(bit => bit === '1').length;
  assert.ok(count >= 4 && count <= 6);
}

function validateSvg(svg, expectedColor) {
  assert.ok(Buffer.byteLength(svg, 'utf8') <= 1024);
  assert.ok(!svg.includes('<text'));
  assert.ok(!svg.includes('<path'));
  assert.ok(!svg.includes('rx='));
  assert.ok(!svg.includes('stroke='));
  assert.ok(svg.includes(expectedColor));
  execFileSync('python3', ['-c', 'import sys,xml.etree.ElementTree as E; E.fromstring(sys.stdin.read())'], { input: svg });
  const rects = [...svg.matchAll(/<rect x="(\d+)" y="(\d+)" width="(\d+)" height="(\d+)"\/>/g)].map(m => m.slice(1).map(Number));
  assert.ok(rects.length > 0);
  for (const [x, y, width, height] of rects) {
    assert.ok(GRID.x.includes(x) && GRID.y.includes(y));
    assert.equal(width, GRID.width[GRID.x.indexOf(x)]);
    assert.equal(height, GRID.height[GRID.y.indexOf(y)]);
  }
}

for (const [role, family] of Object.entries(roles)) {
  const auto = generate({ name: role, role, pattern: 'workbench' });
  assert.equal(auto, generate({ name: role, role, pattern: 'workbench' }));
  validateSvg(auto, family.light);
  validateSvg(generate({ name: role, role, pattern: 'workbench', theme: 'light' }), family.light);
  validateSvg(generate({ name: role, role, pattern: 'workbench', theme: 'dark' }), family.dark);
}
for (const [name, pattern] of Object.entries(patterns)) {
  validateSvg(generate({ name, role: 'product', pattern }), roles.product.light);
}
for (const [name, role] of [['Atlas', 'product'], ['Atlas', 'product'], ['North', 'research']]) {
  const selected = resolvePattern({ name, role });
  assert.ok(fallback.includes(selected));
  assert.equal(selected, resolvePattern({ name, role }));
  validateSvg(generate({ name, role }), roles[role].light);
}
assert.notEqual(resolvePattern({ name: 'Atlas', role: 'product' }), resolvePattern({ name: 'Atlas', role: 'research' }));
assert.throws(() => generate({ name: 'Forbidden', role: 'product', pattern: reservedPattern }), /reserved/);
assert.throws(() => generate({ name: 'Invalid', role: 'product', pattern: '101010101' }), /Invalid/);
assert.throws(() => generate({ name: 'Unknown', role: 'unknown' }), /known role/);

const exact = generate({ name: 'Test', role: 'coordination', pattern: '101/010/010', theme: 'light' });
assert.match(exact, /fill="#111111"/);
console.log(`PASS: ${Object.keys(roles).length} role families, ${Object.keys(patterns).length} named patterns, ${fallback.length} fallback grids, geometry, XML, determinism, and size`);
