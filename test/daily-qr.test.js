'use strict';
// الرمز اليومي للموظفين الميدانيين: يصدر تلقائياً 00:00 لمدة 24 ساعة، أول مسح حضور والثاني خروج (2026-12-26)
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');
const { request, freePort } = require('./helpers');
const SCRIPT = path.join(__dirname, '..', 'erp-gateway', 'server.js');
const JPG = Buffer.from('ffd8ffe000104a46494600010100000100010000ffd9', 'hex');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'altaka-daily-'));
let port, child, admin, tok = {}, n = 0;
const B = t => ({ Authorization: 'Bearer ' + t });
const req = (m, p, t, body) => request(port, m, p, { headers: t ? B(t) : {}, body });
async function up(env) {
  port = await freePort(); const cf = path.join(dir, 'config.json'); // المنفذ يُحفظ من أول تشغيل
  if (fs.existsSync(cf)) fs.writeFileSync(cf, JSON.stringify(Object.assign(JSON.parse(fs.readFileSync(cf, 'utf8')), { port })));
  child = spawn(process.execPath, [SCRIPT], { env: Object.assign({}, process.env, { ALTAKA_DATA_DIR: dir, PORT: String(port) }, env), stdio: 'ignore' });
  for (let i = 0; i < 100; i++) { try { if ((await request(port, 'GET', '/api/mobile/ping')).status === 200) return; } catch (_) {} await new Promise(r => setTimeout(r, 100)); }
  throw new Error('no start');
}
async function down() { const e = new Promise(r => child.once('exit', r)); child.kill('SIGTERM'); await e; }
const dbf = () => path.join(dir, 'db.json'), rd = () => JSON.parse(fs.readFileSync(dbf(), 'utf8'));
async function login(code) { return (await req('POST', '/api/mobile/login', null, { user: code, pass: '4321', deviceId: 'd' + code })).json.token; }
const scan = (t, code) => req('POST', '/api/mobile/att-scan', t, { code });
function selfie(t, scanId) {
  const b = 'XX' + (++n), H = (h) => Buffer.from('--' + b + '\r\n' + h + '\r\n\r\n');
  const body = Buffer.concat([H('Content-Disposition: form-data; name="meta"'), Buffer.from(JSON.stringify({ clientId: b, scanId })), Buffer.from('\r\n'), H('Content-Disposition: form-data; name="selfie"; filename="s.jpg"\r\nContent-Type: image/jpeg'), JPG, Buffer.from('\r\n--' + b + '--\r\n')]);
  return request(port, 'POST', '/api/mobile/attSelfies', { headers: Object.assign(B(t), { 'Content-Type': 'multipart/form-data; boundary=' + b }), body });
}
test.before(async () => {
  await up(); admin = (await req('POST', '/api/admin/login', null, { user: 'admin', pass: 'admin123' })).json.token;
  for (const [c, nm] of [['1', 'ميداني أ'], ['2', 'ميداني ب'], ['3', 'إداري']]) assert.equal((await req('POST', '/api/admin/employees', admin, { code: c, name: nm, department: 'قسم', jobTitle: 'موظف', pin: '4321', erpUser: 'U' + c })).status, 200);
  await down();
  const d = rd(); d.employees.forEach(e => { e.erpRoles = e.code === '3' ? ['office-employee موظف إداري'] : e.code === '1' || e.code === '2' ? ['field-employee موظف ميداني'] : []; }); d.attSessions = []; d.notifications = [];
  fs.writeFileSync(dbf(), JSON.stringify(d));
  await up({ ALTAKA_ATT_GAP_MIN: '2' }); await new Promise(r => setTimeout(r, 3600));
  for (const c of ['1', '2', '3']) tok[c] = await login(c);
});
test.after(async () => { await down(); fs.rmSync(dir, { recursive: true, force: true }); });

