/* ALTAKA-ALWATANIYAH — تنقية HTML نص الكتاب الرسمي (المحرر المنسَّق) على الخادم.
   قائمة سماح (لا قائمة منع): تُعاد كتابة كل وسم مسموح من أجزائه، ويُحذف كل وسم آخر مع إبقاء نصه،
   وتُحذف محتويات script/style وما شابهها كلياً. تطابق ما يسمح به المحرر في erp-bridge.js (RICH_TAGS / RICH_CSS). */
'use strict';

const RICH_TAGS = new Set(['p', 'div', 'br', 'b', 'strong', 'i', 'em', 'u', 'span', 'ul', 'ol', 'li', 'font', 's', 'strike', 'sub', 'sup']);
const VOID_TAGS = new Set(['br']);
// وسوم يُحذف محتواها مع الوسم
const DROP_WITH_CONTENT = new Set(['script', 'style', 'iframe', 'object', 'embed', 'noscript', 'template', 'textarea', 'title', 'xmp', 'noembed', 'noframes', 'svg', 'math', 'select']);
const RICH_CSS = new Set(['color', 'background-color', 'font-size', 'font-weight', 'font-style', 'text-decoration', 'text-decoration-line', 'text-align']);

const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' };
const escAttr = s => String(s).replace(/[&<>"]/g, c => ESC[c]);

function decodeEntities(s) {
  return String(s).replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);?/gi, (m, g) => {
    if (g[0] === '#') { const n = g[1] === 'x' || g[1] === 'X' ? parseInt(g.slice(2), 16) : parseInt(g.slice(1), 10); return n > 0 && n < 0x110000 ? String.fromCodePoint(n) : ''; }
    return { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: '\u00a0', colon: ':', lpar: '(', rpar: ')', bsol: '\\', newline: '\n', tab: '\t' }[g.toLowerCase()] || m;
  });
}

function cleanStyle(v) {
  const out = [];
  decodeEntities(v).replace(/\/\*[\s\S]*?\*\//g, '').split(';').forEach(decl => {
    const i = decl.indexOf(':'); if (i < 0) return;
    const k = decl.slice(0, i).trim().toLowerCase(), val = decl.slice(i + 1).trim();
    if (!RICH_CSS.has(k) || !val || val.length > 100) return;
    // قيم بسيطة فقط: ألوان وأحجام وكلمات — بلا url() ولا expression() ولا escapes
    if (!/^[#\w\s.,%()+-]+$/.test(val) || /url|expression|javascript|@import|\\/i.test(val)) return;
    if (/\(/.test(val) && !/^(rgba?|hsla?)\([\d\s.,%]+\)$/i.test(val.replace(/\s*!important$/i, ''))) return;
    out.push(k + ':' + val);
  });
  return out.join(';');
}

function attrsOf(src) {
  const out = {}; const re = /([^\s"'>\/=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g; let m;
  while ((m = re.exec(src))) out[m[1].toLowerCase()] = m[2] != null ? m[2] : m[3] != null ? m[3] : m[4] != null ? m[4] : '';
  return out;
}

function sanitizeRich(html) {
  html = String(html == null ? '' : html);
  let out = '', i = 0, drop = null;
  // أسماء الخصائص وقيمها لا تحوي «<»، والوسم يُفحص في أول 4000 حرف فقط: زمن خطي مهما كان المدخل
  // (بدون ذلك كان «<a x » مكرراً يستغرق أكثر من 100 ثانية ويوقف الخادم)
  const TAG = /^<(\/?)([a-zA-Z][a-zA-Z0-9-]*)((?:\s+[^\s"'<>\/=]+(?:\s*=\s*(?:"[^"<]*"|'[^'<]*'|[^\s"'=<>`]+))?)*)\s*\/?>/;
  const MAX_TAG = 4000;
  while (i < html.length) {
    const lt = html.indexOf('<', i);
    if (lt < 0) { if (!drop) out += html.slice(i).replace(/>/g, '&gt;'); break; }
    if (!drop) out += html.slice(i, lt).replace(/>/g, '&gt;');
    const rest = html.slice(lt, lt + MAX_TAG);
    if (rest.startsWith('<!--')) { const end = html.indexOf('-->', lt + 4); i = end < 0 ? html.length : end + 3; continue; }
    if (/^<[!?]/.test(rest)) { const end = html.indexOf('>', lt); i = end < 0 ? html.length : end + 1; continue; }
    const m = TAG.exec(rest);
    if (!m) { if (!drop) out += '&lt;'; i = lt + 1; continue; }
    i = lt + m[0].length;
    const close = !!m[1], name = m[2].toLowerCase();
    if (drop) { if (close && name === drop) drop = null; continue; }
    if (DROP_WITH_CONTENT.has(name)) { if (!close && !/\/>$/.test(m[0])) drop = name; continue; }
    if (!RICH_TAGS.has(name)) continue;
    if (close) { if (!VOID_TAGS.has(name)) out += '</' + (name === 'font' ? 'span' : name) + '>'; continue; }
    const a = attrsOf(m[3] || '');
    let style = a.style ? cleanStyle(a.style) : '';
    let tag = name;
    if (name === 'font') {
      tag = 'span';
      const col = decodeEntities(a.color || '').trim();
      if (col && /^#?[\w(),.\s%]+$/.test(col) && !/url|expression/i.test(col)) style = (style ? style + ';' : '') + 'color:' + col;
    }
    out += '<' + tag + (style ? ' style="' + escAttr(style) + '"' : '') + '>';
  }
  return out;
}

module.exports = { sanitizeRich };
