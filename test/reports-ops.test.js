'use strict';
// إدارة العمليات: «جمع التقارير» لفترة يحددها الموظف في استمارة واحدة، ثم إرسالها إلى مدير القسم للاعتماد (2026-12-22)
process.env.ALTAKA_TEST_CLOCK = '1';
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const { startServer } = require('./helpers');

const SCRIPT = path.join(__dirname, '..', 'erp-gateway', 'server.js');
let gw, admin, top, ops, mgr, sales;
const A = () => ({ Authorization: 'Bearer ' + admin });
const B = t => ({ Authorization: 'Bearer ' + t });
const office = (method, p, t, body) => gw.req(method, '/api/mobile/office' + p, { headers: B(t), body });

async function employee(code, name, department, jobTitle) {
  const r = await gw.req('POST', '/api/admin/employees', { headers: A(), body: { code, name, department, jobTitle, pin: '4321', erpUser: 'U' + code } });
  assert.equal(r.status, 200, r.body.toString());
  const l = await gw.req('POST', '/api/mobile/login', { body: { user: code, pass: '4321', deviceId: 'd-' + code } });
  assert.equal(l.status, 200, l.body.toString());
  return { id: r.json.item.id, token: l.json.token };
}
async function daily(t, date, task, extra) {
  const r = await office('POST', '/reports', t, Object.assign({ kind: 'daily', date, tasks: [{ task, status: 'منجزة', pct: '100', notes: 'تم', details: 'تفاصيل ' + task }] }, extra || {}));
  assert.equal(r.status, 200, r.body.toString());
  return r.json.report;
}

test.before(async () => {
  gw = await startServer(SCRIPT, 'ALTAKA_DATA_DIR', '/api/mobile/ping');
  admin = (await gw.req('POST', '/api/admin/login', { body: { user: 'admin', pass: 'admin123' } })).json.token;
  top = await employee('6000', 'المدير العام', 'الإدارة العليا', 'المدير العام');
  mgr = await employee('6001', 'مدير العمليات', 'إدارة العمليات', 'مدير العمليات');
  ops = await employee('6002', 'فني تنفيذ', 'قسم التنفيذ الميداني', 'فني');
  sales = await employee('6003', 'مندوب', 'إدارة المبيعات والتسويق', 'موظف مبيعات');
});
test.after(async () => { if (gw) await gw.stop(); });

const collect = (t, from, to) => office('POST', '/reports/collect', t, { from, to });

