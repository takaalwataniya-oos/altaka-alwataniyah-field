'use strict';
// الإدارة المالية: «التفاصيل» لكل مهمة وحقل «الملاحظات» أسفل المعوقات في كل أنواع التقارير (2026-12-26)
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const { startServer } = require('./helpers');
test('finance reports keep multi-line details and the remarks field', async () => {
  const gw = await startServer(path.join(__dirname, '..', 'erp-gateway', 'server.js'), 'ALTAKA_DATA_DIR', '/api/mobile/ping');
  try {
    const H = t => ({ Authorization: 'Bearer ' + t });
    const admin = (await gw.req('POST', '/api/admin/login', { body: { user: 'admin', pass: 'admin123' } })).json.token;
    await gw.req('POST', '/api/admin/employees', { headers: H(admin), body: { code: '7001', name: 'محاسب', department: 'الإدارة المالية والحسابات', jobTitle: 'محاسب', pin: '4321', erpUser: 'U7001' } });
    const t = (await gw.req('POST', '/api/mobile/login', { body: { user: '7001', pass: '4321', deviceId: 'd' } })).json.token;
    const notes = 'سطر أول\n' + 'ت'.repeat(900);
    for (const kind of ['daily', 'weekly', 'monthly']) {
      const r = await gw.req('POST', '/api/mobile/office/reports', { headers: H(t), body: { kind, date: '2026-12-20', dateTo: kind === 'daily' ? '' : '2026-12-24', tasks: [{ task: 'قيد يومية', notes }], obstacles: 'معوق', remarks: 'ملاحظة\nثانية' } });
      assert.equal(r.status, 200, r.body.toString());
      const s = (await gw.req('GET', '/api/mobile/office/reports?kind=' + kind, { headers: H(t) })).json.reports[0];
      assert.equal(s.dept, 'fin'); assert.equal(s.tasks[0].notes, notes); assert.equal(s.remarks, 'ملاحظة\nثانية'); assert.equal(s.obstacles, 'معوق');
    }
  } finally { await gw.stop(); }
});
