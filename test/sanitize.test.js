'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { sanitizeRich } = require('../erp-gateway/sanitize');

test('keeps allowed formatting', () => {
  assert.equal(sanitizeRich('<p>مرحبا <b>بك</b><br><u>x</u></p>'), '<p>مرحبا <b>بك</b><br><u>x</u></p>');
  assert.equal(sanitizeRich('<span style="color: rgb(255, 0, 0); font-size: 18px">a</span>'), '<span style="color:rgb(255, 0, 0);font-size:18px">a</span>');
  assert.equal(sanitizeRich('<div style="text-align:center">c</div>'), '<div style="text-align:center">c</div>');
  assert.equal(sanitizeRich('<font color="#ff0000">r</font>'), '<span style="color:#ff0000">r</span>');
  assert.equal(sanitizeRich('<ul><li>1</li></ul>'), '<ul><li>1</li></ul>');
});

test('drops scripts, handlers and unknown tags', () => {
  const cases = [
    '<svg/onload=alert(1)>', '<img src=x onerror=alert(1)>', '<script>alert(1)</script>', '<iframe src="javascript:alert(1)"></iframe>',
    '<a href="javascript:alert(1)">x</a>', '<p onclick="alert(1)">x</p>', '<p style="background:url(javascript:alert(1))">x</p>',
    '<p style="color:expression(alert(1))">x</p>', '<style>*{}</style>', '<math><mi xlink:href="javascript:alert(1)">x</mi></math>',
    '<<script>alert(1)//<</script>', '<img src="x" o\nnerror=alert(1)>', '<p style="color:&#x75;rl(x)">x</p>', '<!--<img src=x onerror=alert(1)>-->'
  ];
  for (const c of cases) {
    const o = sanitizeRich(c);
    // ما يبقى نصاً مهرَّباً (&lt;…) آمن؛ المهم ألا يبقى وسم خطر أو خاصية حدث أو قيمة style خطرة
    assert.doesNotMatch(o, /<(script|img|svg|iframe|a|style|math)\b|<[^>]*[\s\/]on\w+\s*=|<[^>]*(javascript:|url\(|expression)/i, c + ' => ' + o);
  }
});

test('stray angle brackets become text', () => {
  assert.equal(sanitizeRich('1 < 2 > 0'), '1 &lt; 2 &gt; 0');
  assert.equal(sanitizeRich('a <b'), 'a &lt;b');
});

test('handles empty and non-string input', () => {
  assert.equal(sanitizeRich(null), '');
  assert.equal(sanitizeRich(undefined), '');
  assert.equal(sanitizeRich(42), '42');
});

test('runs in linear time on hostile input (no event-loop freeze)', () => {
  for (const s of ['<a x '.repeat(60000), '<p ' + 'a '.repeat(150000), '<'.repeat(300000), '<p style="'.repeat(30000)]) {
    const t = Date.now(); sanitizeRich(s.slice(0, 300000));
    assert.ok(Date.now() - t < 2000, 'sanitizer took ' + (Date.now() - t) + ' ms');
  }
});
