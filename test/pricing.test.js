'use strict';
// تسعير المشاريع: للمالية والإدارة العليا، والمبالغ يحسبها الخادم، واستقبال الجداول (2026-12-31)
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs'), path = require('path'), vm = require('vm');
const { startServer } = require('./helpers');
let gw, admin, emp = {};
const B = t => ({ Authorization: 'Bearer ' + t });
const api = (m, p, t, body) => gw.req(m, '/api/mobile/office' + p, { headers: B(t), body });
async function add(code, name, department, jobTitle) {
  assert.equal((await gw.req('POST', '/api/admin/employees', { headers: B(admin), body: { code, name, department, jobTitle, pin: '4321', erpUser: 'U' + code } })).status, 200);
  return (await gw.req('POST', '/api/mobile/login', { body: { user: code, pass: '4321', deviceId: 'd-' + code } })).json.token;
}
test.before(async () => {
  gw = await startServer(path.join(__dirname, '..', 'erp-gateway', 'server.js'), 'ALTAKA_DATA_DIR', '/api/mobile/ping');
  admin = (await gw.req('POST', '/api/admin/login', { body: { user: 'admin', pass: 'admin123' } })).json.token;
  emp.top = await add('7000', 'المدير العام', 'الإدارة العليا', 'المدير العام');
  emp.a = await add('7001', 'محاسب أ', 'الإدارة المالية والحسابات', 'محاسب');
  emp.b = await add('7002', 'محاسب ب', 'الإدارة المالية والحسابات', 'محاسب');
  emp.mgr = await add('7003', 'مدير المالية', 'الإدارة المالية والحسابات', 'مدير الإدارة المالية');
  emp.sales = await add('7004', 'موظف مبيعات', 'إدارة المبيعات والتسويق', 'موظف مبيعات');
});
test.after(() => gw.stop());
const COLS = [{ t: 'المادة', role: '' }, { t: 'الكمية', role: 'qty' }, { t: 'السعر', role: 'price' }, { t: 'الإجمالي', role: 'total' }];
const DOC = { project: 'منظومة 10 كيلوواط', currency: 'IQD', discount: '50,000', tables: [{ title: 'المواد', cols: COLS, rows: [['لوح', '٢٠', '150,000', ''], ['نقل', '', '', '100000'], ['', '', '', '']] }] };

test('الحفظ والترقيم وحساب المبالغ في الخادم', async () => {
  const r = await api('POST', '/pricing', emp.a, Object.assign({ sum: 1, net: 1 }, DOC));
  assert.equal(r.status, 200); const x = r.json.item;
  assert.match(x.no, /^PQ-\d{4}-001$/); assert.equal(x.sum, 3100000); assert.equal(x.net, 3050000); assert.equal(x.tables[0].rows.length, 2);
  assert.equal((await api('POST', '/pricing', emp.a, { project: ' ' })).status, 400);
});
test('الصلاحيات: المالية والإدارة العليا فقط، والتعديل لمن أعدّها أو المدير', async () => {
  for (const t of [emp.b, emp.mgr, emp.top]) assert.equal((await api('GET', '/pricing', t)).json.items.length, 1);
  assert.equal((await api('GET', '/pricing', emp.sales)).status, 403); assert.equal((await api('POST', '/pricing', emp.sales, DOC)).status, 403);
  assert.equal((await api('GET', '/me', emp.a)).json.pricing, true); assert.equal((await api('GET', '/me', emp.sales)).json.pricing, false);
  const id = (await api('GET', '/pricing', emp.b)).json.items[0].id, x = (await api('GET', '/pricing/' + id, emp.b)).json.item;
  assert.equal(x.canEdit, false); assert.equal((await api('GET', '/pricing/' + id, emp.sales)).status, 403);
  assert.equal((await api('POST', '/pricing', emp.b, Object.assign({}, DOC, { id, rev: x.rev }))).status, 403);
  assert.equal((await api('POST', '/pricing', emp.mgr, Object.assign({}, DOC, { id, rev: x.rev, discount: '' }))).json.item.net, 3100000);
  // نسخة قديمة لا تمحو تعديل المدير
  assert.equal((await api('POST', '/pricing', emp.a, Object.assign({}, DOC, { id, rev: x.rev }))).status, 409);
  assert.equal((await api('POST', '/pricing/' + id + '/delete', emp.b)).status, 403);
  assert.equal((await api('POST', '/pricing/' + id + '/delete', emp.a)).status, 200);
  assert.match((await api('POST', '/pricing', emp.a, DOC)).json.item.no, /-002$/, 'رقم المحذوف لا يُعاد');
});

const html = fs.readFileSync(path.join(__dirname, '..', 'tools', 'office.html'), 'utf8');
const core = vm.createContext({}); vm.runInContext(html.split('/*PQ-CORE*/')[1].split('/*/PQ-CORE*/')[0], core);
const J = x => JSON.parse(JSON.stringify(x));
test('استقبال جدول كميات بلا أسعار: تُضاف أعمدة السعر ويُحذف التسلسل', () => {
  const g = [['شركة س'], ['ت', 'المادة', 'الوحدة', 'الكمية'], ['1', 'كيبل', 'متر', '50'], ['2', 'لوح', 'عدد', '٢٠']];
  assert.equal(core.pqHeadRow(g), 1);
  const t = J(core.pqFromGrid(g, 1, 'x'));
  assert.deepEqual(t.cols.map(c => c.role), ['', '', 'qty', 'price', 'total']); assert.deepEqual(t.rows[1], ['لوح', 'عدد', '٢٠', '', '']);
});
test('سطر المجموع لا يُحسب مرتين، والإجمالي المختلف يُنبَّه عليه', () => {
  const g = [['البند', 'العدد', 'السعر', 'السعر الإجمالي'], ['أ', '2', '1,000', '2,000'], ['ب', '3', '10', '31'], ['المجموع الكلي', '', '', '2,031'], ['مجموعة ربط', '1', '5', '5']];
  const t = core.pqFromGrid(g, core.pqHeadRow(g), '');
  assert.equal(t.rows.length, 3); assert.equal(t.info.sumRows, 1); assert.equal(core.pqTableTotal(t), 2035);
  g[2][3] = '99'; assert.equal(core.pqFromGrid(g, 0, '').info.diff, 1);
});
test('لصق بلا عناوين، وخلية متعددة الأسطر، ومبلغ السطر بلا كمية', () => {
  const g = core.pqTsv('لوح\t"سطر\nثانٍ"\t5\r\nكيبل\tس\t7\r\n'); assert.equal(g.length, 2); assert.equal(g[0][1], 'سطر\nثانٍ'); assert.equal(core.pqHeadRow(g), -1);
  const t = core.pqFromGrid([['العمل', 'السعر'], ['نصب', '250,000']], 0, ''); assert.equal(core.pqTableTotal(t), 250000);
});
test('المبلغ كتابةً', () => {
  assert.equal(core.pqInWords(3050000, 'IQD'), 'ثلاثة ملايين وخمسون ألف دينار عراقي لا غير');
  assert.equal(core.pqInWords(1200.5, 'USD'), 'ألف ومائتان دولار أمريكي وخمسون سنتاً لا غير');
  assert.ok(isNaN(core.pqNum('x'))); assert.equal(core.pqNum('1.500.000 د.ع'), 1500000);
});
