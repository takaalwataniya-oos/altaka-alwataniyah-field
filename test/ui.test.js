'use strict';
// الواجهة الجديدة (erp-ui.js / erp-ui.css): الحقن في صفحة ERP، ومفتاح الإيقاف، وسلامة الملفات
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');
const { spawn } = require('child_process');
const { request, freePort } = require('./helpers');

const ROOT = path.join(__dirname, '..');
const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');

async function gateway(extra) {
  // خادم ERP وهمي يقدّم صفحة رئيسية فقط
  const erp = http.createServer((q, r) => { r.writeHead(200, { 'Content-Type': 'text/html' }); r.end('<!doctype html><html><head><title>x</title></head><body><div id="root"></div></body></html>'); });
  await new Promise(r => erp.listen(0, '127.0.0.1', r));
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'altaka-ui-')), port = await freePort();
  fs.writeFileSync(path.join(dir, 'config.json'), JSON.stringify(Object.assign({ port, erpLocalUrl: 'http://127.0.0.1:' + erp.address().port }, extra)));
  const child = spawn(process.execPath, [path.join(ROOT, 'erp-gateway/server.js')], { env: Object.assign({}, process.env, { ALTAKA_DATA_DIR: dir, PORT: String(port) }), stdio: 'ignore' });
  for (let i = 0; i < 100; i++) { try { if ((await request(port, 'GET', '/api/mobile/ping')).status === 200) break; } catch (_) {} await new Promise(r => setTimeout(r, 100)); }
  return { page: async () => (await request(port, 'GET', '/erp/')).body.toString('utf8'), stop: async () => { child.kill(); await new Promise(r => child.once('exit', r)); erp.close(); fs.rmSync(dir, { recursive: true, force: true }); } };
}

test('البوابة تحقن الواجهة الجديدة بعد الجسر', async () => {
  const g = await gateway({});
  try {
    const h = await g.page();
    assert.match(h, /\/app\/erp-ui\.css\?v=/);
    assert.ok(h.indexOf('erp-bridge.js') > 0 && h.indexOf('erp-ui.js') > h.indexOf('erp-bridge.js'), 'erp-ui.js بعد erp-bridge.js');
  } finally { await g.stop(); }
});

test('"newUi": false يعيد الواجهة السابقة لكل المستخدمين', async () => {
  const g = await gateway({ newUi: false });
  try { const h = await g.page(); assert.ok(!/erp-ui\./.test(h)); assert.match(h, /erp-bridge\.js/); } finally { await g.stop(); }
});

test('كل أيقونة مستعملة معرّفة، وكل صنف nx مستعمل له تنسيق', () => {
  const js = read('erp-ui.js'), css = read('erp-ui.css');
  const defined = new Set([...js.matchAll(/^    '([\w-]+)': '</gm)].map(m => m[1]));
  const used = [...js.matchAll(/\bic\('([\w-]+)'/g), ...js.matchAll(/\bic: '([\w-]+)'/g)].map(m => m[1]);
  assert.ok(used.length > 60);
  assert.deepStrictEqual([...new Set(used)].filter(n => !defined.has(n)), []);
  for (const c of ['nx-card', 'nx-dt', 'nx-st', 'nx-em', 'nx-sk', 'nx-md', 'nx-dr', 'nx-to', 'nx-pop', 'nx-bc']) assert.ok(css.includes('.' + c), c);
});

test('قوالب الطباعة خارج نطاق الواجهة الجديدة', () => {
  const js = read('erp-ui.js');
  assert.match(js, /f\.id === 'ne-pvf'/, 'إطار معاينة الطباعة مستثنى من المظهر');
  assert.match(js, /return '@media screen\{'/, 'الألوان المشتقة للشاشة فقط');
  assert.match(read('erp-ui.css'), /@media print\{\s*\.nx-shell/, 'الهيكل لا يُطبع');
});

test('حزمة الخادم تتضمن ملفات الواجهة', () => {
  assert.match(read('.github/workflows/build.yml'), /erp-ui\.js erp-ui\.css ui-fonts/);
  for (const f of ['erp-ui.js', 'erp-ui.css', 'ui-fonts/inter-latin.woff2']) assert.ok(fs.existsSync(path.join(ROOT, f)), f);
});

test('أدراج ERP تظهر فوق القائمة الجانبية والشريط العلوي', () => {
  const css = read('erp-ui.css'), z = re => Number((css.match(re) || [])[1]);
  const drawer = z(/\.fixed\.inset-0\.z-40\{z-index:(\d+)/);
  assert.ok(drawer > z(/#nx-side\{[^}]*z-index:(\d+)/) && drawer > z(/#nx-top\{[^}]*z-index:(\d+)/));
});

test('ألوان الباستيل: نص الأزرار الأبيض ونص القائمة بتباين 4.5:1 على الأقل', () => {
  const js = read('erp-ui.js');
  const src = js.slice(js.indexOf('var PALS = {'), js.indexOf('function palCss'));
  const un = js.match(/function unhsl\(.*\n/)[0], hs = js.match(/function hsl\(.*\n/)[0];
  const P = { pal: null };
  const api = new Function('P', un + hs + src + 'return {PALS, pal, lum};')(P);
  const ratio = (a, b) => { const x = api.lum(a), y = api.lum(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); };
  assert.ok(Object.keys(api.PALS).length >= 9);
  for (const k of Object.keys(api.PALS)) {
    P.pal = k; const p = api.pal();
    assert.ok(ratio(p.pri, [255, 255, 255]) >= 4.5, k + ' زر'); assert.ok(ratio(p.ink, p.side) >= 7, k + ' قائمة'); assert.ok(ratio(p.mut, p.side) >= 4.5, k + ' عنوان مجموعة ' + ratio(p.mut, p.side));
  }
});