test('collect: one form for the chosen period, sent by the employee, approved by the manager', async () => {
  for (const kind of ['weekly', 'monthly', 'period']) assert.equal((await office('POST', '/reports', ops.token, { kind, date: '2026-11-18', dateTo: '2026-11-24', tasks: [{ task: 'x' }] })).status, 400);
  await daily(ops.token, '2026-11-15', 'خارج الفترة');
  await daily(ops.token, '2026-11-20', 'تركيب منظومة', { support: [{ info: 'زبون', problem: 'عطل', solution: 'إصلاح' }], obstacles: 'نقص كيبل' });
  await daily(ops.token, '2026-11-21', 'صيانة انفرتر');
  await daily(ops.token, '2026-11-23', 'فحص بطاريات');
  await daily(mgr.token, '2026-11-21', 'مهمة المدير');
  // أخطاء الفترة، ومن خارج العمليات
  assert.equal((await collect(ops.token, '2026-11-23', '2026-11-20')).status, 400);
  assert.equal((await collect(ops.token, '', '2026-11-20')).status, 400);
  assert.equal((await collect(ops.token, '2026-02-31', '2026-03-05')).status, 400);
  assert.equal((await collect(ops.token, '2026-10-01', '2026-10-05')).status, 400);
  assert.equal((await collect(sales.token, '2026-11-20', '2026-11-23')).status, 403);
  const c = await collect(ops.token, '2026-11-20', '2026-11-23');
  assert.equal(c.status, 200, c.body.toString());
  const w = c.json.report;
  assert.equal(w.kind, 'period'); assert.equal(w.status, 'pending'); assert.equal(w.canEdit, true);
  assert.deepEqual(w.tasks.map(t => t.task), ['تركيب منظومة', 'صيانة انفرتر', 'فحص بطاريات']);
  assert.equal(w.date, '2026-11-20'); assert.equal(w.dateTo, '2026-11-23'); assert.equal(w.support.length, 1);
  // الجمع مرة ثانية للفترة نفسها: لا استمارة ثانية، ويدخل التقرير المتأخر
  await daily(ops.token, '2026-11-22', 'مهمة متأخرة');
  const c2 = await collect(ops.token, '2026-11-20', '2026-11-23');
  assert.equal(c2.json.report.id, w.id); assert.equal(c2.json.report.tasks.length, 4);
  // لا يراه المدير ولا يعتمده قبل الإرسال
  const team = async () => (await office('GET', '/reports?scope=dept&kind=period', mgr.token)).json.reports;
  assert.equal((await team()).length, 0);
  assert.equal((await office('POST', '/reports/' + w.id + '/review', mgr.token, { decision: 'approve' })).status, 400);
  // حفظ دون إرسال، ثم لا يُكتب فوق التعديل
  const tasks = w.tasks.slice(0, 2).concat([{ task: 'مهمة أضافها الموظف', status: 'قيد التنفيذ', pct: '50' }]);
  const k = await office('POST', '/reports', ops.token, { id: w.id, kind: 'period', draft: true, tasks, summary: 'ملخص معدّل' });
  assert.equal(k.json.report.status, 'pending'); assert.equal((await team()).length, 0);
  const c3 = await collect(ops.token, '2026-11-20', '2026-11-23');
  assert.equal(c3.json.existing, true); assert.equal(c3.json.report.summary, 'ملخص معدّل');
  // الإرسال: الفترة ثابتة، ويصل إشعار للمدير
  const s = await office('POST', '/reports', ops.token, { id: w.id, kind: 'period', date: '2026-01-01', dateTo: '2026-01-02', tasks, summary: 'ملخص معدّل' });
  assert.equal(s.json.report.status, 'submitted'); assert.equal(s.json.report.date, '2026-11-20');
  assert.equal((await team()).length, 1);
  const inbox = (await gw.req('GET', '/api/mobile/notifications', { headers: B(mgr.token) })).json.notifications;
  assert.ok(inbox.some(n => /التقرير المجمّع/.test(n.title)));
  assert.equal((await office('POST', '/reports/' + w.id + '/review', mgr.token, { decision: 'return', note: 'أضف التفاصيل' })).status, 200);
  assert.equal((await office('POST', '/reports', ops.token, { id: w.id, kind: 'period', tasks, summary: 'بعد الإعادة' })).json.report.status, 'submitted');
  assert.equal((await office('POST', '/reports/' + w.id + '/review', mgr.token, { decision: 'approve' })).json.report.status, 'approved');
  assert.equal((await office('POST', '/reports/' + w.id + '/delete', ops.token)).status, 403, 'approved is kept');
  // غير المعتمد يمكن حذفه وإعادة جمعه
  const o = (await collect(ops.token, '2026-11-20', '2026-11-22')).json.report;
  assert.equal((await office('POST', '/reports/' + o.id + '/delete', mgr.token)).status, 403);
  assert.equal((await office('POST', '/reports/' + o.id + '/delete', ops.token)).status, 200);
});

test('nothing is compiled automatically for operations; sales keeps automatic sending', async () => {
  await daily(ops.token, '2026-12-20', 'مهمة');
  await daily(sales.token, '2026-12-20', 'زيارة زبون');
  await office('POST', '/reports/compile', top.token, { now: '2026-12-31T14:00:00Z' });
  const own = (await office('GET', '/reports', ops.token)).json.reports;
  assert.equal(own.filter(r => r.kind === 'weekly' || r.kind === 'monthly').length, 0);
  const sw = (await office('GET', '/reports?kind=weekly', sales.token)).json.reports;
  assert.ok(sw.length >= 1);
  assert.ok(sw.every(r => r.status === 'submitted' && !r.confirm && !r.canEdit));
});
