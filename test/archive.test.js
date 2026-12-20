'use strict';
// الانتماء لأكثر من قسم، وأرشفة ملف التنفيذ بعد موافقة الجودة واطلاع المبيعات والتسويق عليه (2026-12-20)
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const { startServer } = require('./helpers');

const SCRIPT = path.join(__dirname, '..', 'erp-gateway', 'server.js');
let gw, admin;
const A = () => ({ Authorization: 'Bearer ' + admin });
const B = t => ({ Authorization: 'Bearer ' + t });
const JPG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 9, 8, 7, 6]);

function multipart(meta, files) {
  const b = '----ar' + Date.now() + Math.random().toString(16).slice(2);
  const parts = [Buffer.from(`--${b}\r\nContent-Disposition: form-data; name="meta"\r\n\r\n${JSON.stringify(meta)}\r\n`)];
  for (const f of files) parts.push(Buffer.from(`--${b}\r\nContent-Disposition: form-data; name="${f.field}"; filename="${f.name}"\r\nContent-Type: ${f.type}\r\n\r\n`), f.data, Buffer.from('\r\n'));
  parts.push(Buffer.from(`--${b}--\r\n`));
  return { body: Buffer.concat(parts), headers: { 'Content-Type': 'multipart/form-data; boundary=' + b } };
}
async function employee(code, name, department, jobTitle, extraDepartments) {
  const body = { code, name, department, jobTitle, pin: '4321' };
  if (extraDepartments) body.extraDepartments = extraDepartments;
  const r = await gw.req('POST', '/api/admin/employees', { headers: A(), body });
  assert.equal(r.status, 200, r.body.toString());
  const l = await gw.req('POST', '/api/mobile/login', { body: { user: code, pass: '4321', deviceId: 'd-' + code } });
  assert.equal(l.status, 200, l.body.toString());
  return { id: r.json.item.id, item: r.json.item, token: l.json.token, boot: l.json };
}
const office = (method, p, t, body) => gw.req(method, '/api/mobile/office' + p, { headers: B(t), body });

test.before(async () => {
  gw = await startServer(SCRIPT, 'ALTAKA_DATA_DIR', '/api/mobile/ping');
  admin = (await gw.req('POST', '/api/admin/login', { body: { user: 'admin', pass: 'admin123' } })).json.token;
});
test.after(async () => { if (gw) await gw.stop(); });

test('employee can belong to more than one department', async () => {
  const plain = await employee('5001', 'محاسب فقط', 'الإدارة المالية والحسابات', 'محاسب');
  const multi = await employee('5002', 'محاسب ومسوّق', 'الإدارة المالية والحسابات', 'محاسب', ['إدارة المبيعات والتسويق', 'قسم التنفيذ الميداني', 'الإدارة المالية والحسابات', 'إدارة المبيعات والتسويق']);
  // الأساسي لا يتكرر في الإضافية، والمكرر يُحذف
  assert.deepEqual(multi.item.extraDepartments, ['إدارة المبيعات والتسويق', 'قسم التنفيذ الميداني']);
  const mePlain = (await office('GET', '/me', plain.token)).json;
  const meMulti = (await office('GET', '/me', multi.token)).json;
  assert.deepEqual(mePlain.depts, ['fin']);
  assert.deepEqual(meMulti.depts.sort(), ['fin', 'ops', 'sales']);
  assert.equal(meMulti.dept, 'fin', 'primary department unchanged');
  assert.equal(meMulti.canCreate, true, 'sales membership allows adding projects');
  assert.equal(mePlain.canCreate, false);
  // الصلاحيات التلقائية تجمع صلاحيات كل الأقسام
  assert.ok(!plain.boot.perms.includes('execution'));
  assert.ok(multi.boot.perms.includes('execution'), 'field execution department grants execution app');
  // تعديل الموظف دون إرسال الحقل يُبقي الأقسام الإضافية، وإرسال مصفوفة فارغة يزيلها
  const keep = await gw.req('POST', '/api/admin/employees', { headers: A(), body: { id: multi.id, code: '5002', name: 'محاسب ومسوّق', department: 'الإدارة المالية والحسابات', jobTitle: 'محاسب' } });
  assert.deepEqual(keep.json.item.extraDepartments, ['إدارة المبيعات والتسويق', 'قسم التنفيذ الميداني']);
  const clear = await gw.req('POST', '/api/admin/employees', { headers: A(), body: { id: plain.id, code: '5001', name: 'محاسب فقط', department: 'الإدارة المالية والحسابات', jobTitle: 'محاسب', extraDepartments: [] } });
  assert.equal((clear.json.item.extraDepartments || []).length, 0, 'cleared');
  // التبليغ لإدارة يصل لمن ينتمي إليها كقسم إضافي
  const top = await employee('5003', 'المدير العام', 'الإدارة العليا', 'المدير العام');
  const n = await office('POST', '/notices', top.token, { title: 'للمبيعات', body: 'x', mode: 'depts', depts: ['sales'] });
  assert.equal(n.status, 200, n.body.toString());
  const inbox = (await gw.req('GET', '/api/mobile/notifications', { headers: B(multi.token) })).json.notifications;
  assert.ok(inbox.some(x => x.title === 'للمبيعات'));
});

