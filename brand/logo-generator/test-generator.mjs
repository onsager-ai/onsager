import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { generate, roles, glyphs } from './generate.mjs';

for (const [role, data] of Object.entries(roles)) {
  const a = generate({ name: role, role });
  const b = generate({ name: role, role });
  assert.equal(a, b, `${role}: deterministic output`);
  assert.ok(Buffer.byteLength(a, 'utf8') <= 1024, `${role}: SVG size`);
  assert.ok(!a.includes('<text'), `${role}: glyph mode has no text`);
  execFileSync('python3', ['-c', 'import sys,xml.etree.ElementTree as E; E.fromstring(sys.stdin.read())'], { input: a });
}
for (const [glyph] of Object.entries(glyphs)) {
  const svg = generate({ name: 'Sample', role: 'product', glyph });
  assert.ok(Buffer.byteLength(svg, 'utf8') <= 1024, `${glyph}: SVG size`);
  execFileSync('python3', ['-c', 'import sys,xml.etree.ElementTree as E; E.fromstring(sys.stdin.read())'], { input: svg });
}
const monogram = generate({ name: 'Atlas', role: 'product', glyph: 'monogram' });
assert.ok(monogram.includes('<text'));
assert.ok(Buffer.byteLength(monogram, 'utf8') <= 1024);
assert.equal(monogram, generate({ name: 'Atlas', role: 'product', glyph: 'monogram' }));
const unknown = generate({ name: 'Unknown', role: 'not-a-role', glyph: 'unknown' });
assert.ok(unknown.includes('<text'));
execFileSync('python3', ['-c', 'import sys,xml.etree.ElementTree as E; E.fromstring(sys.stdin.read())'], { input: unknown });
console.log(`PASS: ${Object.keys(roles).length} roles, ${Object.keys(glyphs).length} glyphs, monogram, determinism, size, and XML`);
