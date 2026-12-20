'use strict';
// اختبارات تكامل لبوابة التطبيق (erp-gateway/server.js): تُشغَّل البوابة فعلاً على مجلد بيانات مؤقت
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { startServer } = require('./helpers');

const SCRIPT = path.join(__dirname, '..', 'erp-gateway', 'server.js');
let gw, empToken, adminToken;

function multipart(fields, files) {
  const b = '----altakatest' + Date.now();
  const parts = [];
  for (const [k, v] of Object.entries(fields)) parts.push(Buffer.from(`--${b}\r\nContent-Disposition: form-data; name="${k}"\r\n\r\n${v}\r\n`));
  for (const f of files) parts.push(Buffer.from(`--${b}\r\nContent-Disposition: form-data; name="${f.field}"; filename="${f.name}"\r\nContent-Type: ${f.type}\r\n\r\n`), Buffer.from(f.data), Buffer.from('\r\n'));
  parts.push(Buffer.from(`--${b}--\r\n`));
  return { body: Buffer.concat(parts), type: 'multipart/form-data; boundary=' + b };
}
// نفس بصمة النص في office.js / erp-bridge.js
function richNorm(s) { return String(s || '').replace(/\r/g, '').replace(/\u00a0/g, ' ').split('\n').map(x => x.replace(/\s+$/, '')).join('\n').replace(/^\n+|\n+$/g, ''); }
function richHash(s) {
  s = richNorm(s); let h1 = 0xdeadbeef, h2 = 0x41c6ce57;
  for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); h1 = Math.imul(h1 ^ c, 2654435761); h2 = Math.imul(h2 ^ c, 1597334677); }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return ('00000000' + (h2 >>> 0).toString(16)).slice(-8) + ('00000000' + (h1 >>> 0).toString(16)).slice(-8);
}

test.before(async () => {
  gw = await startServer(SCRIPT, 'ALTAKA_DATA_DIR', '/api/mobile/ping');
  const l = await gw.req('POST', '/api/mobile/login', { body: { user: '1001', pass: '1234', deviceId: 'dev-1' } });
  assert.equal(l.status, 200, l.body.toString());
  empToken = l.json.token;
  const a = await gw.req('POST', '/api/admin/login', { body: { user: 'admin', pass: 'admin123' } });
  assert.equal(a.status, 200);
  adminToken = a.json.token;
});
test.after(async () => { if (gw) await gw.stop(); });

test('ping and security headers', async () => {
  const r = await gw.req('GET', '/api/mobile/ping');
  assert.equal(r.status, 200);
  assert.equal(r.json.ok, true);
  assert.equal(r.headers['x-content-type-options'], 'nosniff');
});

test('out-of-range Range header returns 416 and does not crash the server', async () => {
  fs.mkdirSync(path.join(__dirname, '..', 'erp-gateway', 'public', 'app'), { recursive: true });
  const r = await gw.req('GET', '/app/index.html', { headers: { Range: 'bytes=999999999-' } });
  assert.equal(r.status, 416);
  const r2 = await gw.req('GET', '/app/index.html', { headers: { Range: 'bytes=50-10' } });
  assert.equal(r2.status, 416);
  assert.ok(gw.alive(), 'gateway must still be running');
  assert.equal((await gw.req('GET', '/api/mobile/ping')).status, 200);
});

test('valid byte ranges are served correctly', async () => {
  const full = await gw.req('GET', '/app/index.html');
  assert.equal(full.status, 200);
  const r = await gw.req('GET', '/app/index.html', { headers: { Range: 'bytes=0-9' } });
  assert.equal(r.status, 206);
  assert.deepEqual(r.body, full.body.subarray(0, 10));
  const tail = await gw.req('GET', '/app/index.html', { headers: { Range: 'bytes=-5' } });
  assert.equal(tail.status, 206);
  assert.deepEqual(tail.body, full.body.subarray(full.body.length - 5));
});

