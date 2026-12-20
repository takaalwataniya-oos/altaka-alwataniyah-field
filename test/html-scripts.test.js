'use strict';
// كل سكربت داخل صفحات HTML يجب أن يُترجم بلا أخطاء صياغة (لم يكن يغطيه node --check)
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.join(__dirname, '..');
const PAGES = ['index.html', 'tools/office.html', 'tools/survey.html', 'tools/execution.html', 'tools/verify.html', 'erp-gateway/public/admin.html', 'accounting/public/index.html'];

for (const rel of PAGES) {
  test('inline scripts compile: ' + rel, () => {
    const html = fs.readFileSync(path.join(ROOT, rel), 'utf8');
    const re = /<script(\s[^>]*)?>([\s\S]*?)<\/script>/gi; let m, n = 0;
    while ((m = re.exec(html))) {
      const attrs = m[1] || '';
      if (/\bsrc\s*=/.test(attrs) || /type\s*=\s*["']?(application\/(ld\+)?json|text\/template)/i.test(attrs)) continue;
      if (/type\s*=\s*["']?module/i.test(attrs)) continue; // وحدات ES: لا تُترجم كسكربت عادي
      assert.doesNotThrow(() => new vm.Script(m[2], { filename: rel + '#script' + n }), rel + ' script #' + n);
      n++;
    }
  });
}
