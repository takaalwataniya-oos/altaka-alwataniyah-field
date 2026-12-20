'use strict';
// نسخة سطح المكتب: الروابط الخارجية تُفتح بمخططات آمنة فقط (لا file: ولا ms-msdt: …)
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

test('openSafe only passes http(s)/mailto/tel/whatsapp to the OS', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', 'desktop', 'main.js'), 'utf8');
  const m = /function openSafe\(u\) \{[^\n]*\}/.exec(src);
  assert.ok(m, 'openSafe exists');
  assert.ok(!/shell\.openExternal\((u|url)\)/.test(src.replace(m[0], '')), 'no other direct openExternal of page URLs');
  const opened = [];
  const openSafe = new Function('shell', m[0] + '; return openSafe;')({ openExternal: u => opened.push(u) });
  ['https://maps.google.com/?q=1,2', 'http://x.test', 'mailto:a@b.c', 'tel:+964770', 'whatsapp://send?phone=1'].forEach(openSafe);
  ['file:///C:/Windows/System32/calc.exe', 'ms-msdt:/id', 'search-ms:query=x', 'javascript:alert(1)', '\\\\host\\share', '', null].forEach(openSafe);
  assert.deepEqual(opened, ['https://maps.google.com/?q=1,2', 'http://x.test', 'mailto:a@b.c', 'tel:+964770', 'whatsapp://send?phone=1']);
});