test('execution forms are archived after quality approval and opened to sales & marketing', async () => {
  const sales = await employee('5101', 'مندوب', 'إدارة المبيعات والتسويق', 'موظف مبيعات');
  const eng = await employee('5102', 'مهندس', 'الإدارة الهندسية', 'مهندس');
  const fin = await employee('5103', 'محاسب', 'الإدارة المالية والحسابات', 'محاسب');
  const ops = await employee('5104', 'منفذ', 'قسم التنفيذ الميداني', 'فني كهربائي');
  const qa = await employee('5105', 'مراقب جودة', 'قسم الجودة', 'مهندس جودة');
  const pur = await employee('5106', 'مشتريات', 'إدارة المشتريات والتجارة العامة', 'موظف');
  const finMkt = await employee('5107', 'محاسب ومسوّق', 'الإدارة المالية والحسابات', 'محاسب', ['إدارة المبيعات والتسويق']);

  const c = await office('POST', '/projects', sales.token, { type: 'زراعي', customer: { name: 'مزرعة النخيل', phone: '07701234567', address: 'الحلة', gps: '32.48,44.42' }, capacity: '20kW' });
  assert.equal(c.status, 200, c.body.toString());
  const id = c.json.project.id, no = c.json.project.no;
  const act = async (t, action, extra) => { const r = await office('POST', '/projects/' + id + '/action', t, Object.assign({ action }, extra || {})); assert.equal(r.status, 200, action + ': ' + r.body.toString()); return r.json.project; };
  const form = async (t, key, data) => { const r = await office('POST', '/projects/' + id + '/form', t, { key, data }); assert.equal(r.status, 200, key + ': ' + r.body.toString()); };

  await form(eng.token, 'survey', { roof: 'كونكريت' });
  await act(eng.token, 'survey_done', { needDesign: false });
  await form(fin.token, 'offer', { total: '12500000' });
  await act(fin.token, 'priced');
  await act(sales.token, 'approve');
  await form(ops.token, 'equip', { rows: [{ item: 'ألواح شمسية', model: 'JA 550', count: '36', serial: 'SN1, SN2' }, { item: 'انفرتر', model: '', count: '' }] });
  // تقرير/صورة في مرحلة التنفيذ
  const fileMp = multipart({}, [{ field: 'file', name: 'site.jpg', type: 'image/jpeg', data: JPG }]);
  const up = await gw.req('POST', '/api/mobile/office/projects/' + id + '/files', { headers: Object.assign(B(ops.token), fileMp.headers), body: fileMp.body });
  assert.equal(up.status, 200, up.body.toString());
  // استمارة تنفيذ ميدانية من التطبيق، مرتبطة بالمشروع برقم العقد في المهمة
  const task = await gw.req('POST', '/api/admin/tasks', { headers: A(), body: { type: 'execution', customerName: 'مزرعة النخيل', contractNo: no, assignees: [ops.id] } });
  assert.equal(task.status, 200);
  const fm = multipart({ clientId: 'fx-1', taskId: task.json.item.id, formType: 'execution', title: 'معلومات تنفيذ – مزرعة النخيل', values: { panels: '36', notes: 'تم التركيب' }, photoCats: { 'p_1.jpg': 'صور الألواح' } }, [{ field: 'photo', name: 'p_1.jpg', type: 'image/jpeg', data: JPG }]);
  const fr = await gw.req('POST', '/api/mobile/forms', { headers: Object.assign(B(ops.token), fm.headers), body: fm.body });
  assert.equal(fr.status, 200, fr.body.toString());
  // استمارة تنفيذ لمشروع آخر لا تُربط
  const other = await gw.req('POST', '/api/admin/tasks', { headers: A(), body: { type: 'execution', customerName: 'آخر', contractNo: 'X-999', assignees: [ops.id] } });
  const fm2 = multipart({ clientId: 'fx-2', taskId: other.json.item.id, formType: 'execution', title: 'مشروع آخر', values: {} }, []);
  assert.equal((await gw.req('POST', '/api/mobile/forms', { headers: Object.assign(B(ops.token), fm2.headers), body: fm2.body })).status, 200);

  await act(ops.token, 'exec_done');
  // قبل موافقة الجودة لا يوجد ملف مؤرشف
  assert.equal((await office('GET', '/projects/' + id + '/dossier', sales.token)).status, 404);
  assert.equal((await office('POST', '/projects/' + id + '/action', qa.token, { action: 'qa_pass' })).status, 400, 'precheck form required');
  await form(qa.token, 'precheck', { ok: true });
  await form(qa.token, 'handover', { date: '2026-12-19' });
  const done = await act(qa.token, 'qa_pass', { note: 'مطابق' });
  assert.equal(done.stage, 'done');
  assert.ok(done.execArchive, 'archive summary on the project');
  assert.deepEqual(done.execArchive.forms.sort(), ['equip', 'handover', 'precheck']);
  assert.equal(done.execArchive.files, 1);
  assert.equal(done.execArchive.field, 1);
  assert.equal(done.execArchive.byName, 'مراقب جودة');

  // ظاهر في أرشيف المشاريع
  const arch = (await office('GET', '/projects?scope=archive', pur.token)).json.projects.find(p => p.id === id);
  assert.ok(arch && arch.execArchived);

  // المبيعات والتسويق (ومن ينتمي إليها كقسم إضافي) يطّلعون على ملف التنفيذ كاملاً
  for (const who of [sales, finMkt]) {
    const d = await office('GET', '/projects/' + id + '/dossier', who.token);
    assert.equal(d.status, 200, d.body.toString());
    assert.equal(d.json.project.can.dossier, true);
    assert.equal(d.json.dossier.approval.note, 'مطابق');
    assert.equal(d.json.dossier.forms.equip.data.rows[0].model, 'JA 550');
    assert.equal(d.json.dossier.files.length, 1);
    assert.equal(d.json.dossier.field.length, 1, 'only the linked field form');
    assert.equal(d.json.dossier.field[0].values.notes, 'تم التركيب');
    assert.equal(d.json.dossier.field[0].files[0].name, 'صور الألواح');
    const ph = await gw.req('GET', '/api/mobile/office/projects/' + id + '/field/forms/' + d.json.dossier.field[0].id + '/0', { headers: B(who.token) });
    assert.equal(ph.status, 200);
    assert.deepEqual(ph.body, JPG);
  }
  // المشاركون في التنفيذ يطّلعون أيضاً؛ قسم غير معني يرى المشروع في الأرشيف دون ملف التنفيذ
  assert.equal((await office('GET', '/projects/' + id + '/dossier', ops.token)).status, 200);
  assert.equal((await office('GET', '/projects/' + id, pur.token)).status, 200);
  assert.equal((await office('GET', '/projects/' + id + '/dossier', pur.token)).status, 403);
  const fid = (await office('GET', '/projects/' + id + '/dossier', sales.token)).json.dossier.field[0].id;
  assert.equal((await gw.req('GET', '/api/mobile/office/projects/' + id + '/field/forms/' + fid + '/0', { headers: B(pur.token) })).status, 403);
  // لا يمكن قراءة سجل ميداني غير مرتبط بالمشروع عبر هذا المسار
  const all = (await gw.req('GET', '/api/admin/all', { headers: A() })).json;
  const unrelated = all.forms.find(x => x.clientId === 'fx-2');
  assert.equal((await gw.req('GET', '/api/mobile/office/projects/' + id + '/field/forms/' + unrelated.id + '/0', { headers: B(sales.token) })).status, 404);

  // بيانات التسويق: للمبيعات والتسويق والإدارة العليا فقط
  assert.equal((await office('GET', '/marketing/archive', pur.token)).status, 403);
  assert.equal((await office('GET', '/marketing/archive', fin.token)).status, 403);
  const mk = await office('GET', '/marketing/archive', finMkt.token);
  assert.equal(mk.status, 200);
  const row = mk.json.rows.find(r => r.id === id);
  assert.equal(row.customer.phone, '07701234567');
  assert.equal(row.total, '12500000');
  assert.equal(row.handoverDate, '2026-12-19');
  assert.match(row.equipment, /ألواح شمسية JA 550 ×36/);
  assert.equal(row.photos, 2);
  const csv = await office('GET', '/marketing/archive?format=csv', sales.token);
  assert.equal(csv.status, 200);
  assert.match(csv.headers['content-type'], /text\/csv/);
  const text = csv.body.toString();
  assert.ok(text.startsWith('\ufeff'));
  assert.match(text, /مزرعة النخيل/);
  assert.match(text, /"12500000"/);

  // النسخة المؤرشفة ثابتة: إعادة المشروع للتنفيذ وتعديل الاستمارة لا يغيّر ما اعتمدته الجودة حتى تعتمد من جديد
  const top = await employee('5108', 'المدير المفوض', 'الإدارة العليا', 'المدير المفوض');
  assert.equal((await office('POST', '/projects/' + id + '/route', top.token, { stage: 'execution', note: 'ملاحظة زبون' })).status, 200);
  await form(ops.token, 'equip', { rows: [{ item: 'ألواح شمسية', model: 'CHANGED', count: '1' }] });
  assert.equal((await office('GET', '/projects/' + id + '/dossier', sales.token)).status, 404, 'not done any more');
  assert.equal((await office('POST', '/projects/' + id + '/route', top.token, { stage: 'done', note: 'إعادة' })).status, 200);
  const d2 = (await office('GET', '/projects/' + id + '/dossier', sales.token)).json.dossier;
  assert.equal(d2.forms.equip.data.rows[0].model, 'JA 550', 'quality-approved snapshot kept');
});

