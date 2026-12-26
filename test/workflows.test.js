'use strict';
// سيناريوهات العمل الأساسية من البداية للنهاية على البوابة الفعلية:
// مهمة ميدانية بخطواتها، الحضور بالرمز المجدول، الإشعارات من ERP، ودورة المشروع في المكتب
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { startServer } = require('./helpers');

const SCRIPT = path.join(__dirname, '..', 'erp-gateway', 'server.js');
let gw, admin, apiKey;
const A = () => ({ Authorization: 'Bearer ' + admin });
const B = t => ({ Authorization: 'Bearer ' + t });

function multipart(meta, files) {
  const b = '----wf' + Date.now() + Math.random().toString(16).slice(2);
  const parts = [Buffer.from(`--${b}\r\nContent-Disposition: form-data; name="meta"\r\n\r\n${JSON.stringify(meta)}\r\n`)];
  for (const f of files) parts.push(Buffer.from(`--${b}\r\nContent-Disposition: form-data; name="${f.field}"; filename="${f.name}"\r\nContent-Type: ${f.type}\r\n\r\n`), f.data, Buffer.from('\r\n'));
  parts.push(Buffer.from(`--${b}--\r\n`));
  return { body: Buffer.concat(parts), headers: { 'Content-Type': 'multipart/form-data; boundary=' + b } };
}
const JPG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4]);

async function employee(code, name, department, jobTitle, pin) {
  const r = await gw.req('POST', '/api/admin/employees', { headers: A(), body: { code, name, department, jobTitle, pin } });
  assert.equal(r.status, 200, r.body.toString());
  const l = await gw.req('POST', '/api/mobile/login', { body: { user: code, pass: pin, deviceId: 'd-' + code } });
  assert.equal(l.status, 200, l.body.toString());
  return { id: r.json.item.id, token: l.json.token, boot: l.json };
}

test.before(async () => {
  gw = await startServer(SCRIPT, 'ALTAKA_DATA_DIR', '/api/mobile/ping');
  admin = (await gw.req('POST', '/api/admin/login', { body: { user: 'admin', pass: 'admin123' } })).json.token;
  apiKey = (await gw.req('GET', '/api/admin/all', { headers: A() })).json.erpApiKey;
});
test.after(async () => { if (gw) await gw.stop(); });

test('field task: assign, warehouse arrival with selfie, status and progress update', async () => {
  const tech = await employee('3001', 'فني اختبار', 'قسم التنفيذ الميداني', 'فني كهربائي', '1111');
  assert.ok(tech.boot.perms.includes('attendance'));
  const wh = (await gw.req('POST', '/api/admin/warehouses', { headers: A(), body: { name: 'مخزن', lat: 32.48, lng: 44.42, radiusM: 300 } })).json.item;
  const t = await gw.req('POST', '/api/admin/tasks', { headers: A(), body: { type: 'execution', customerName: 'زبون', assignees: [tech.id], warehouseId: wh.id } });
  assert.equal(t.status, 200);
  const boot = (await gw.req('GET', '/api/mobile/bootstrap', { headers: B(tech.token) })).json;
  const task = boot.tasks.find(x => x.id === t.json.item.id);
  assert.ok(task, 'assigned task appears on the phone');
  const whCode = boot.warehouses.find(w => w.id === wh.id).code;
  const meta = { clientId: 'ev-1', taskId: task.id, step: 'wh_in', code: whCode, gps: { lat: 32.4801, lng: 44.4201, accuracy: 10 }, deviceTime: new Date().toISOString(), integrity: { source: 'live-camera' } };
  const mp = multipart(meta, [{ field: 'selfie', name: 's.jpg', type: 'image/jpeg', data: JPG }]);
  const up = await gw.req('POST', '/api/mobile/events', { headers: Object.assign(B(tech.token), mp.headers), body: mp.body });
  assert.equal(up.status, 200, up.body.toString());
  assert.deepEqual(up.json.flags, [], 'a valid arrival has no security flags');
  // إعادة الإرسال نفسه (بعد انقطاع) لا تكرّر السجل
  const dup = await gw.req('POST', '/api/mobile/events', { headers: Object.assign(B(tech.token), mp.headers), body: mp.body });
  assert.equal(dup.json.duplicate, true);
  const after = (await gw.req('GET', '/api/mobile/bootstrap', { headers: B(tech.token) })).json.tasks.find(x => x.id === task.id);
  assert.equal(after.status, 'in_progress');
  assert.deepEqual(after.progress.map(p => p.step), ['wh_in']);
  // باركود مزوّر وخطوة متخطاة تُعلَّم
  const bad = multipart(Object.assign({}, meta, { clientId: 'ev-2', step: 'site_done', code: 'NT' + task.no + '-00000000' }), [{ field: 'selfie', name: 's.jpg', type: 'image/jpeg', data: JPG }]);
  const r2 = await gw.req('POST', '/api/mobile/events', { headers: Object.assign(B(tech.token), bad.headers), body: bad.body });
  assert.ok(r2.json.flags.some(f => /مزوّر/.test(f)));
  assert.ok(r2.json.flags.some(f => /تخطي/.test(f)));
  // CSV الحضور يعمل
  const csv = await gw.req('GET', '/api/admin/attendance.csv?t=' + admin);
  assert.equal(csv.status, 200);
  assert.match(csv.body.toString(), /فني اختبار/);
});

