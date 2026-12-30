'use strict';
// طلبات الموظفين: قرار واحد فقط، من المسؤول المباشر — مع خادم ERP وهمي يقلّد قاعدة المراحل في الخادم الحقيقي
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const http = require('http'), fs = require('fs'), os = require('os'), path = require('path');
const { spawn } = require('child_process');
const { request, freePort } = require('./helpers');
let erp, child, dir, port, docs, writes;
const UNITS = [{ id: 'u-ops', nameAr: 'إدارة العمليات' }, { id: 'u-qa', nameAr: 'قسم إدارة الجودة' }];
const DEFS = { fops: { unitId: 'u-ops', perms: {} }, fqa: { unitId: 'u-ops', perms: { approve: { units: ['u-qa'] } } } };
const fresh = (over) => Object.assign({ formId: 'leave', status: 'pending', stage: 'manager', stages: ['manager', 'dept'], history: [] }, over);
before(async () => {
  erp = http.createServer((q, r) => {
    const ch = []; q.on('data', c => ch.push(c)); q.on('end', () => {
      const out = (s, j) => { r.writeHead(s, { 'Content-Type': 'application/json' }); r.end(JSON.stringify(j)); };
      if (q.headers.authorization !== 'Bearer T') return out(401, { message: 'auth' });
      if (q.url === '/api/hrms/load') return out(200, { collections: { hrrequests: docs, formdefs: DEFS } });
      if (q.url === '/api/org/tree') return out(200, UNITS);
      const m = /hrrequests\/(.+)$/.exec(q.url);
      if (q.method === 'PUT' && m) {
        const d = JSON.parse(Buffer.concat(ch).toString()), old = docs[m[1]]; writes.push(d);
        const i = old ? old.stages.indexOf(old.stage) : -1;
        if (old && old.status === 'pending' && d.status === 'approved' && i < old.stages.length - 1) { d.status = 'pending'; d.stage = old.stages[i + 1]; delete d.decidedAt; }
        docs[m[1]] = d; return setTimeout(() => out(200, { ok: true, doc: d }), 30);
      }
      out(404, {});
    });
  });
  await new Promise(r => erp.listen(0, '127.0.0.1', r));
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'altaka-appr-')); port = await freePort();
  fs.writeFileSync(path.join(dir, 'config.json'), JSON.stringify({ port, erpLocalUrl: 'http://127.0.0.1:' + erp.address().port }));
  child = spawn(process.execPath, [path.join(__dirname, '..', 'erp-gateway', 'server.js')], { env: Object.assign({}, process.env, { ALTAKA_DATA_DIR: dir, PORT: String(port) }), stdio: 'ignore' });
  for (let i = 0; i < 100; i++) { try { if ((await request(port, 'GET', '/api/mobile/ping')).status === 200) break; } catch (_) {} await new Promise(r => setTimeout(r, 100)); }
});
after(() => { child.kill(); erp.close(); fs.rmSync(dir, { recursive: true, force: true }); });
const put = (id, d, tok = 'T') => request(port, 'PUT', '/api/hrms/doc/hrrequests/' + id, { body: d, headers: { Authorization: 'Bearer ' + tok, 'Content-Type': 'application/json' } });
const appr = (id, at, st = 'approved') => Object.assign({}, docs[id], { status: st, decidedAt: at, decidedBy: { name: at } });

test('اعتماد المسؤول المباشر نهائي ولا يعود الطلب إلى القسم', async () => {
  docs = { a: fresh() }; writes = [];
  assert.equal((await put('a', appr('a', 't1'))).status, 200);
  assert.equal(docs.a.status, 'approved'); assert.deepEqual(docs.a.stages, ['manager']);
});
test('القرار الثاني مرفوض: من مسؤول آخر، أو بنقر مزدوج متزامن، أو رفض بعد اعتماد', async () => {
  docs = { a: fresh() }; writes = [];
  const r = await Promise.all([put('a', appr('a', 't1')), put('a', appr('a', 't2'))]);
  assert.deepEqual(r.map(x => x.status).sort(), [200, 409]);
  assert.equal(writes.filter(w => w.status === 'approved').length, 1);
  assert.equal((await put('a', appr('a', 't3', 'rejected'))).status, 409);
  assert.equal(docs.a.status, 'approved');
});
test('حفظ لاحق على طلب معتمد بلا قرار جديد مسموح', async () => {
  docs = { a: fresh({ status: 'approved', stages: ['manager'], decidedAt: 't1' }) }; writes = [];
  assert.equal((await put('a', Object.assign({}, docs.a, { effect: 'x' }))).status, 200);
});
test('مرحلة الجودة ومرحلة المدير المفوّض تبقيان، ومرحلة القسم تُحذف من غيرهما', async () => {
  docs = { q: fresh({ formId: 'fqa' }), f: fresh({ formId: 'fops', stages: ['manager', 'dept', 'final'] }) }; writes = [];
  await put('q', appr('q', 't1')); assert.equal(docs.q.stage, 'dept'); assert.equal(docs.q.status, 'pending');
  await put('f', appr('f', 't1')); assert.equal(docs.f.stage, 'final'); assert.deepEqual(docs.f.stages, ['manager', 'final']);
});
test('جلسة منتهية ترجع 401 كما هي، والتقديم والتعديل العاديان يمرّان', async () => {
  docs = { a: fresh() }; writes = [];
  assert.equal((await put('a', appr('a', 't1'), 'X')).status, 401); assert.equal(docs.a.status, 'pending');
  assert.equal((await put('b', fresh())).status, 200);
});
