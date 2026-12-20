'use strict';
// (2026-12-20) وثائق المشاريع من الأرشيف العام تُعرض في «أرشيف المشاريع» لكل الموظفين،
// والأرشيف العام (الباقي) للإدارة العليا ومدير النظام ومدراء الأقسام فقط
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const { startServer } = require('./helpers');

const SCRIPT = path.join(__dirname, '..', 'erp-gateway', 'server.js');
const PDF = Buffer.from('%PDF-1.4\n% test\n');
const file = (id, rel) => ({ id, name: id + '.pdf', type: 'file', size: PDF.length, path: rel, src: 'arc' });
// عناصر كما تحفظها مزامنة ERP وأرشفة الكتب
const ITEMS = {
  'R:1': { id: 'R:1', kind: 'f', no: '11', code: 'PRJ-F03', title: 'استمارة قائمة مواد مشروع', date: '2026-12-01', deptKey: 'ops', deptName: 'إدارة العمليات', who: 'فني', by: 'مدير العمليات', files: [file('AF1', '2026-12/archive/a1.pdf')], vis: null },
  'L:ENG-1': { id: 'L:ENG-1', kind: 'l', no: 'ENG-1', title: 'كتاب تصميم منظومة', date: '2026-12-02', deptKey: 'eng', deptName: 'الإدارة الهندسية', files: [file('AF2', '2026-12/archive/a2.pdf')], vis: null },
  'R:2': { id: 'R:2', kind: 'f', no: '12', code: 'ADM-F01', title: 'تعميم إداري', date: '2026-12-03', deptKey: 'adm', deptName: 'الشؤون الإدارية', files: [file('AF3', '2026-12/archive/a3.pdf')], vis: null },
  'R:3': { id: 'R:3', kind: 'f', no: '13', code: 'HR-F01', title: 'طلب إجازة', date: '2026-12-04', deptKey: 'ops', deptName: 'إدارة العمليات', files: [], vis: { kind: 'pers', depts: ['adm', 'ops'], ownerCode: '7001' } },
  'L:FIN-1': { id: 'L:FIN-1', kind: 'l', no: 'FIN-1', title: 'كتاب مالي', date: '2026-12-05', deptKey: 'fin', deptName: 'الإدارة المالية والحسابات', files: [], vis: null }
};
let gw, admin;
const B = t => ({ Authorization: 'Bearer ' + t });
async function employee(code, name, department, jobTitle) {
  const r = await gw.req('POST', '/api/admin/employees', { headers: B(admin), body: { code, name, department, jobTitle, pin: '4321' } });
  assert.equal(r.status, 200, r.body.toString());
  const l = await gw.req('POST', '/api/mobile/login', { body: { user: code, pass: '4321', deviceId: 'd-' + code } });
  assert.equal(l.status, 200, l.body.toString());
  return { token: l.json.token, org: l.json.org };
}
const office = (p, t) => gw.req('GET', '/api/mobile/office' + p, { headers: B(t) });
const ids = r => r.json.items.map(x => x.id).sort();

test.before(async () => {
  gw = await startServer(SCRIPT, 'ALTAKA_DATA_DIR', '/api/mobile/ping', {
    'db.json': JSON.stringify({ arc: { items: ITEMS, syncAt: {} } }),
    'media/2026-12/archive/a1.pdf': PDF, 'media/2026-12/archive/a2.pdf': PDF, 'media/2026-12/archive/a3.pdf': PDF
  });
  admin = (await gw.req('POST', '/api/admin/login', { body: { user: 'admin', pass: 'admin123' } })).json.token;
});
test.after(async () => { if (gw) await gw.stop(); });

test('regular employee: project documents in the projects archive, general archive closed', async () => {
  const w = await employee('7001', 'فني تنفيذ', 'قسم التنفيذ الميداني', 'فني كهربائي');
  assert.equal(w.org.generalArc, false);
  const g = await office('/arc/list', w.token);
  assert.equal(g.status, 403);
  assert.equal((await office('/arc/list?scope=all', w.token)).status, 403);
  const p = await office('/arc/list?scope=proj', w.token);
  assert.equal(p.status, 200);
  assert.deepEqual(ids(p), ['L:ENG-1', 'R:1'], 'only unrestricted ops/eng/sales/pur items');
  assert.ok(p.json.items.every(x => x.proj));
  const f1 = await gw.req('GET', '/api/mobile/office/arc/file/R:1/AF1', { headers: B(w.token) });
  assert.equal(f1.status, 200);
  assert.deepEqual(f1.body, PDF);
  // ملف من الأرشيف العام مغلق عليه
  assert.equal((await gw.req('GET', '/api/mobile/office/arc/file/R:2/AF3', { headers: B(w.token) })).status, 404);
});

test('department manager and top management keep the general archive', async () => {
  const m = await employee('7002', 'مدير العمليات', 'إدارة العمليات', 'مدير العمليات');
  assert.equal(m.org.generalArc, true);
  const g = await office('/arc/list', m.token);
  assert.equal(g.status, 200);
  // وثائق المشاريع انتقلت من العام؛ المقيّد يتبع قواعده (طلب الإجازة يراه مدير إدارته)
  assert.deepEqual(ids(g), ['L:FIN-1', 'R:2', 'R:3']);
  assert.equal((await gw.req('GET', '/api/mobile/office/arc/file/R:2/AF3', { headers: B(m.token) })).status, 200);
  assert.deepEqual(ids(await office('/arc/list?scope=all', m.token)), ['L:ENG-1', 'L:FIN-1', 'R:1', 'R:2', 'R:3']);

  const top = await employee('7003', 'المدير العام', 'الإدارة العليا', 'المدير العام');
  assert.deepEqual(ids(await office('/arc/list', top.token)), ['L:FIN-1', 'R:2', 'R:3']);
  // مدير قسم آخر لا يرى الطلب الشخصي المقيّد لغير إدارته
  const fm = await employee('7004', 'مدير المالية', 'الإدارة المالية والحسابات', 'مدير الحسابات');
  assert.deepEqual(ids(await office('/arc/list', fm.token)), ['L:FIN-1', 'R:2']);
});