test('scheduled QR attendance: issue, check, scan accepted once', async () => {
  const boss = await employee('3101', 'مسؤول', 'قسم التنفيذ الميداني', 'مشرف فريق', '2222');
  const w = await employee('3102', 'عامل', 'قسم التنفيذ الميداني', 'فني', '3333');
  const sc = await gw.req('POST', '/api/admin/attSchedules', { headers: A(), body: { name: 'فريق 1', responsibleId: boss.id, employeeIds: [w.id], slots: [], validMin: 30 } });
  assert.equal(sc.status, 200, sc.body.toString());
  const iss = await gw.req('POST', '/api/admin/att-issue', { headers: A(), body: { scheduleId: sc.json.item.id } });
  assert.equal(iss.status, 200);
  const code = iss.json.session.code;
  const shown = (await gw.req('GET', '/api/mobile/att', { headers: B(boss.token) })).json.issue;
  assert.equal(shown[0].code, code, 'responsible sees the code');
  const chk = await gw.req('POST', '/api/mobile/att-check', { headers: B(w.token), body: { code } });
  assert.equal(chk.status, 200, chk.body.toString());
  const meta = { clientId: 'as-1', sessionId: chk.json.sessionId, code, ticket: chk.json.ticket, checkedAt: chk.json.checkedAt, gps: { lat: 32.5, lng: 44.4, accuracy: 15 } };
  const mp = multipart(meta, [{ field: 'selfie', name: 's.jpg', type: 'image/jpeg', data: JPG }]);
  const up = await gw.req('POST', '/api/mobile/attScans', { headers: Object.assign(B(w.token), mp.headers), body: mp.body });
  assert.equal(up.status, 200, up.body.toString());
  const scans = (await gw.req('GET', '/api/admin/all', { headers: A() })).json.attScans;
  assert.equal(scans.find(s => s.id === up.json.id).status, 'accepted');
  // المسح الثاني بالرمز نفسه مرفوض، والرمز المزوّر مرفوض
  assert.equal((await gw.req('POST', '/api/mobile/att-check', { headers: B(w.token), body: { code } })).status, 400);
  assert.equal((await gw.req('POST', '/api/mobile/att-check', { headers: B(w.token), body: { code: code.slice(0, 7) + '000000' } })).status, 400);
  // موظف ليس في القائمة لا يمكنه تسجيل الحضور بالرمز
  const other = await employee('3103', 'غريب', 'قسم التنفيذ الميداني', 'فني', '4444');
  assert.equal((await gw.req('POST', '/api/mobile/att-check', { headers: B(other.token), body: { code } })).status, 400);
});

