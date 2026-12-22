'use strict';
// الزيارات الميدانية: للمبيعات والتسويق والإدارة العليا، والتعديل لمن أدخلها أو مدير المبيعات (2026-12-22)
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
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
  emp.top = await add('6000', 'المدير العام', 'الإدارة العليا', 'المدير العام');
  emp.a = await add('6001', 'موظف مبيعات أ', 'إدارة المبيعات والتسويق', 'موظف مبيعات');
  emp.b = await add('6002', 'موظف مبيعات ب', 'إدارة المبيعات والتسويق', 'موظف مبيعات');
  emp.mgr = await add('6003', 'مدير المبيعات', 'إدارة المبيعات والتسويق', 'مدير إدارة المبيعات والتسويق');
  emp.fin = await add('6004', 'موظف مالية', 'الإدارة المالية والحسابات', 'محاسب');
});
test.after(() => gw.stop());

test('إدخال الزيارة وظهورها لكل القسم، ومنعها عن الإدارات الأخرى', async () => {
  const r = await api('POST', '/visits', emp.a, { place: ' دائرة كهرباء ', person: 'أحمد', phone: '07701234567', notes: 'سطر\nثانٍ' });
  assert.equal(r.status, 200); assert.equal(r.json.item.place, 'دائرة كهرباء'); assert.equal(r.json.item.byName, 'موظف مبيعات أ');
  for (const t of [emp.b, emp.mgr, emp.top]) assert.equal((await api('GET', '/visits', t)).json.items.length, 1);
  assert.equal((await api('GET', '/visits', emp.fin)).status, 403);
  assert.equal((await api('POST', '/visits', emp.fin, { place: 'x' })).status, 403);
  assert.equal((await api('GET', '/visits', 'bad')).status, 401);
  assert.equal((await api('GET', '/me', emp.a)).json.visits, true); assert.equal((await api('GET', '/me', emp.fin)).json.visits, false);
});
test('اسم الدائرة إلزامي', async () => { assert.equal((await api('POST', '/visits', emp.a, { place: '  ', person: 'س' })).status, 400); });
test('التعديل والحذف لمن أدخلها أو المدير فقط', async () => {
  const id = (await api('GET', '/visits', emp.a)).json.items[0].id;
  assert.equal((await api('GET', '/visits', emp.b)).json.items[0].canEdit, false);
  assert.equal((await api('POST', '/visits', emp.b, { id, place: 'تغيير' })).status, 403);
  assert.equal((await api('POST', '/visits/' + id + '/delete', emp.b)).status, 403);
  assert.equal((await api('POST', '/visits/' + id + '/delete', emp.fin)).status, 403);
  const m = await api('POST', '/visits', emp.mgr, { id, place: 'مركز صحي', person: 'علي', phone: '', notes: '' });
  assert.equal(m.status, 200); assert.equal(m.json.item.byName, 'موظف مبيعات أ'); assert.equal(m.json.item.updatedBy, 'مدير المبيعات');
  assert.equal((await api('POST', '/visits/' + id + '/delete', emp.a)).status, 200);
  assert.equal((await api('GET', '/visits', emp.a)).json.items.length, 0);
  assert.equal((await api('POST', '/visits', emp.a, { id, place: 'س' })).status, 404);
});
