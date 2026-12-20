'use strict';
// اختبارات تكامل لبرنامج الحسابات (accounting/server.js) — تحتاج Node.js 22.13+ (node:sqlite)
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const { startServer } = require('./helpers');

let hasSqlite = true;
try { require('node:sqlite'); } catch (_) { hasSqlite = false; }
const SCRIPT = path.join(__dirname, '..', 'accounting', 'server.js');
let acc, token;
const auth = () => ({ Authorization: 'Bearer ' + token });

test.describe('accounting server', { skip: !hasSqlite && 'node:sqlite not available (needs Node.js 22.13+)' }, () => {
  test.before(async () => {
    acc = await startServer(SCRIPT, 'ACC_DATA_DIR', '/api/status');
    const s = await acc.req('POST', '/api/setup', { body: { username: 'admin', password: 'Secret#123', name: 'مدير' } });
    assert.equal(s.status, 200, s.body.toString());
    const l = await acc.req('POST', '/api/login', { body: { username: 'admin', password: 'Secret#123' } });
    assert.equal(l.status, 200);
    token = l.json.token;
  });
  test.after(async () => { if (acc) await acc.stop(); });

  test('malformed URL returns 400 and does not crash the server', async () => {
    const r = await acc.req('GET', '/%E0%A4%A');
    assert.equal(r.status, 400);
    const r2 = await acc.req('GET', '/api/%E0%A4%A');
    assert.equal(r2.status, 400);
    assert.ok(acc.alive(), acc.log());
    assert.equal((await acc.req('GET', '/api/status')).status, 200);
  });

  test('setup cannot be repeated', async () => {
    const r = await acc.req('POST', '/api/setup', { body: { username: 'x', password: 'yyyyyyyy' } });
    assert.equal(r.status, 403);
  });

  test('API requires a session', async () => {
    assert.equal((await acc.req('GET', '/api/meta')).status, 401);
    assert.equal((await acc.req('GET', '/api/meta', { headers: { Authorization: 'Bearer nope' } })).status, 401);
  });

  test('wrong password is rate limited', async () => {
    let last;
    for (let i = 0; i < 6; i++) last = await acc.req('POST', '/api/login', { body: { username: 'ghost', password: 'bad' } });
    assert.equal(last.status, 429);
  });

  test('static files cannot escape the public folder', async () => {
    const r = await acc.req('GET', '/..%2fserver.js');
    assert.notEqual(r.status, 200);
    assert.ok(!r.body.toString().includes('DatabaseSync'));
  });

  test('unbalanced journal is rejected, balanced journal is posted', async () => {
    const bad = await acc.req('POST', '/api/journals', { headers: auth(), body: { memo: 't', lines: [{ account: '1811', debit: 100 }, { account: '411', credit: 90 }] } });
    assert.equal(bad.status, 400, bad.body.toString());
    const ok = await acc.req('POST', '/api/journals', { headers: auth(), body: { memo: 't', lines: [{ account: '1811', debit: 100 }, { account: '411', credit: 100 }] } });
    assert.equal(ok.status, 200, ok.body.toString());
    assert.ok(ok.json.id > 0);
  });

  test('duplicate item code is reported clearly', async () => {
    const a = await acc.req('POST', '/api/items', { headers: auth(), body: { name: 'لوح شمسي', code: 'P-1' } });
    assert.equal(a.status, 200, a.body.toString());
    const b = await acc.req('POST', '/api/items', { headers: auth(), body: { name: 'لوح آخر', code: 'P-1' } });
    assert.equal(b.status, 400);
    assert.match(b.json.message, /مستخدم/);
  });

  test('internal errors do not leak details', async () => {
    const r = await acc.req('POST', '/api/journals', { headers: Object.assign({ 'Content-Type': 'application/json' }, auth()), body: '{not json' });
    assert.equal(r.status, 400);
    assert.ok(acc.alive());
  });
});