test('QR attendance: scan then selfie records date and time; codes carry an expiry date', async () => {
  const boss = await employee('3111', 'مسؤول ميداني', 'قسم التنفيذ الميداني', 'مشرف فريق', '2222');
  const w = await employee('3112', 'فني ميداني', 'قسم التنفيذ الميداني', 'فني', '3333');
  const hr = await employee('3113', 'موظف إداري', 'الشؤون الإدارية والدعم الإداري', 'موظف', '4444');
  const fin = await employee('3114', 'محاسب ثانٍ', 'الإدارة المالية والحسابات', 'محاسب', '5555');
  const sc = (await gw.req('POST', '/api/admin/attSchedules', { headers: A(), body: { name: 'فريق ميداني', responsibleId: boss.id, employeeIds: [w.id], slots: [], validMin: 30 } })).json.item;
  const issue = x => gw.req('POST', '/api/admin/att-issue', { headers: A(), body: Object.assign({ scheduleId: sc.id }, x) });
  const bg = ms => new Date(Date.now() + 3 * 3600e3 + ms).toISOString().slice(0, 16), DAY = 86400e3;
  for (const bad of ['x', '2027-02-31T10:00', bg(-3600e3), bg(400 * DAY)]) assert.equal((await issue({ expiresAt: bad })).status, 400, bad);
  const s1 = (await issue({ label: 'حضور', expiresAt: bg(3 * DAY) })).json.session;
  assert.equal(new Date(Date.parse(s1.expiresAt) + 3 * 3600e3).toISOString().slice(0, 16), bg(3 * DAY)); assert.equal(s1.daily, true);
  let n = 0;
  const scan = async (t, code, noSelfie) => {
    const c = await gw.req('POST', '/api/mobile/att-check', { headers: B(t), body: { code } }); if (c.status !== 200) return c;
    const mp = multipart({ clientId: 'qr-' + (++n), sessionId: c.json.sessionId, code, ticket: c.json.ticket, checkedAt: c.json.checkedAt, gps: { error: 'timeout' } }, noSelfie ? [] : [{ field: 'selfie', name: 's.jpg', type: 'image/jpeg', data: JPG }]);
    return gw.req('POST', '/api/mobile/attScans', { headers: Object.assign(B(t), mp.headers), body: mp.body });
  };
  // بلا سيلفي: لا يُحتسب الحضور ويمكن إعادة المحاولة
  assert.ok((await scan(w.token, s1.code, true)).json.flags.includes('لا توجد صورة سيلفي'));
  const ok = await scan(w.token, s1.code);
  assert.equal(ok.status, 200, ok.body.toString());
  assert.equal((await scan(w.token, s1.code)).status, 400, 'once per day');
  assert.equal((await scan(fin.token, s1.code)).status !== 200, true);
  const s2 = (await issue({ label: 'انصراف' })).json.session; assert.equal(s2.daily, false);
  assert.equal((await scan(w.token, s2.code)).status, 200, 'location is not required');
  const s3 = (await issue({ label: 'حضور' })).json.session;
  await gw.req('POST', '/api/admin/att-cancel', { headers: A(), body: { id: s3.id } });
  assert.match((await scan(w.token, s3.code)).json.message, /انتهت صلاحية/);
  // السجل: الشؤون الإدارية فقط
  const day = bg(0).slice(0, 10), log = t => gw.req('GET', '/api/mobile/office/field-attendance?from=' + day + '&to=' + day, { headers: B(t) });
  const L = (await log(hr.token)).json.items.filter(x => x.name === 'فني ميداني');
  assert.deepEqual(L.map(x => x.label).sort(), ['انصراف', 'حضور']); assert.equal(L[0].date, day); assert.match(L[0].time, /^\d\d:\d\d$/);
  assert.ok(L.every(x => x.selfie));
  const pic = t => gw.req('GET', '/api/mobile/office/field-attendance/' + L[0].id + '/selfie', { headers: B(t) });
  const im = await pic(hr.token); assert.equal(im.status, 200); assert.ok(Buffer.from(im.body).equals(JPG));
  assert.equal((await pic(fin.token)).status, 403);
  assert.equal((await log(fin.token)).status, 403); assert.equal((await log(w.token)).status, 403);
  assert.equal((await gw.req('GET', '/api/mobile/office/field-attendance?from=2026-12-02&to=2026-12-01', { headers: B(hr.token) })).status, 400);
});