test('malformed URL encoding returns 400 instead of 500', async () => {
  const r = await gw.req('GET', '/app/%E0%A4%A');
  assert.equal(r.status, 400);
  assert.ok(gw.alive());
});

test('oversized unauthenticated login body is rejected with 413', async () => {
  const r = await gw.req('POST', '/api/mobile/login', { body: 'x'.repeat(200 * 1024) });
  assert.equal(r.status, 413);
  assert.ok(gw.alive());
});

test('wrong PIN is rate limited after 5 attempts', async () => {
  const c = await gw.req('POST', '/api/admin/employees', { headers: { Authorization: 'Bearer ' + adminToken }, body: { code: '2002', name: 'اختبار', pin: '5555' } });
  assert.equal(c.status, 200, c.body.toString());
  let last;
  for (let i = 0; i < 6; i++) last = await gw.req('POST', '/api/mobile/login', { body: { user: '2002', pass: '0000' } });
  assert.equal(last.status, 429);
  // حتى الرمز الصحيح يُرفض أثناء القفل
  assert.equal((await gw.req('POST', '/api/mobile/login', { body: { user: '2002', pass: '5555' } })).status, 429);
});

test('re-login from the same device replaces the previous session', async () => {
  const l2 = await gw.req('POST', '/api/mobile/login', { body: { user: '1001', pass: '1234', deviceId: 'dev-1' } });
  assert.equal(l2.status, 200);
  assert.equal((await gw.req('GET', '/api/mobile/bootstrap', { headers: { Authorization: 'Bearer ' + empToken } })).status, 401);
  empToken = l2.json.token;
  assert.equal((await gw.req('GET', '/api/mobile/bootstrap', { headers: { Authorization: 'Bearer ' + empToken } })).status, 200);
});

test('mobile and admin endpoints require authentication', async () => {
  assert.equal((await gw.req('GET', '/api/mobile/bootstrap')).status, 401);
  assert.equal((await gw.req('GET', '/api/admin/all')).status, 401);
  assert.equal((await gw.req('GET', '/api/erp/export', { headers: { 'X-Api-Key': 'wrong' } })).status, 401);
});

test('admin review only accepts record collections', async () => {
  const r = await gw.req('POST', '/api/admin/review', { headers: { Authorization: 'Bearer ' + adminToken }, body: { coll: 'employees', id: 'E1', status: 'ok' } });
  assert.equal(r.status, 400);
  const r2 = await gw.req('POST', '/api/admin/review', { headers: { Authorization: 'Bearer ' + adminToken }, body: { coll: '__proto__', id: 'x' } });
  assert.equal(r2.status, 400);
});

test('uploaded HTML is served as a download, images inline', async () => {
  const mp = multipart({ meta: JSON.stringify({ clientId: 'c-' + Date.now(), title: 't', reportType: 'general' }) }, [
    { field: 'file', name: 'evil.html', type: 'text/html', data: '<script>alert(1)</script>' },
    { field: 'img', name: 'pic.png', type: 'image/png', data: Buffer.from([0x89, 0x50, 0x4e, 0x47]) }
  ]);
  const up = await gw.req('POST', '/api/mobile/reports', { headers: { Authorization: 'Bearer ' + empToken, 'Content-Type': mp.type }, body: mp.body });
  assert.equal(up.status, 200, up.body.toString());
  const all = await gw.req('GET', '/api/admin/all', { headers: { Authorization: 'Bearer ' + adminToken } });
  const files = all.json.reports.find(r => r.id === up.json.id).files;
  const html = await gw.req('GET', '/media/' + files.find(f => f.original === 'evil.html').path + '?t=' + adminToken);
  assert.equal(html.status, 200);
  assert.equal(html.headers['content-type'], 'application/octet-stream');
  assert.match(html.headers['content-disposition'], /attachment/);
  assert.match(html.headers['content-security-policy'], /sandbox/);
  const png = await gw.req('GET', '/media/' + files.find(f => f.original === 'pic.png').path + '?t=' + adminToken);
  assert.equal(png.headers['content-type'], 'image/png');
  assert.equal(png.headers['content-disposition'], undefined);
});

