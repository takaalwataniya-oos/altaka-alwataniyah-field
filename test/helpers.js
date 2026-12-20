'use strict';
// تشغيل خادم في عملية مستقلة على مجلد بيانات مؤقت ومنفذ عشوائي، للاختبارات
const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const net = require('net');
const http = require('http');

function freePort() {
  return new Promise((resolve, reject) => {
    const s = net.createServer(); s.unref(); s.on('error', reject);
    s.listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => resolve(port)); });
  });
}

function request(port, method, p, { body, headers } = {}) {
  return new Promise((resolve, reject) => {
    const data = body == null ? null : Buffer.isBuffer(body) ? body : Buffer.from(typeof body === 'string' ? body : JSON.stringify(body));
    const h = Object.assign({}, headers || {});
    if (data) h['Content-Length'] = data.length;
    const r = http.request({ host: '127.0.0.1', port, method, path: p, headers: h }, res => {
      const ch = []; res.on('data', c => ch.push(c));
      res.on('end', () => { const buf = Buffer.concat(ch); let json = null; try { json = JSON.parse(buf.toString('utf8')); } catch (_) {} resolve({ status: res.statusCode, headers: res.headers, body: buf, json }); });
    });
    r.on('error', reject);
    r.setTimeout(15000, () => r.destroy(new Error('timeout')));
    if (data) r.write(data);
    r.end();
  });
}

// files: { 'db.json': '...', 'media/x/y.pdf': Buffer } تُكتب في مجلد البيانات قبل تشغيل الخادم (لبيانات تأتي من ERP في الواقع)
async function startServer(script, envKey, readyPath, files) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'altaka-test-'));
  for (const [rel, data] of Object.entries(files || {})) {
    const fp = path.join(dir, rel);
    fs.mkdirSync(path.dirname(fp), { recursive: true });
    fs.writeFileSync(fp, data);
  }
  const port = await freePort();
  const child = spawn(process.execPath, [script], { env: Object.assign({}, process.env, { [envKey]: dir, PORT: String(port) }), stdio: ['ignore', 'pipe', 'pipe'] });
  let log = ''; child.stdout.on('data', d => { log += d; }); child.stderr.on('data', d => { log += d; });
  const deadline = Date.now() + 15000;
  for (;;) {
    if (child.exitCode != null) throw new Error('server exited early:\n' + log);
    try { const r = await request(port, 'GET', readyPath); if (r.status === 200) break; } catch (_) {}
    if (Date.now() > deadline) { child.kill(); throw new Error('server did not start:\n' + log); }
    await new Promise(r => setTimeout(r, 100));
  }
  return {
    port, dir, child,
    log: () => log,
    alive: () => child.exitCode == null && child.signalCode == null,
    req: (m, p, o) => request(port, m, p, o),
    async stop() { if (child.exitCode == null) { child.kill('SIGTERM'); await new Promise(r => child.once('exit', r)); } fs.rmSync(dir, { recursive: true, force: true }); }
  };
}

module.exports = { startServer, request, freePort };