test('QR attendance: the scan registers at once, the selfie is added to the same record', async () => {
  const boss = await employee('3121', 'مسؤول ب', 'قسم التنفيذ الميداني', 'مشرف', '2222');
  const w = await employee('3122', 'موظف إداري ب', 'الإدارة المالية والحسابات', 'موظف', '3333'); // ملفه «مكتب» بلا صلاحية حضور
  const x = await employee('3123', 'غير محدد', 'الإدارة المالية والحسابات', 'موظف', '4444');
  const hr = await employee('3124', 'إداري ج', 'الشؤون الإدارية والدعم الإداري', 'موظف', '5555');
  const sc = (await gw.req('POST', '/api/admin/attSchedules', { headers: A(), body: { name: 'فريق ب', responsibleId: boss.id, employeeIds: [w.id], slots: [], validMin: 30 } })).json.item;
  const code = (await gw.req('POST', '/api/admin/att-issue', { headers: A(), body: { scheduleId: sc.id, label: 'حضور' } })).json.session.code;
  const scan = t => gw.req('POST', '/api/mobile/att-scan', { headers: B(t), body: { code } });
  const day = new Date(Date.now() + 3 * 3600e3).toISOString().slice(0, 10);
  const row = async () => (await gw.req('GET', '/api/mobile/office/field-attendance?from=' + day + '&to=' + day, { headers: B(hr.token) })).json.items.filter(y => y.name === 'موظف إداري ب');
  assert.notEqual((await scan(x.token)).status, 200, 'not listed');
  assert.equal((await gw.req('GET', '/api/mobile/att', { headers: B(w.token) })).json.mine.length, 0);
  const s = await scan(w.token); assert.equal(s.status, 200, s.body.toString()); assert.equal(s.json.again, false);
  let L = await row(); assert.equal(L.length, 1, 'registered before the selfie'); assert.equal(L[0].selfie, false); assert.deepEqual(L[0].notes, ['لم يُلتقط السيلفي']);
  assert.equal((await gw.req('GET', '/api/mobile/att', { headers: B(w.token) })).json.mine[0].label, 'حضور');
  const again = await scan(w.token); assert.equal(again.json.id, s.json.id); assert.equal(again.json.again, true, 'rescan resumes the selfie');
  const pic = (t, files) => { const mp = multipart({ clientId: 'sf-1', scanId: s.json.id, gps: { lat: 32.5, lng: 44.4, accuracy: 9 } }, files); return gw.req('POST', '/api/mobile/attSelfies', { headers: Object.assign(B(t), mp.headers), body: mp.body }); };
  const F = [{ field: 'selfie', name: 's.jpg', type: 'image/jpeg', data: JPG }];
  assert.equal((await pic(x.token, F)).status, 404, 'someone else'); assert.equal((await pic(w.token, [])).status, 400);
  assert.equal((await pic(w.token, F)).status, 200); assert.equal((await pic(w.token, F)).json.duplicate, true);
  L = await row(); assert.equal(L.length, 1); assert.equal(L[0].selfie, true); assert.equal(L[0].lat, 32.5); assert.deepEqual(L[0].notes, []);
  assert.equal((await scan(w.token)).status, 400, 'done for this code');
});

test('ERP notification reaches the targeted employee only and read receipts flow back', async () => {
  const a = await employee('3201', 'مستلم', 'قسم التنفيذ الميداني', 'فني', '5555');
  const b = await employee('3202', 'غير مستلم', 'قسم التنفيذ الميداني', 'فني', '6666');
  const n = await gw.req('POST', '/api/erp/notify', { headers: { 'X-Api-Key': apiKey }, body: { erpId: 'N-1', title: 'تبليغ', body: 'نص', codes: ['3201'] } });
  assert.equal(n.status, 200);
  assert.equal(n.json.recipients, 1);
  const la = (await gw.req('GET', '/api/mobile/notifications', { headers: B(a.token) })).json.notifications;
  const lb = (await gw.req('GET', '/api/mobile/notifications', { headers: B(b.token) })).json.notifications;
  assert.ok(la.some(x => x.title === 'تبليغ'));
  assert.ok(!lb.some(x => x.title === 'تبليغ'));
  // غير المستلم لا يستطيع تعليمها مقروءة
  assert.equal((await gw.req('POST', '/api/mobile/notifications/read', { headers: B(b.token), body: { ids: [la[0].id] } })).json.marked, 0);
  assert.equal((await gw.req('POST', '/api/mobile/notifications/read', { headers: B(a.token), body: { ids: [la[0].id] } })).json.marked, 1);
  const ex = (await gw.req('GET', '/api/erp/export', { headers: { 'X-Api-Key': apiKey } })).json.notifications.find(x => x.erpId === 'N-1');
  assert.ok(ex.reads[a.id]);
});