test('media path traversal is refused', async () => {
  for (const p of ['/media/..%2fconfig.json', '/media/..%2f..%2fdata%2fconfig.json', '/media/%2e%2e/config.json']) {
    const r = await gw.req('GET', p + '?t=' + adminToken);
    assert.notEqual(r.status, 200, p);
    assert.ok(!r.body.toString().includes('adminPassHash'), p);
  }
});

test('rich letter HTML is sanitized with an allowlist', async () => {
  const text = 'نص الكتاب ' + Date.now();
  const payload = '<p style="color:red;background:url(javascript:x)">' + text + '</p><svg/onload=alert(1)><img src=x onerror=alert(2)><a href="javascript:alert(3)">x</a><script>alert(4)</script>';
  const r = await gw.req('POST', '/api/mobile/office/esign/rich', { headers: { Authorization: 'Bearer ' + empToken }, body: { text, html: payload, hash: richHash(text) } });
  assert.equal(r.status, 200, r.body.toString());
  const g = await gw.req('GET', '/api/mobile/office/esign/rich/' + r.json.hash, { headers: { Authorization: 'Bearer ' + empToken } });
  assert.equal(g.status, 200);
  assert.doesNotMatch(g.json.html, /<[^>]*\son\w+|<(svg|img|a|script|iframe)\b|style="[^"]*(url|javascript)/i);
  assert.match(g.json.html, /<p style="color:red">/);
});

const BROWSER = ['/usr/bin/google-chrome', '/usr/bin/chromium'].find(f => fs.existsSync(f));
test('PDF rendering cannot read local files', { skip: !BROWSER && 'no Chrome/Chromium on this machine' }, async () => {
  const secret = path.join(gw.dir, 'secret-' + Date.now() + '.txt');
  fs.writeFileSync(secret, 'TOP-SECRET-MARKER');
  const html = `<html><head><meta charset="utf-8"></head><body><p>Letter</p><iframe src="file://${secret}"></iframe><embed src="file://${secret}"><object data="file://${secret}"></object><meta http-equiv="refresh" content="0;url=file://${secret}"></body></html>`;
  const r = await gw.req('POST', '/api/mobile/office/esign/pdf', { headers: { Authorization: 'Bearer ' + empToken }, body: { html } });
  assert.equal(r.status, 200, r.body.toString());
  assert.equal(r.headers['content-type'], 'application/pdf');
  const out = path.join(gw.dir, 'out.pdf'); fs.writeFileSync(out, r.body);
  const { execFileSync } = require('child_process');
  let text = '';
  try { text = execFileSync('pdftotext', [out, '-']).toString(); } catch (_) { text = r.body.toString('latin1'); }
  assert.ok(!text.includes('TOP-SECRET-MARKER'), 'local file content leaked into the PDF');
});

test('PDF rendering is capped at 3 concurrent browsers and recovers', { skip: !BROWSER && 'no Chrome/Chromium on this machine' }, async () => {
  const html = '<html><head></head><body><p>x</p></body></html>';
  const rs = await Promise.all(Array.from({ length: 6 }, () => gw.req('POST', '/api/mobile/office/esign/pdf', { headers: { Authorization: 'Bearer ' + empToken }, body: { html } })));
  const codes = rs.map(r => r.status);
  assert.equal(codes.filter(c => c === 200).length, 3, String(codes));
  assert.equal(codes.filter(c => c === 503).length, 3, String(codes));
  const again = await gw.req('POST', '/api/mobile/office/esign/pdf', { headers: { Authorization: 'Bearer ' + empToken }, body: { html } });
  assert.equal(again.status, 200, 'slots are released after each render');
});

test('server is still alive after all tests', () => assert.ok(gw.alive(), gw.log()));
