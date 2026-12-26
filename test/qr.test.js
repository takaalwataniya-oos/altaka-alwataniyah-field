'use strict';
// رمز QR: ما يولّده النظام يقرؤه قارئ النظام نفسه (الآيفون والمتصفحات) — مستقيماً ومدوّراً وبحجم صغير (2026-12-26)
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const ROOT = path.join(__dirname, '..');
const w = {}; w.window = w; w.self = w;
vm.runInNewContext(fs.readFileSync(path.join(ROOT, 'tools/qr.js'), 'utf8'), Object.assign(w, { Uint8ClampedArray, Uint8Array, Math, console }));
function raster(svg, px, rot) {
  const n = +/viewBox="0 0 (\d+)/.exec(svg)[1], m = Array.from({ length: n }, () => new Uint8Array(n));
  for (const [, x, y, l] of svg.matchAll(/M(\d+) (\d+)h(\d+)v1/g)) for (let i = 0; i < +l; i++) m[+y][+x + i] = 1;
  const S = Math.ceil(n * px * 1.5), d = new Uint8ClampedArray(S * S * 4).fill(255), c = Math.cos(rot), s = Math.sin(rot);
  for (let Y = 0; Y < S; Y++) for (let X = 0; X < S; X++) {
    const a = X - S / 2, b = Y - S / 2, u = Math.floor((a * c + b * s) / px + n / 2), v = Math.floor((-a * s + b * c) / px + n / 2);
    if (u >= 0 && v >= 0 && u < n && v < n && m[v][u]) { const i = (Y * S + X) * 4; d[i] = d[i + 1] = d[i + 2] = 0; }
  }
  return { d, S };
}
for (const code of ['A00B8F2B9788F', 'AFFFFFF000000', 'NW1-0A1B2C3D', 'NT1042-89ABCDEF', 'رمز عربي'])
  test('QR يُولَّد ويُقرأ: ' + code, () => {
    const svg = w.NEQR.svg(code);
    for (const [px, rot] of [[8, 0], [3, 0], [6, 0.4], [6, Math.PI / 2], [5, 2.5]]) { const { d, S } = raster(svg, px, rot), r = w.jsQR(d, S, S); assert.equal(r && r.data, code, px + 'px ' + rot); }
  });
test('رموز الحضور تُعرض QR والملف يصل إلى كل النسخ', () => {
  const h = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  assert.ok(h.includes('<script src="tools/qr.js">')); assert.equal((h.match(/code128\(/g) || []).length, 2, 'code128 احتياط فقط');
  assert.ok(fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8').includes('./tools/qr.js'));
});