test('يصدر وحده لكل الميدانيين من 00:00 إلى 00:00', async () => {
  const a = (await req('GET', '/api/mobile/att', tok['1'])).json, b = (await req('GET', '/api/mobile/att', tok['2'])).json, c = (await req('GET', '/api/mobile/att', tok['3'])).json;
  assert.equal(a.issue.length, 1); assert.equal(a.issue[0].code, b.issue[0].code); assert.equal(c.issue.length, 0); assert.equal(c.due.length, 0);
  const x = a.issue[0], bg = iso => new Date(Date.parse(iso) + 3 * 3600e3).toISOString();
  assert.equal(bg(x.startsAt).slice(11, 16), '00:00'); assert.equal(Date.parse(x.expiresAt) - Date.parse(x.startsAt), 86400e3);
  assert.equal(bg(x.startsAt).slice(0, 10), new Date(Date.now() + 3 * 3600e3).toISOString().slice(0, 10));
  assert.deepEqual(x.people, [], 'لا تظهر حالة الزملاء'); assert.equal(a.due[0].label, 'حضور');
  const N = async t => (await req('GET', '/api/mobile/notifications', t)).json.notifications.filter(y => /رمز الحضور والخروج/.test(y.title));
  assert.equal((await N(tok['1'])).length, 1); assert.equal((await N(tok['3'])).length, 0);
});
test('موظف إضافي يدخل في رمز اليوم فوراً ويخرج بإزالته', async () => {
  const sc = rd().attSchedules.find(x => x.allField), id3 = rd().employees.find(e => e.code === '3').id;
  const set = ids => req('POST', '/api/admin/attSchedules', admin, Object.assign({}, sc, { employeeIds: ids }));
  admin = (await req('POST', '/api/admin/login', null, { user: 'admin', pass: 'admin123' })).json.token;
  const cnt = async () => (await req('GET', '/api/mobile/att', tok['3'])).json.issue.length;
  assert.equal((await set([id3])).status, 200); assert.equal(await cnt(), 1); assert.equal((await set([])).status, 200); assert.equal(await cnt(), 0);
});
test('يتناوب المسح: حضور، خروج، حضور، خروج بلا حد يومي', async () => {
  const code = (await req('GET', '/api/mobile/att', tok['1'])).json.issue[0].code;
  assert.notEqual((await scan(tok['3'], code)).status, 200);
  const s1 = await scan(tok['1'], code); assert.equal(s1.json.label, 'حضور');
  assert.equal((await scan(tok['1'], code)).json.id, s1.json.id, 'إكمال السيلفي لا خروج'); assert.equal((await selfie(tok['1'], s1.json.id)).status, 200);
  const soon = await scan(tok['1'], code); assert.equal(soon.status, 400); assert.match(soon.json.message, /بعد دقيقتين/);
  await down(); await up({ ALTAKA_ATT_GAP_MIN: '0' }); await new Promise(r => setTimeout(r, 3600));
  assert.equal(rd().attSessions.length, 1, 'إعادة التشغيل لا تصدر رمزاً ثانياً');
  assert.equal((await req('GET', '/api/mobile/att', tok['1'])).json.due[0].label, 'خروج');
  const s2 = await req('POST', '/api/mobile/att-scan', tok['1'], { code, via: 'gallery' }); assert.equal(s2.json.label, 'خروج'); await selfie(tok['1'], s2.json.id);
  await new Promise(r => setTimeout(r, 600)); assert.deepEqual(rd().attScans.map(x => x.via), ['camera', 'gallery']);
  const st = async () => (await req('GET', '/api/mobile/att', tok['1'])).json;
  assert.equal((await st()).due.length, 0, 'بعد الخروج لا تظهر مطالبة بالحضور');
  for (const lb of ['حضور', 'خروج', 'حضور']) { const r = await scan(tok['1'], code); assert.equal(r.status, 200, r.body.toString()); assert.equal(r.json.label, lb); await selfie(tok['1'], r.json.id); }
  assert.deepEqual((await st()).mine.map(x => x.label), ['حضور', 'خروج', 'حضور', 'خروج', 'حضور']); assert.equal((await st()).due[0].label, 'خروج');
  assert.equal((await scan(tok['2'], code)).json.label, 'حضور', 'كل موظف على حدة');
});
