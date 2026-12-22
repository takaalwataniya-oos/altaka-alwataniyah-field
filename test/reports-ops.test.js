'use strict';
// إدارة العمليات: الأسبوعي والشهري يُجمعان في استمارة واحدة ويراجعهما الموظف قبل إرسالهما للاعتماد (2026-12-22)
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

test('operations weekly report: one form, employee reviews, then manager approves', async () => {
  // لا تُكتب الأسبوعية يدوياً في العمليات
  const man = await office('POST', '/reports', ops.token, { kind: 'weekly', date: '2026-12-18', dateTo: '2026-12-24', tasks: [{ task: 'x' }] });
  assert.equal(man.status, 400);
  // تقارير يومية في أسبوع الجمعة 18 – الخميس 24/12/2026
  await daily(ops.token, '2026-12-20', 'تركيب منظومة', { support: [{ info: 'زبون', problem: 'عطل', solution: 'إصلاح' }], obstacles: 'نقص كيبل' });
  await daily(ops.token, '2026-12-21', 'صيانة انفرتر');
  await daily(ops.token, '2026-12-23', 'فحص بطاريات');
  // خميس 24/12 الساعة 5 مساءً بتوقيت بغداد
  const c = await office('POST', '/reports/compile', top.token, { now: '2026-12-24T14:00:00Z' });
  assert.equal(c.status, 200, c.body.toString());
  const mine = (await office('GET', '/reports?kind=weekly', ops.token)).json.reports;
  assert.equal(mine.length, 1, 'one weekly form');
  const w = mine[0];
  assert.equal(w.status, 'pending');
  assert.equal(w.confirm, true);
  assert.equal(w.canEdit, true);
  assert.equal(w.tasks.length, 3, 'all daily tasks merged into one form');
  assert.equal(w.date, '2026-12-18'); assert.equal(w.dateTo, '2026-12-24');
  assert.equal(w.support.length, 1);
  // لا يظهر للمدير ولا يُعتمد قبل موافقة الموظف
  const team = (await office('GET', '/reports?scope=dept&kind=weekly', mgr.token)).json.reports;
  assert.ok(!team.some(r => r.id === w.id), 'hidden from the manager while pending');
  assert.equal((await office('POST', '/reports/' + w.id + '/review', mgr.token, { decision: 'approve' })).status, 400);
  // إشعار للموظف
  const inbox = (await gw.req('GET', '/api/mobile/notifications', { headers: B(ops.token) })).json.notifications;
  assert.ok(inbox.some(n => /جاهز لمراجعتك/.test(n.title)));
  // الموظف يعدّل ويوافق (لا يغيّر الفترة)
  const tasks = w.tasks.slice(0, 2).concat([{ task: 'مهمة أضافها الموظف', status: 'قيد التنفيذ', pct: '50', notes: '', details: '' }]);
  const s = await office('POST', '/reports', ops.token, { id: w.id, kind: 'weekly', date: '2026-01-01', dateTo: '2026-01-02', tasks, summary: 'ملخص معدّل', obstacles: w.obstacles, plan: ['متابعة'] });
  assert.equal(s.status, 200, s.body.toString());
  assert.equal(s.json.report.status, 'submitted');
  assert.equal(s.json.report.date, '2026-12-18');
  assert.equal(s.json.report.tasks.length, 3);
  // إعادة التجميع لا تكتب فوق تعديل الموظف
  await daily(ops.token, '2026-12-22', 'مهمة متأخرة');
  await office('POST', '/reports/compile', top.token, { now: '2026-12-24T14:10:00Z' });
  const after = (await office('GET', '/reports?kind=weekly', ops.token)).json.reports;
  assert.equal(after.length, 1);
  assert.equal(after[0].summary, 'ملخص معدّل');
  // المدير يرى التقرير ويعيده ثم يعتمده
  const team2 = (await office('GET', '/reports?scope=dept&kind=weekly', mgr.token)).json.reports;
  assert.ok(team2.some(r => r.id === w.id));
  assert.equal((await office('POST', '/reports/' + w.id + '/review', mgr.token, { decision: 'return', note: 'أضف التفاصيل' })).status, 200);
  assert.equal((await office('POST', '/reports', ops.token, { id: w.id, kind: 'weekly', tasks, summary: 'بعد الإعادة' })).status, 200);
  const ap = await office('POST', '/reports/' + w.id + '/review', mgr.token, { decision: 'approve' });
  assert.equal(ap.status, 200, ap.body.toString());
  assert.equal(ap.json.report.status, 'approved');
  // لا يُحذف التجميع
  assert.equal((await office('POST', '/reports/' + w.id + '/delete', ops.token)).status, 403);
});

test('periods before the rollout are not compiled for operations; sales keeps automatic sending', async () => {
  await daily(ops.token, '2026-12-14', 'مهمة قديمة');
  await daily(sales.token, '2026-12-20', 'زيارة زبون');
  await office('POST', '/reports/compile', top.token, { now: '2026-12-24T14:00:00Z' });
  const old = (await office('GET', '/reports?kind=weekly', ops.token)).json.reports.filter(r => r.date === '2026-12-11');
  assert.equal(old.length, 0);
  const sw = (await office('GET', '/reports?kind=weekly', sales.token)).json.reports;
  assert.ok(sw.length >= 1);
  assert.ok(sw.every(r => r.status === 'submitted' && !r.confirm && !r.canEdit));
});