test('office project lifecycle: sales creates, others blocked, survey moves it on', async () => {
  const sales = await employee('3301', 'مندوب', 'إدارة المبيعات والتسويق', 'موظف مبيعات', '7777');
  const eng = await employee('3302', 'مهندس كشف', 'الإدارة الهندسية', 'مهندس', '8888');
  const fin = await employee('3303', 'محاسب', 'الإدارة المالية والحسابات', 'محاسب', '9999');
  assert.equal((await gw.req('POST', '/api/mobile/office/projects', { headers: B(fin.token), body: { type: 'منزلي', customer: { name: 'x' } } })).status, 403, 'only sales can create');
  const c = await gw.req('POST', '/api/mobile/office/projects', { headers: B(sales.token), body: { type: 'منزلي', customer: { name: 'زبون منزلي', phone: '0770' }, capacity: '10kW' } });
  assert.equal(c.status, 200, c.body.toString());
  const id = c.json.project.id;
  assert.equal(c.json.project.stage, 'survey');
  assert.equal((await gw.req('POST', '/api/mobile/office/projects/' + id + '/action', { headers: B(fin.token), body: { action: 'survey_done' } })).status, 403, 'finance cannot finish the survey');
  assert.equal((await gw.req('POST', '/api/mobile/office/projects/' + id + '/action', { headers: B(eng.token), body: { action: 'survey_done' } })).status, 400, 'survey form required first');
  assert.equal((await gw.req('POST', '/api/mobile/office/projects/' + id + '/form', { headers: B(eng.token), body: { key: 'survey', data: { roof: 'كونكريت' } } })).status, 200);
  const done = await gw.req('POST', '/api/mobile/office/projects/' + id + '/action', { headers: B(eng.token), body: { action: 'survey_done', needDesign: false } });
  assert.equal(done.status, 200, done.body.toString());
  assert.equal(done.json.project.stage, 'pricing');
  assert.equal((await gw.req('POST', '/api/mobile/office/projects/' + id + '/action', { headers: B(eng.token), body: { action: 'survey_done' } })).status, 400, 'action not valid in this stage');
});

test('CSV export neutralizes spreadsheet formulas', async () => {
  const evil = await employee('3401', '=HYPERLINK("http://x","click")', 'قسم التنفيذ الميداني', 'فني', '1212');
  assert.ok(evil.id);
  const t = await gw.req('POST', '/api/admin/tasks', { headers: A(), body: { type: 'execution', customerName: '+cmd', assignees: [evil.id] } });
  const meta = { clientId: 'ev-csv', taskId: t.json.item.id, step: 'wh_in', code: 'x', gps: {}, deviceTime: new Date().toISOString() };
  const mp = multipart(meta, []);
  await gw.req('POST', '/api/mobile/events', { headers: Object.assign(B(evil.token), mp.headers), body: mp.body });
  const csv = (await gw.req('GET', '/api/admin/attendance.csv?t=' + admin)).body.toString();
  assert.match(csv, /"'=HYPERLINK/);
  assert.match(csv, /,'\+cmd,/);
  assert.doesNotMatch(csv, /,=HYPERLINK|,"=HYPERLINK|,\+cmd,/);
});

test('db.json is persisted atomically (no leftover temp file)', async () => {
  await new Promise(r => setTimeout(r, 200));
  const db = JSON.parse(fs.readFileSync(path.join(gw.dir, 'db.json'), 'utf8'));
  assert.ok(db.employees.some(e => e.code === '3001'));
  assert.ok(db.events.some(e => e.clientId === 'ev-1'));
  assert.ok(!fs.existsSync(path.join(gw.dir, 'db.json.tmp')));
});