test('cancelled projects have no execution archive', async () => {
  const sales = await employee('5201', 'مندوب 2', 'إدارة المبيعات والتسويق', 'موظف مبيعات');
  const eng = await employee('5202', 'مهندس 2', 'الإدارة الهندسية', 'مهندس');
  const fin = await employee('5203', 'محاسب 2', 'الإدارة المالية والحسابات', 'محاسب');
  const id = (await office('POST', '/projects', sales.token, { type: 'منزلي', customer: { name: 'ملغى' } })).json.project.id;
  await office('POST', '/projects/' + id + '/form', eng.token, { key: 'survey', data: {} });
  await office('POST', '/projects/' + id + '/action', eng.token, { action: 'survey_done', needDesign: false });
  await office('POST', '/projects/' + id + '/form', fin.token, { key: 'offer', data: { total: '1' } });
  await office('POST', '/projects/' + id + '/action', fin.token, { action: 'priced' });
  const r = await office('POST', '/projects/' + id + '/action', sales.token, { action: 'reject', note: 'السعر' });
  assert.equal(r.json.project.stage, 'cancelled');
  assert.equal(r.json.project.execArchive, null);
  assert.equal((await office('GET', '/projects/' + id + '/dossier', sales.token)).status, 404);
  assert.ok(!(await office('GET', '/marketing/archive', sales.token)).json.rows.some(x => x.id === id));
});
