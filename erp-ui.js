/* ============================================================================
   الطاقة الوطنية ERP — الواجهة الجديدة (AppLayout · Sidebar · TopNavbar · لوحة القيادة · الوضع الليلي)
   ----------------------------------------------------------------------------
   تحقنه البوابة في صفحة /erp/ بعد erp-bridge.js. التنسيق في erp-ui.css، والتوثيق في docs/ui/.

   قواعد هذا الملف:
   · لا يمنح صلاحية ولا يخفي منعاً: كل عنصر يُبنى من صلاحيات المستخدم في ERP والبوابة (NE.me وNE.api)،
     والخادم هو من يقرّر عند كل طلب.
   · الأرقام كلها من واجهات ERP الموجودة. ما لا مصدر له لا يُعرض.
   · لا يعدّل قوالب الطباعة ولا محتوى الكتب والاستمارات ولا سير الاعتماد.
   · الواجهة السابقة باقية: قائمة الحساب ← «الواجهة السابقة»، أو "newUi": false في إعدادات البوابة.
   ========================================================================== */
(function () {
  'use strict';
  var NE = window.__NE = window.__NE || {}, H = document.documentElement;
  if (NE.nx || !NE.api) return;

  /* ---------- 0) الواجهة السابقة عند الطلب ---------- */
  var CLASSIC = 'ne.ui.classic';
  if (get(CLASSIC)) {
    document.addEventListener('DOMContentLoaded', classicPill); if (document.readyState !== 'loading') classicPill();
    return;
  }
  function classicPill() {
    if (document.getElementById('nx-pill')) return;
    var b = document.createElement('button'); b.id = 'nx-pill'; b.type = 'button'; b.textContent = 'العودة إلى الواجهة الجديدة';
    b.style.cssText = 'position:fixed;z-index:39;bottom:72px;left:18px;height:36px;padding:0 14px;border-radius:10px;border:1px solid #CBD5E1;background:#fff;color:#103D34;font:600 13px inherit;cursor:pointer';
    b.className = 'no-print'; b.onclick = function () { set(CLASSIC, null); location.reload(); }; document.body.appendChild(b);
  }
  function get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function set(k, v) { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) {} }

  /* ---------- 1) أدوات عامة ---------- */
  var ICONS = {
    'house': '<path d="M15 21v-8a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v8"/><path d="M3 10a2 2 0 0 1 .709-1.528l7-6a2 2 0 0 1 2.582 0l7 6A2 2 0 0 1 21 10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
    'users-round': '<path d="M18 21a8 8 0 0 0-16 0"/><circle cx="10" cy="8" r="5"/><path d="M22 20c0-3.37-2-6.5-4-8a5 5 0 0 0-.45-8.3"/>',
    'graduation-cap': '<path d="M21.42 10.922a1 1 0 0 0-.019-1.838L12.83 5.18a2 2 0 0 0-1.66 0L2.6 9.08a1 1 0 0 0 0 1.832l8.57 3.908a2 2 0 0 0 1.66 0z"/><path d="M22 10v6"/><path d="M6 12.5V16a6 3 0 0 0 12 0v-3.5"/>',
    'wallet': '<path d="M19 7V4a1 1 0 0 0-1-1H5a2 2 0 0 0 0 4h15a1 1 0 0 1 1 1v4h-3a2 2 0 0 0 0 4h3a1 1 0 0 0 1-1v-2a1 1 0 0 0-1-1"/><path d="M3 5v14a2 2 0 0 0 2 2h15a1 1 0 0 0 1-1v-4"/>',
    'workflow': '<rect width="8" height="8" x="3" y="3" rx="2"/><path d="M7 11v4a2 2 0 0 0 2 2h4"/><rect width="8" height="8" x="13" y="13" rx="2"/>',
    'drafting-compass': '<path d="m12.99 6.74 1.93 3.44"/><path d="M19.136 12a10 10 0 0 1-14.271 0"/><path d="m21 21-2.16-3.84"/><path d="m3 21 8.02-14.26"/><circle cx="12" cy="5" r="2"/>',
    'chart-no-axes-combined': '<path d="M12 16v5"/><path d="M16 14.639V21"/><path d="M20 10.656V21"/><path d="m22 3-8.646 8.646a.5.5 0 0 1-.708 0L9.354 8.354a.5.5 0 0 0-.707 0L2 15"/><path d="M4 18.463V21"/><path d="M8 14.656V21"/>',
    'shopping-cart': '<path d="m2.05 2.05 1.099-.028a1 1 0 0 1 1.008.815l2.69 14.347A1 1 0 0 0 7.83 18H18"/><path d="M4.563 5h16.435a1 1 0 0 1 .981 1.204l-1.026 6.226A2 2 0 0 1 18.962 14H6.25"/><circle cx="18" cy="20" r="2"/><circle cx="8" cy="20" r="2"/>',
    'scale': '<path d="M12 3v18"/><path d="m19 8 3 8a5 5 0 0 1-6 0zV7"/><path d="M3 7h1a17 17 0 0 0 8-2 17 17 0 0 0 8 2h1"/><path d="m5 8 3 8a5 5 0 0 1-6 0zV7"/><path d="M7 21h10"/>',
    'mail': '<path d="m22 7-8.991 5.727a2 2 0 0 1-2.009 0L2 7"/><rect x="2" y="4" width="20" height="16" rx="2"/>',
    'inbox': '<polyline points="22 12 16 12 14 15 10 15 8 12 2 12"/><path d="M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11"/>',
    'send': '<path d="M10.03 15.76a3 3 0 0 0-1.8-1.8l-5.71-2.08a1 1 0 0 1 .1-1.8l17-7a1 1 0 0 1 1.3 1.3l-7 17a1 1 0 0 1-1.86-.04z"/><path d="M20.7 3.3 9.34 14.66"/>',
    'file-plus': '<path d="M6 22a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h8a2.4 2.4 0 0 1 1.704.706l3.588 3.588A2.4 2.4 0 0 1 20 8v12a2 2 0 0 1-2 2z"/><path d="M14 2v5a1 1 0 0 0 1 1h5"/><path d="M9 15h6"/><path d="M12 18v-6"/>',
    'file-pen-line': '<path d="M14.364 13.634a2 2 0 0 0-.506.854l-.837 2.87a.5.5 0 0 0 .62.62l2.87-.837a2 2 0 0 0 .854-.506l4.013-4.009a1 1 0 0 0-3.004-3.004z"/><path d="M14.487 7.858A1 1 0 0 1 14 7V2"/><path d="M20 19.645V20a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h8a2.4 2.4 0 0 1 1.704.706l2.516 2.516"/><path d="M8 18h1"/>',
    'file-text': '<path d="M6 22a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h8a2.4 2.4 0 0 1 1.704.706l3.588 3.588A2.4 2.4 0 0 1 20 8v12a2 2 0 0 1-2 2z"/><path d="M14 2v5a1 1 0 0 0 1 1h5"/><path d="M10 9H8"/><path d="M16 13H8"/><path d="M16 17H8"/>',
    'files': '<path d="M15 2h-4a2 2 0 0 0-2 2v11a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2V8"/><path d="M16.706 2.706A2.4 2.4 0 0 0 15 2v5a1 1 0 0 0 1 1h5a2.4 2.4 0 0 0-.706-1.706z"/><path d="M5 7a2 2 0 0 0-2 2v11a2 2 0 0 0 2 2h8a2 2 0 0 0 1.732-1"/>',
    'clipboard-list': '<rect width="8" height="4" x="8" y="2" rx="1" ry="1"/><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/><path d="M12 11h4"/><path d="M12 16h4"/><path d="M8 11h.01"/><path d="M8 16h.01"/>',
    'clipboard-check': '<rect width="8" height="4" x="8" y="2" rx="1" ry="1"/><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/><path d="m9 14 2 2 4-4"/>',
    'archive': '<rect width="20" height="5" x="2" y="3" rx="1"/><path d="M4 8v11a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8"/><path d="M10 12h4"/>',
    'folder-search': '<path d="M10.7 20H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h3.9a2 2 0 0 1 1.69.9l.81 1.2a2 2 0 0 0 1.67.9H20a2 2 0 0 1 2 2v4.1"/><path d="m21 21-1.9-1.9"/><circle cx="17" cy="17" r="3"/>',
    'search': '<path d="m21 21-4.34-4.34"/><circle cx="11" cy="11" r="8"/>',
    'plus': '<path d="M5 12h14"/><path d="M12 5v14"/>',
    'bell': '<path d="M10.268 21a2 2 0 0 0 3.464 0"/><path d="M3.262 15.326A1 1 0 0 0 4 17h16a1 1 0 0 0 .74-1.673C19.41 13.956 18 12.499 18 8A6 6 0 0 0 6 8c0 4.499-1.411 5.956-2.738 7.326"/>',
    'sun': '<circle cx="12" cy="12" r="4"/><path d="M12 2v2"/><path d="M12 20v2"/><path d="m4.93 4.93 1.41 1.41"/><path d="m17.66 17.66 1.41 1.41"/><path d="M2 12h2"/><path d="M20 12h2"/><path d="m6.34 17.66-1.41 1.41"/><path d="m19.07 4.93-1.41 1.41"/>',
    'moon': '<path d="M20.985 12.486a9 9 0 1 1-9.473-9.472c.405-.022.617.46.402.803a6 6 0 0 0 8.268 8.268c.344-.215.825-.004.803.401"/>',
    'star': '<path d="M11.525 2.295a.53.53 0 0 1 .95 0l2.31 4.679a2.12 2.12 0 0 0 1.595 1.16l5.166.756a.53.53 0 0 1 .294.904l-3.736 3.638a2.12 2.12 0 0 0-.611 1.878l.882 5.14a.53.53 0 0 1-.771.56l-4.618-2.428a2.12 2.12 0 0 0-1.973 0L6.396 21.01a.53.53 0 0 1-.77-.56l.881-5.139a2.12 2.12 0 0 0-.611-1.879L2.16 9.795a.53.53 0 0 1 .294-.906l5.165-.755a2.12 2.12 0 0 0 1.597-1.16z"/>',
    'star-off': '<path d="m10.344 4.688 1.181-2.393a.53.53 0 0 1 .95 0l2.31 4.679a2.12 2.12 0 0 0 1.595 1.16l5.166.756a.53.53 0 0 1 .294.904l-3.237 3.152"/><path d="m17.945 17.945.43 2.505a.53.53 0 0 1-.771.56l-4.618-2.428a2.12 2.12 0 0 0-1.973 0L6.396 21.01a.53.53 0 0 1-.77-.56l.881-5.139a2.12 2.12 0 0 0-.611-1.879L2.16 9.795a.53.53 0 0 1 .294-.906l5.165-.755a8 8 0 0 0 .4-.099"/><path d="m2 2 20 20"/>',
    'chevron-down': '<path d="m6 9 6 6 6-6"/>',
    'chevron-left': '<path d="m15 18-6-6 6-6"/>',
    'chevrons-right': '<path d="m6 17 5-5-5-5"/><path d="m13 17 5-5-5-5"/>',
    'menu': '<path d="M4 5h16"/><path d="M4 12h16"/><path d="M4 19h16"/>',
    'lock': '<rect width="18" height="11" x="3" y="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>',
    'lock-open': '<rect width="18" height="11" x="3" y="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 9.9-1"/>',
    'log-out': '<path d="m16 17 5-5-5-5"/><path d="M21 12H9"/><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/>',
    'user-round': '<circle cx="12" cy="8" r="5"/><path d="M20 21a8 8 0 0 0-16 0"/>',
    'user-plus': '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><line x1="19" x2="19" y1="8" y2="14"/><line x1="22" x2="16" y1="11" y2="11"/>',
    'settings': '<path d="M9.671 4.136a2.34 2.34 0 0 1 4.659 0 2.34 2.34 0 0 0 3.319 1.915 2.34 2.34 0 0 1 2.33 4.033 2.34 2.34 0 0 0 0 3.831 2.34 2.34 0 0 1-2.33 4.033 2.34 2.34 0 0 0-3.319 1.915 2.34 2.34 0 0 1-4.659 0 2.34 2.34 0 0 0-3.32-1.915 2.34 2.34 0 0 1-2.33-4.033 2.34 2.34 0 0 0 0-3.831A2.34 2.34 0 0 1 6.35 6.051a2.34 2.34 0 0 0 3.319-1.915"/><circle cx="12" cy="12" r="3"/>',
    'sliders-horizontal': '<path d="M10 5H3"/><path d="M12 19H3"/><path d="M14 3v4"/><path d="M16 17v4"/><path d="M21 12h-9"/><path d="M21 19h-5"/><path d="M21 5h-7"/><path d="M8 10v4"/><path d="M8 12H3"/>',
    'languages': '<path d="m5 8 6 6"/><path d="m4 14 6-6 2-3"/><path d="M2 5h12"/><path d="M7 2h1"/><path d="m22 22-5-10-5 10"/><path d="M14 18h6"/>',
    'printer': '<path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><path d="M6 9V3a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v6"/><rect x="6" y="14" width="12" height="8" rx="1"/>',
    'arrow-right': '<path d="M5 12h14"/><path d="m12 5 7 7-7 7"/>',
    'arrow-up-down': '<path d="m21 16-4 4-4-4"/><path d="M17 20V4"/><path d="m3 8 4-4 4 4"/><path d="M7 4v16"/>',
    'arrow-up': '<path d="m5 12 7-7 7 7"/><path d="M12 19V5"/>',
    'layout-dashboard': '<rect width="7" height="9" x="3" y="3" rx="1"/><rect width="7" height="5" x="14" y="3" rx="1"/><rect width="7" height="9" x="14" y="12" rx="1"/><rect width="7" height="5" x="3" y="16" rx="1"/>',
    'list-checks': '<path d="M13 5h8"/><path d="M13 12h8"/><path d="M13 19h8"/><path d="m3 17 2 2 4-4"/><path d="m3 7 2 2 4-4"/>',
    'circle-check': '<circle cx="12" cy="12" r="10"/><path d="m16 9-5.5 5.5L8 12"/>',
    'circle-alert': '<circle cx="12" cy="12" r="10"/><line x1="12" x2="12" y1="8" y2="12"/><line x1="12" x2="12.01" y1="16" y2="16"/>',
    'circle-x': '<circle cx="12" cy="12" r="10"/><path d="m15 9-6 6"/><path d="m9 9 6 6"/>',
    'clock': '<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>',
    'triangle-alert': '<path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3"/><path d="M12 9v4"/><path d="M12 17h.01"/>',
    'calendar-clock': '<path d="M16 2v3"/><path d="M17 15.5v1.7l1 .625"/><path d="M21 8.936V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h3.935"/><path d="M3 9h9.873"/><path d="M8 2v3"/><circle cx="17" cy="17" r="5"/>',
    'check': '<path d="M20 6 9 17l-5-5"/>',
    'x': '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>',
    'building-2': '<path d="M10 12h4"/><path d="M10 8h4"/><path d="M14 21v-3a2 2 0 0 0-4 0v3"/><path d="M6 10H4a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-2"/><path d="M6 21V5a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v16"/>',
    'network': '<rect x="16" y="16" width="6" height="6" rx="1"/><rect x="2" y="16" width="6" height="6" rx="1"/><rect x="9" y="2" width="6" height="6" rx="1"/><path d="M5 16v-3a1 1 0 0 1 1-1h12a1 1 0 0 1 1 1v3"/><path d="M12 12V8"/>',
    'library': '<path d="m16 6 4 14"/><path d="M12 6v14"/><path d="M8 8v12"/><path d="M4 4v16"/>',
    'map-pinned': '<path d="M18 8c0 3.613-3.869 7.429-5.393 8.795a1 1 0 0 1-1.214 0C9.87 15.429 6 11.613 6 8a6 6 0 0 1 12 0"/><path d="M4.474 15h-.197a1 1 0 0 0-.969.753l-1.097 4.35a1.5 1.5 0 0 0 1.444 1.898L20.344 22a1.5 1.5 0 0 0 1.446-1.897l-1.098-4.35a1 1 0 0 0-.969-.753h-.197"/><circle cx="12" cy="8" r="2"/>',
    'briefcase': '<path d="M16 20V4a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16"/><rect width="20" height="14" x="2" y="6" rx="2"/>',
    'clock-4': '<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>',
    'fingerprint': '<path d="M12 10a2 2 0 0 0-2 2c0 1.02-.1 2.51-.26 4"/><path d="M14 13.12c0 2.38 0 6.38-1 8.88"/><path d="M17.29 21.02c.12-.6.43-2.3.5-3.02"/><path d="M2 12a10 10 0 0 1 18-6"/><path d="M2 16h.01"/><path d="M21.8 16c.2-2 .131-5.354 0-6"/><path d="M5 19.5C5.5 18 6 15 6 12a6 6 0 0 1 .34-2"/><path d="M8.65 22c.21-.66.45-1.32.57-2"/><path d="M9 6.8a6 6 0 0 1 9 5.2v2"/>',
    'banknote': '<rect width="20" height="12" x="2" y="6" rx="2"/><circle cx="12" cy="12" r="2"/><path d="M6 12h.01M18 12h.01"/>',
    'book-open': '<path d="M12 5v16"/><path d="M20.001 19A2 2 0 0 0 22 17V5a2 2 0 0 0-1.999-2L16 3.002A5 5 0 0 0 12 5a5 5 0 0 0-4-2H4a2 2 0 0 0-2 2v12a2 2 0 0 0 1.999 2H8a5 5 0 0 1 4 2 5 5 0 0 1 4-2z"/>',
    'package': '<path d="M11 21.73a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73z"/><path d="M12 22V12"/><polyline points="3.29 7 12 12 20.71 7"/><path d="m7.5 4.27 9 5.15"/>',
    'handshake': '<path d="m11 17 2 2a1 1 0 1 0 3-3"/><path d="m14 14 2.5 2.5a1 1 0 1 0 3-3l-3.88-3.88a3 3 0 0 0-4.24 0l-.88.88a1 1 0 1 1-3-3l2.81-2.81a5.79 5.79 0 0 1 7.06-.87l.47.28a2 2 0 0 0 1.42.25L21 4"/><path d="m21 3 1 11h-2"/><path d="M3 3 2 14l6.5 6.5a1 1 0 1 0 3-3"/><path d="M3 4h8"/>',
    'chart-column': '<path d="M3 3v16a2 2 0 0 0 2 2h16"/><path d="M18 17V9"/><path d="M13 17V5"/><path d="M8 17v-3"/>',
    'shield': '<path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z"/>',
    'key-round': '<path d="M2.586 17.414A2 2 0 0 0 2 18.828V21a1 1 0 0 0 1 1h3a1 1 0 0 0 1-1v-1a1 1 0 0 1 1-1h1a1 1 0 0 0 1-1v-1a1 1 0 0 1 1-1h.172a2 2 0 0 0 1.414-.586l.814-.814a6.5 6.5 0 1 0-4-4z"/><circle cx="16.5" cy="7.5" r=".5" fill="currentColor"/>',
    'user-cog': '<path d="M10 15H6a4 4 0 0 0-4 4v2"/><path d="m14.305 16.53.923-.382"/><path d="m15.228 13.852-.923-.383"/><path d="m16.852 12.228-.383-.923"/><path d="m16.852 17.772-.383.924"/><path d="m19.148 12.228.383-.923"/><path d="m19.53 18.696-.382-.924"/><path d="m20.772 13.852.924-.383"/><path d="m20.772 16.148.924.383"/><circle cx="18" cy="15" r="3"/><circle cx="9" cy="7" r="4"/>',
    'scroll-text': '<path d="M15 12h-5"/><path d="M15 8h-5"/><path d="M19 17V5a2 2 0 0 0-2-2H4"/><path d="M8 21h12a2 2 0 0 0 2-2v-1a1 1 0 0 0-1-1H11a1 1 0 0 0-1 1v1a2 2 0 1 1-4 0V5a2 2 0 1 0-4 0v2a1 1 0 0 0 1 1h3"/>',
    'shield-check': '<path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z"/><path d="m9 12 2 2 4-4"/>',
    'import': '<path d="M12 3v12"/><path d="m8 11 4 4 4-4"/><path d="M8 5H4a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-4"/>',
    'panels-top-left': '<rect width="18" height="18" x="3" y="3" rx="2"/><path d="M3 9h18"/><path d="M9 21V9"/>',
    'database-backup': '<ellipse cx="12" cy="5" rx="9" ry="3"/><path d="M3 12a9 3 0 0 0 5 2.69"/><path d="M21 9.3V5"/><path d="M3 5v14a9 3 0 0 0 6.47 2.88"/><path d="M12 12v4h4"/><path d="M13 20a5 5 0 0 0 9-3 4.5 4.5 0 0 0-4.5-4.5c-1.33 0-2.54.54-3.41 1.41L12 16"/>',
    'activity': '<path d="M22 12h-2.48a2 2 0 0 0-1.93 1.46l-2.35 8.36a.25.25 0 0 1-.48 0L9.24 2.18a.25.25 0 0 0-.48 0l-2.35 8.36A2 2 0 0 1 4.49 12H2"/>',
    'scan-line': '<path d="M3 7V5a2 2 0 0 1 2-2h2"/><path d="M17 3h2a2 2 0 0 1 2 2v2"/><path d="M21 17v2a2 2 0 0 1-2 2h-2"/><path d="M7 21H5a2 2 0 0 1-2-2v-2"/><path d="M7 12h10"/>',
    'hard-hat': '<path d="M10 10V5a1 1 0 0 1 1-1h2a1 1 0 0 1 1 1v5"/><path d="M14 6a6 6 0 0 1 6 6v3"/><path d="M4 15v-3a6 6 0 0 1 6-6"/><rect x="2" y="15" width="20" height="4" rx="1"/>',
    'camera': '<path d="M13.997 4a2 2 0 0 1 1.76 1.05l.486.9A2 2 0 0 0 18.003 7H20a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2h1.997a2 2 0 0 0 1.759-1.048l.489-.904A2 2 0 0 1 10.004 4z"/><circle cx="12" cy="13" r="3"/>',
    'qr-code': '<rect width="5" height="5" x="3" y="3" rx="1"/><rect width="5" height="5" x="16" y="3" rx="1"/><rect width="5" height="5" x="3" y="16" rx="1"/><path d="M21 16h-3a2 2 0 0 0-2 2v3"/><path d="M21 21v.01"/><path d="M12 7v3a2 2 0 0 1-2 2H7"/><path d="M3 12h.01"/><path d="M12 3h.01"/><path d="M12 16v.01"/><path d="M16 12h1"/><path d="M21 12v.01"/><path d="M12 21v-1"/>',
    'upload': '<path d="M12 3v12"/><path d="m17 8-5-5-5 5"/><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/>',
    'history': '<path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/><path d="M12 7v5l4 2"/>',
    'folder-kanban': '<path d="M4 20h16a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.93a2 2 0 0 1-1.66-.9l-.82-1.2A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13c0 1.1.9 2 2 2"/><path d="M8 10v4"/><path d="M12 10v2"/><path d="M16 10v6"/>',
    'megaphone': '<path d="M11 6a13 13 0 0 0 8.4-2.8A1 1 0 0 1 21 4v12a1 1 0 0 1-1.6.8A13 13 0 0 0 11 14H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2z"/><path d="M6 14a12 12 0 0 0 2.4 7.2 2 2 0 0 0 3.2-2.4A8 8 0 0 1 10 14"/><path d="M8 6v8"/>',
    'grid-2x2': '<path d="M12 3v18"/><path d="M3 12h18"/><rect x="3" y="3" width="18" height="18" rx="2"/>',
    'barcode': '<path d="M3 5v14"/><path d="M8 5v14"/><path d="M12 5v14"/><path d="M17 5v14"/><path d="M21 5v14"/>',
    'table': '<path d="M12 3v18"/><rect width="18" height="18" x="3" y="3" rx="2"/><path d="M3 9h18"/><path d="M3 15h18"/>',
    'notebook-pen': '<path d="M13.4 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-7.4"/><path d="M2 6h4"/><path d="M2 10h4"/><path d="M2 14h4"/><path d="M2 18h4"/><path d="M21.378 5.626a1 1 0 1 0-3.004-3.004l-5.01 5.012a2 2 0 0 0-.506.854l-.837 2.87a.5.5 0 0 0 .62.62l2.87-.837a2 2 0 0 0 .854-.506z"/>',
    'monitor': '<rect width="20" height="14" x="2" y="3" rx="2"/><line x1="8" x2="16" y1="21" y2="21"/><line x1="12" x2="12" y1="17" y2="21"/>',
    'calculator': '<rect width="16" height="20" x="4" y="2" rx="2"/><line x1="8" x2="16" y1="6" y2="6"/><line x1="16" x2="16" y1="14" y2="18"/><path d="M16 10h.01"/><path d="M12 10h.01"/><path d="M8 10h.01"/><path d="M12 14h.01"/><path d="M8 14h.01"/><path d="M12 18h.01"/><path d="M8 18h.01"/>',
    'refresh-cw': '<path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8"/><path d="M21 3v5h-5"/><path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16"/><path d="M8 16H3v5"/>',
    'wifi-off': '<path d="M12 20h.01"/><path d="M8.5 16.429a5 5 0 0 1 7 0"/><path d="M5 12.859a10 10 0 0 1 5.17-2.69"/><path d="M19 12.859a10 10 0 0 0-2.007-1.523"/><path d="M2 8.82a15 15 0 0 1 4.177-2.643"/><path d="M22 8.82a15 15 0 0 0-11.288-3.764"/><path d="m2 2 20 20"/>',
    'columns-3': '<rect width="18" height="18" x="3" y="3" rx="2"/><path d="M9 3v18"/><path d="M15 3v18"/>',
    'external-link': '<path d="M15 3h6v6"/><path d="M10 14 21 3"/><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/>',
    'command': '<path d="M15 6v12a3 3 0 1 0 3-3H6a3 3 0 1 0 3 3V6a3 3 0 1 0-3 3h12a3 3 0 1 0-3-3"/>',
    'keyboard': '<path d="M10 8h.01"/><path d="M12 12h.01"/><path d="M14 8h.01"/><path d="M16 12h.01"/><path d="M18 8h.01"/><path d="M6 8h.01"/><path d="M7 16h10"/><path d="M8 12h.01"/><rect width="20" height="16" x="2" y="4" rx="2"/>',
    'undo-2': '<path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 5.5 5.5 5.5 5.5 0 0 1-5.5 5.5H11"/>',
    'eye': '<path d="M2.062 12.348a1 1 0 0 1 0-.696 10.75 10.75 0 0 1 19.876 0 1 1 0 0 1 0 .696 10.75 10.75 0 0 1-19.876 0"/><circle cx="12" cy="12" r="3"/>'
  };
  function ic(n, c) { return '<svg class="nx-i ' + (c || '') + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (ICONS[n] || ICONS['file-text']) + '</svg>'; }
  function esc(v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function el(html) { var t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstChild; }
  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return [].slice.call((r || document).querySelectorAll(s)); }
  function en() { return H.lang === 'en' || H.dir === 'ltr'; }
  function T(ar, e) { return en() && e ? e : ar; }
  function plain(s) { return String(s || '').toLowerCase().replace(/[\u064B-\u0652\u0640]/g, '').replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي'); }
  var LOC = 'ar-IQ-u-nu-latn';
  function dateLong(d) { return new Intl.DateTimeFormat(en() ? 'en-GB' : LOC, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(d); }
  function dateShort(v) { if (!v) return '—'; var m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(v); var d = m ? new Date(+m[1], m[2] - 1, +m[3]) : new Date(v); return isNaN(d) ? '—' : ('0' + d.getDate()).slice(-2) + '/' + ('0' + (d.getMonth() + 1)).slice(-2) + '/' + d.getFullYear(); }
  function timeOf(v) { return new Intl.DateTimeFormat(en() ? 'en-GB' : LOC, { hour: 'numeric', minute: '2-digit' }).format(new Date(v)); }
  function today() { var d = new Date(); return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
  function ago(v) { var s = (Date.now() - new Date(v)) / 1000; if (s < 60) return 'الآن'; if (new Date(v).toDateString() === new Date().toDateString()) return 'اليوم، ' + timeOf(v); return dateShort(v) + '، ' + timeOf(v); }
  // العدد مع المعدود: 1 طلب، طلبان، 3 طلبات، 11 طلباً
  function cnt(n, one, two, few, many) { return n === 1 ? one : n === 2 ? two : (n % 100 >= 3 && n % 100 <= 10) ? n + ' ' + few : n + ' ' + many; }

  /* ---------- 2) تفضيلات المستخدم: على الجهاز، وتُزامَن مع حساب ERP (/api/auth/ui-prefs) ---------- */
  var P = {}; try { P = JSON.parse(get('ne.nx') || '{}') || {}; } catch (e) { P = {}; }
  P.fav = P.fav || []; P.open = P.open || {}; P.tbl = P.tbl || {};
  var saveT = null, prefsFor = null;
  function save() { set('ne.nx', JSON.stringify(P)); clearTimeout(saveT); saveT = setTimeout(push, 1200); }
  function push() {
    if (!prefsFor) return;
    api('/api/auth/ui-prefs').then(function (o) { o = o || {}; o.nx = P; return api('/api/auth/ui-prefs', 'PUT', o); }).catch(function () {});
  }
  function pull() {
    var u = NE.me && NE.me.userName; if (!u || prefsFor === u) return; var first = get('ne.nx.user'); prefsFor = u; set('ne.nx.user', u);
    api('/api/auth/ui-prefs').then(function (o) {
      var n = o && o.nx;
      if (!n) { if (first && first !== u) { P.fav = []; P.open = {}; P.tbl = {}; set('ne.nx', JSON.stringify(P)); draw(); } return; } // جهاز مشترك: لا تنتقل مفضلة مستخدم إلى آخر
      P = { theme: n.theme, min: n.min, calm: n.calm, pal: n.pal, fav: n.fav || [], open: n.open || {}, tbl: n.tbl || {} };
      set('ne.nx', JSON.stringify(P)); applyTheme(); applyMin(); draw(); paint();
    }).catch(function () {});
  }

  /* ---------- 3) واجهات ERP ---------- */
  function api(path, method, body, again) {
    var t = NE.getToken && NE.getToken(); if (!t) return Promise.reject(new Error('انتهت الجلسة. سجّل الدخول من جديد'));
    return fetch(path, { method: method || 'GET', headers: { Authorization: 'Bearer ' + t, 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined }).then(function (r) {
      if (r.status === 401 && !again && window.neErpAuth && window.neErpAuth.refresh) return Promise.resolve(window.neErpAuth.refresh()).then(function () { return api(path, method, body, true); });
      if (r.status === 204) return null;
      return r.json().catch(function () { return null; }).then(function (j) { if (!r.ok) { var e = new Error((j && j.message) || 'تعذّر جلب البيانات (' + r.status + ')'); e.status = r.status; throw e; } return j; });
    }, function () { throw new Error('لا يوجد اتصال بالخادم. تحقق من الشبكة ثم أعد المحاولة'); });
  }
  function can(code) { return ((NE.me || {}).permissions || []).some(function (x) { return x && (x.code || x) === code; }); }
  var A = NE.api;

  /* ---------- 4) سجل الوجهات: شاشات ERP + المكتب + العمل الميداني + الإدارات ----------
     نفس قائمة ERP وشروطها (any)، تُستعمل حين لا تكون القائمة الأصلية محمّلة بعد (الشاشة الرئيسية). */
  var NAV = [
    ['/dashboard', 'لوحة القيادة', 'Dashboard', ['dashboard.view'], 'activity'], ['/organization', 'الهيكل التنظيمي', 'Organization', ['org.view'], 'network'],
    ['/correspondence', 'المراسلات والكتب الرسمية', 'Correspondence', ['correspondence.view'], 'mail'], ['/archive', 'الأرشيف الإلكتروني', 'Archive', ['archive.view'], 'archive'],
    ['/hr/forms', 'الاستمارات والطلبات', 'Forms & requests', ['forms.use', 'forms.approve', 'forms.all', 'hr.view'], 'clipboard-list'], ['/library', 'مكتبة الشركة', 'Company library', [], 'library'],
    ['/hr/staff', 'شؤون الموظفين', 'Personnel', ['hr.view'], 'users-round'], ['/hr/talent', 'التوظيف والتعيين', 'Recruitment', ['hr.edit', 'hr.approve', 'hr.admin'], 'user-plus'],
    ['/attendance', 'الحضور والانصراف', 'Attendance', ['attendance.view'], 'clock-4'], ['/field', 'المشاريع الميدانية', 'Field projects', [], 'map-pinned'],
    ['/attendance-devices', 'أجهزة البصمة', 'Fingerprint devices', ['attendance.setup.manage', 'attendance.edit'], 'fingerprint'], ['/hr/payroll', 'الرواتب والمستحقات', 'Payroll', ['hr.payroll'], 'banknote'],
    ['/hr/training', 'الدورات والاحتياجات', 'Courses & needs', ['training.view'], 'graduation-cap'], ['/hr/onboarding', 'برامج التهيئة', 'Onboarding', ['training.view'], 'book-open'],
    ['/hr/stores', 'المخازن والمشتريات', 'Stores & purchasing', ['@PUR'], 'package'], ['/hr/crm', 'العملاء وعروض الأسعار', 'Customers & quotes', ['@SAL'], 'handshake'],
    ['/reports', 'تقارير الأقسام', 'Department reports', ['reports.view', 'reports.all'], 'chart-column'], ['/users', 'المستخدمون', 'Users', ['users.view'], 'user-cog'],
    ['/roles', 'الأدوار والصلاحيات', 'Roles & permissions', ['roles.view'], 'key-round'], ['/delegations', 'التفويضات', 'Delegations', ['delegations.view'], 'handshake'],
    ['/audit', 'سجل التدقيق', 'Audit trail', ['audit.view'], 'scroll-text'], ['/security', 'الأمان والجلسات', 'Security & sessions', ['security.logins.view', 'sessions.view'], 'shield-check'],
    ['/integration', 'الاستيراد والتكامل', 'Import & integration', ['integration.view', 'hr.directory.view'], 'import'], ['/layout', 'تخصيص النوافذ والتبويبات', 'Screens & tabs', ['layout.manage'], 'panels-top-left'],
    ['/backup', 'النسخ الاحتياطي', 'Backups', ['backup.view'], 'database-backup'], ['/health', 'صحة النظام', 'System health', ['system.health.view'], 'activity'],
    ['/settings', 'الإعدادات', 'Settings', ['settings.view', 'company.view', 'branches.view'], 'settings'], ['/account', 'حسابي', 'My account', [], 'user-round']
  ].map(function (a) { return { path: a[0], ar: a[1], en: a[2], any: a[3], ic: a[4] }; });
  var NAVIC = {}; NAV.forEach(function (n) { NAVIC[n.path] = n.ic; });
  function deptCodeOk(c) { return ((NE.me || {}).deptCodes || window.__neMeDepts || []).indexOf(c) >= 0; }
  // شاشات ERP المسموحة، بعد تخصيص الشركة وترتيب المستخدم وإخفائه (neNav)
  function navItems() {
    if (!NE.me) return [];
    var all = (window.__neNavAll && window.__neNavAll.length ? window.__neNavAll : NAV).filter(function (t) { return !t.any || !t.any.length || t.any.some(function (x) { return x.charAt(0) === '@' ? deptCodeOk(x.slice(1)) : can(x); }); });
    var L; try { L = window.neNav ? window.neNav(all.slice()) : all; } catch (e) { L = all; }
    return L.map(function (t) { return { id: 'r:' + t.path, path: t.path, t: t.path === '/dashboard' && t.ar === 'لوحة القيادة' ? T('مؤشرات النظام', 'System indicators') : T(t.ar, t.en), ic: NAVIC[t.path] || 'panels-top-left' }; });
  }
  var DEP = { // الأيقونة والوصف لكل إدارة (التعريفات والأقسام في erp-bridge.js)
    adm: ['users-round', 'الموارد البشرية والحضور ومكتبة الشركة'], trn: ['graduation-cap', 'الدورات والاحتياجات التدريبية وبرامج التهيئة'], fin: ['wallet', 'الحسابات والرواتب وتسعير المشاريع'],
    ops: ['workflow', 'المشاريع والتنفيذ الميداني والمخازن'], eng: ['drafting-compass', 'التصميم والكشف والجودة والسلامة المهنية'], sales: ['chart-no-axes-combined', 'الزبائن وعروض الأسعار والتسويق'],
    pur: ['shopping-cart', 'طلبات الشراء والموردون والمخازن'], leg: ['scale', 'الأعمال القانونية الشهرية والسنوية']
  };
  var SVI = { form: 'clipboard-list', rep: 'file-text', doc: 'book-open', users: 'users-round', mail: 'mail', chart: 'chart-column', arch: 'archive', grid: 'table', hire: 'user-plus', clock: 'clock-4', finger: 'fingerprint', org: 'network', lib: 'library', grad: 'graduation-cap', proj: 'folder-kanban', money: 'banknote', calc: 'calculator', tasks: 'list-checks', scan: 'qr-code', execution: 'hard-hat', obstacles: 'triangle-alert', attadm: 'qr-code', box: 'package', ser: 'barcode', field: 'map-pinned', survey: 'clipboard-check', mkt: 'megaphone', swot: 'grid-2x2', add: 'plus' };
  var OFI = { projects: 'folder-kanban', archive: 'archive', reports: 'file-text', docs: 'book-open', minutes: 'users-round', inbox: 'inbox', visits: 'map-pinned', pricing: 'calculator', marketing: 'megaphone', swot: 'grid-2x2', serials: 'barcode', sheets: 'table', notices: 'megaphone', pubarc: 'archive' };
  var FLI = { scan: 'qr-code', mytasks: 'list-checks', survey: 'clipboard-check', execution: 'hard-hat', obstacles: 'triangle-alert', attadm: 'qr-code', reports: 'upload', notices: 'bell', log: 'history' };
  function svId(x, d) { return x.go.replace('{k}', d ? d.k : ''); }
  function officeItems() { return A.office().map(function (x) { return { id: 'o:' + x.h, t: x.t, ic: OFI[x.h], run: x.fn || function () { A.openPanel('office', x.h, x.t); }, ext: !!x.fn }; }); }
  function fieldItems() { return A.tools().map(function (x) { return { id: 'f:' + x.h, t: x.t, ic: FLI[x.h], run: function () { A.openPanel('field', x.h, x.t); } }; }); }
  function deptServices(d) { return A.deptItems(d).map(function (x) { return { id: svId(x, d), t: x.t, ic: SVI[x.i] || 'file-text', run: function () { A.go(x, d); }, ext: x.go.charAt(0) === 'u' }; }); }
  function depts() { return A.DEPTS; }
  function mine() { return A.myDepts(); }
  function deptOf(k) { return depts().filter(function (d) { return d.k === k; })[0]; }
  function hasDept(k) { return mine().some(function (d) { return d.k === k; }); }

  // كل الوجهات المتاحة للمستخدم بمعرّف ثابت (للمفضلة والبحث)
  function allDest() {
    var L = [], seen = {};
    function add(x, g) { if (seen[x.id]) return; seen[x.id] = 1; L.push(Object.assign({ g: g }, x)); }
    add({ id: 'v:', t: T('لوحة القيادة', 'Home'), ic: 'house' }, T('عام', 'General')); add({ id: 'v:tasks', t: T('مهامي', 'My tasks'), ic: 'list-checks' }, T('عام', 'General'));
    add({ id: 'v:approvals', t: T('الموافقات', 'Approvals'), ic: 'circle-check' }, T('عام', 'General'));
    corrSub().forEach(function (x) { add(x, T('المراسلات', 'Correspondence')); }); formSub().forEach(function (x) { add(x, T('الاستمارات', 'Forms')); });
    navItems().forEach(function (x) { add(x, T('الشاشات', 'Screens')); });
    mine().forEach(function (d) { add({ id: 'v:dept:' + d.k, t: d.t, ic: DEP[d.k] ? DEP[d.k][0] : 'building-2' }, T('الإدارات', 'Departments')); deptServices(d).forEach(function (x) { add(x, d.t); }); });
    officeItems().forEach(function (x) { add(x, T('المكتب', 'Office')); }); fieldItems().forEach(function (x) { add(x, T('العمل الميداني', 'Field work')); });
    return L;
  }
  function destById(id) { return allDest().filter(function (x) { return x.id === id; })[0]; }
  function corrSub() {
    if (!navItems().some(function (n) { return n.path === '/correspondence'; })) return [];
    return [can('correspondence.create') && { id: 'r:/correspondence/new', t: 'كتاب جديد', ic: 'file-plus' }, { id: 'r:/correspondence/queue', t: 'الاعتمادات والمسودات', ic: 'file-pen-line' }, { id: 'r:/correspondence/inbound', t: 'الوارد والمتابعة', ic: 'inbox' }, { id: 'r:/correspondence/register', t: 'السجل المركزي', ic: 'scroll-text' }, { id: 'r:/correspondence/verify', t: 'التحقق من كتاب', ic: 'shield-check' }].filter(Boolean);
  }
  function formSub() {
    if (!navItems().some(function (n) { return n.path === '/hr/forms'; })) return [];
    return [{ id: 'r:/hr/forms?tab=myreq', t: 'استماراتي وطلباتي', ic: 'clipboard-list' }, { id: 'r:/hr/forms?tab=myappr', t: 'بانتظار اعتمادي', ic: 'clipboard-check' }];
  }

  // الانتقال: يمرّ دائماً من هنا حتى يعمل تنبيه النموذج غير المحفوظ
  function open(d) { guard(function () { drawer(false); if (d.run) return d.run(); go(d.id); }); }
  function go(id) {
    var k = id.charAt(0), v = id.slice(2);
    if (k === 'v') { A.closePanel(); nav('#/' + (v ? '?v=' + v : '')); }
    else if (k === 'r') { A.closePanel(); nav('#' + v); }
    else { var d = destById(id); if (d && d.run) d.run(); }
  }
  function nav(h) { if (location.hash === h) paint(); else location.hash = h; }

  /* ---------- 5) أين نحن الآن ---------- */
  function view() { var m = /^#\/(?:\?(.*))?$/.exec(location.hash || '#/'); if (!m && location.hash) return null; var q = new URLSearchParams((m && m[1]) || ''); return q.get('v') || ''; }
  function here() { // {id, t, crumbs:[{t,id}]}
    var pk = A.panelKey(), home = { t: T('الرئيسية', 'Home'), id: 'v:' };
    if (pk) { var app = pk.split(':')[0], id = (app === 'office' ? 'o:' : 'f:') + pk.split(':').slice(1).join(':'); return { id: id, t: A.panelTitle(), crumbs: [home, { t: app === 'office' ? T('المكتب', 'Office') : T('العمل الميداني', 'Field work') }] }; }
    var v = view();
    if (v != null) {
      if (!v) return { id: 'v:', t: T('لوحة القيادة', 'Home'), crumbs: [] };
      if (v.indexOf('dept:') === 0) { var d = deptOf(v.slice(5)); return { id: 'v:' + v, t: d ? d.t : 'الإدارة', crumbs: [home, { t: T('الإدارات', 'Departments'), id: 'v:' }] }; }
      return { id: 'v:' + v, t: { tasks: T('مهامي', 'My tasks'), approvals: T('الموافقات', 'Approvals'), fav: T('المفضلة', 'Favorites') }[v] || 'الصفحة', crumbs: [home] };
    }
    var h = location.hash.slice(1), path = h.split('?')[0], items = navItems();
    var top = items.filter(function (n) { return path === n.path || path.indexOf(n.path + '/') === 0; }).sort(function (a, b) { return b.path.length - a.path.length; })[0] || NAV.filter(function (n) { return path.indexOf(n.path) === 0; }).map(function (n) { return { id: 'r:' + n.path, path: n.path, t: T(n.ar, n.en) }; })[0];
    var id2 = 'r:' + h, sub = null;
    if (path.indexOf('/correspondence/') === 0) { sub = corrSub().filter(function (x) { return x.id === 'r:' + path; })[0]; if (!sub) sub = { t: /\/edit$/.test(path) ? 'تعديل كتاب' : /\/letter\//.test(path) ? 'عرض كتاب' : path === '/correspondence/settings' ? 'الترقيم والأقسام' : null, id: id2 }; }
    else if (/^\/hr\/forms\?tab=/.test(h)) sub = allSubForms().filter(function (x) { return x.id === id2; })[0];
    else if (/^\/users\/.+/.test(path)) sub = { t: 'ملف المستخدم', id: id2 };
    if (sub && sub.t && top) return { id: sub.id, t: sub.t, crumbs: [home, { t: top.t, id: top.id }], path: path };
    return { id: top ? top.id : id2, t: top ? top.t : 'الصفحة', crumbs: [home], path: path };
  }
  function allSubForms() { var L = formSub(); mine().forEach(function (d) { deptServices(d).forEach(function (x) { if (x.id.indexOf('r:/hr/forms?tab=') === 0) L.push(x); }); }); return L; }

  /* ---------- 6) الهيكل: Sidebar + TopNavbar ---------- */
  var side, top, shade, main, built = false;
  function build() {
    if (built) return; built = true;
    side = el('<aside id="nx-side" class="nx-ui nx-shell no-print" aria-label="القائمة الرئيسية"></aside>');
    top = el('<header id="nx-top" class="nx-ui nx-shell no-print"></header>');
    shade = el('<div id="nx-shade" class="nx-shell no-print"></div>'); shade.onclick = function () { drawer(false); };
    main = el('<main id="nx-main" class="nx-ui nx-shell no-print" tabindex="-1"></main>');
    // قبل #root حتى يصل إليها المستخدم بلوحة المفاتيح أولاً
    [side, top, shade, main].forEach(function (x) { document.body.insertBefore(x, document.getElementById('root')); });
    side.addEventListener('click', sideClick); top.addEventListener('click', topClick);
    side.addEventListener('keydown', sideKeys);
  }
  function logo() { if (pal() && !isDark()) return '/assets/logo_stack-BIRy4hNz.png'; var i = $('#root aside.no-print img'); return (i && /logo_stack_white/.test(i.src) ? i.getAttribute('src') : '/assets/logo_stack_white-B7zXPCLk.png'); }
  function counts() { var D = DATA; return { appr: (D.notify ? D.notify.count : 0) + (D.counters && D.counters.canApprove ? D.counters.pending : 0), corr: D.counters ? (D.counters.canApprove ? D.counters.pending : 0) + D.counters.returned : 0, forms: D.notify ? D.notify.count : 0, tasks: (D.items || []).length }; }
  function groups() {
    var N = navItems(), used = {}, c = counts();
    function pick(p) { var n = N.filter(function (x) { return x.path === p; })[0]; if (n) used[p] = 1; return n; }
    function use(L) { L.forEach(function (x) { if (x.id.indexOf('r:') === 0) used[x.id.slice(2).split('?')[0]] = 1; }); return L; }
    var G = [];
    var favs = P.fav.map(destById).filter(Boolean);
    G.push({ k: 'main', t: T('الرئيسية', 'Main'), items: [{ id: 'v:', t: T('لوحة القيادة', 'Home'), ic: 'house' }, { id: 'v:tasks', t: T('مهامي', 'My tasks'), ic: 'list-checks', n: c.tasks }, { id: 'x:notify', t: T('الإشعارات', 'Notifications'), ic: 'bell', n: unread(), run: function () { notifyPanel(); } }, { id: 'v:fav', t: T('المفضلة', 'Favorites'), ic: 'star', sub: favs }] });
    var tr = [], a = pick('/correspondence'); if (a) tr.push(Object.assign({}, a, { t: a.t === 'المراسلات والكتب الرسمية' ? 'المراسلات والكتب' : a.t, n: c.corr, sub: corrSub() }));
    a = pick('/hr/forms'); if (a) tr.push(Object.assign({}, a, { n: c.forms, sub: formSub() }));
    if (a || tr.length) tr.push({ id: 'v:approvals', t: T('الموافقات', 'Approvals'), ic: 'circle-check', n: c.appr });
    var arcs = officeItems().filter(function (x) { return x.id === 'o:archive' || x.id === 'o:pubarc'; }); a = pick('/archive');
    if (a) tr.push(Object.assign({}, a, { t: a.t, sub: arcs })); else arcs.forEach(function (x) { tr.push(x); });
    G.push({ k: 'tr', t: T('المعاملات', 'Transactions'), items: tr });
    G.push({ k: 'dep', t: T('الإدارات', 'Departments'), items: mine().map(function (d) { return { id: 'v:dept:' + d.k, t: d.t, ic: DEP[d.k] ? DEP[d.k][0] : 'building-2', sub: use(deptServices(d).filter(function (x) { return !/^(r:\/correspondence$|r:\/hr\/forms\?tab=myreq|r:\/archive|r:\/reports|r:\/library|r:\/organization|o:archive|o:projects$|o:reports|o:minutes|o:inbox|f:)/.test(x.id); })) }; }) });
    G.push({ k: 'office', t: T('المكتب', 'Office'), items: officeItems().filter(function (x) { return x.id !== 'o:archive' && x.id !== 'o:pubarc' && !G[2].items.some(function (d) { return d.sub.some(function (s) { return s.id === x.id; }); }); }) });
    G.push({ k: 'field', t: T('العمل الميداني', 'Field work'), items: fieldItems() });
    var SYS = ['/dashboard', '/reports', '/organization', '/library', '/users', '/roles', '/delegations', '/audit', '/security', '/integration', '/layout', '/backup', '/health', '/settings', '/account'];
    // ما يملكه المستخدم من شاشات ولم يظهر تحت إدارة (مثل النوافذ التي أضافها مدير النظام)
    G.push({ k: 'more', t: T('شاشات أخرى', 'More screens'), items: N.filter(function (n) { return !used[n.path] && SYS.indexOf(n.path) < 0; }) });
    G.push({ k: 'sys', t: T('النظام', 'System'), items: N.filter(function (n) { return SYS.indexOf(n.path) >= 0; }).sort(function (x, y) { return SYS.indexOf(x.path) - SYS.indexOf(y.path); }) });
    return G.filter(function (g) { return g.items.length; });
  }
  var REG = {}, sideSig = '';
  function drawSide() {
    var cur = here().id, G = groups(); REG = {};
    function row(x, sub, deep) {
      var key = x.id + (deep || ''); REG[key] = x;
      var hasSub = sub && sub.length, openNow = hasSub && (P.open[x.id] != null ? P.open[x.id] : false) || (hasSub && sub.some(function (s) { return s.id === cur; }) && P.open[x.id] !== false);
      var on = x.id === cur || (!deep && x.path && cur.indexOf('r:' + x.path + '/') === 0 && !(hasSub && openNow && sub.some(function (s) { return s.id === cur; })));
      return '<li><div class="nx-n"><button type="button" class="nx-l" data-d="' + esc(key) + '"' + (on ? ' aria-current="page"' : '') + ' data-tip="' + esc(x.t) + '">' + ic(x.ic) + '<span class="nx-lt">' + esc(x.t) + '</span>' + (x.n ? '<span class="nx-c nx-num">' + (x.n > 99 ? '99+' : x.n) + '</span>' : '') + (x.ext && deep ? '' : '') + '</button>' +
        (hasSub ? '<button type="button" class="nx-x" data-x="' + esc(x.id) + '" aria-expanded="' + !!openNow + '" aria-label="' + (openNow ? 'طي ' : 'عرض ') + esc(x.t) + '">' + ic('chevron-down') + '</button>' : '') + '</div>' +
        (hasSub ? '<ul class="nx-sub"' + (openNow ? '' : ' hidden') + '>' + sub.map(function (s) { return row(s, null, '@' + x.id); }).join('') + '</ul>' : '') + '</li>';
    }
    var html = '<button type="button" class="nx-brand" data-d="v:" style="background:none;border-width:0 0 1px" aria-label="الطاقة الوطنية، لوحة القيادة"><span class="nx-logo"><img src="' + logo() + '" alt=""></span></button><nav>' +
      G.map(function (g) { return '<section class="nx-g" aria-labelledby="nxg-' + g.k + '"><h2 class="nx-gt" id="nxg-' + g.k + '">' + esc(g.t) + '</h2><ul>' + g.items.map(function (x) { return row(x, x.sub); }).join('') + '</ul></section>'; }).join('') +
      '</nav><div class="nx-foot"><button type="button" data-a="back" data-tip="رجوع إلى الصفحة السابقة">' + ic('arrow-right', 'nx-flip') + '<span>' + T('رجوع', 'Back') + '</span></button><button type="button" class="nx-coll" data-a="min" data-tip="' + (P.min ? 'توسيع القائمة' : 'طي القائمة') + ' (Ctrl+B)">' + ic('chevrons-right', 'nx-flip') + '<span>' + T('طي القائمة', 'Collapse') + '</span></button></div>';
    if (html === sideSig) return; sideSig = html;
    var n = $('nav', side), sc = n ? n.scrollTop : 0, f = document.activeElement, fk = f && side.contains(f) ? (f.getAttribute('data-d') ? '[data-d="' + CSS.escape(f.getAttribute('data-d')) + '"]' : f.getAttribute('data-x') ? '[data-x="' + CSS.escape(f.getAttribute('data-x')) + '"]' : null) : null;
    side.innerHTML = html; $('nav', side).scrollTop = sc; if (fk) { var g2 = $(fk, side); if (g2) g2.focus(); }
    if (cur !== drawSide.cur) { drawSide.cur = cur; var on1 = $('.nx-sub:not([hidden]) .nx-l[aria-current]', side) || $('.nx-l[aria-current]', side); if (on1) on1.scrollIntoView({ block: 'nearest' }); }
    if (P.min) $$('.nx-foot .nx-coll svg', side).forEach(function (s) { s.style.transform = en() ? 'none' : 'scaleX(-1)'; });
  }
  function sideClick(ev) {
    var b = ev.target.closest('button'); if (!b) return;
    if (b.dataset.a === 'min') return setMin(!P.min);
    if (b.dataset.a === 'back') { drawer(false); return back(); }
    if (b.dataset.x) { P.open[b.dataset.x] = b.getAttribute('aria-expanded') !== 'true'; save(); return drawSide(); }
    var d = b.dataset.d && (REG[b.dataset.d] || { id: b.dataset.d }); if (d) { if (d.sub && d.sub.length && P.open[d.id] == null) { P.open[d.id] = true; save(); } open(d); }
  }
  function sideKeys(ev) { // الأسهم للتنقل بين عناصر القائمة، ويمين/يسار للفتح والطي
    var L = $$('.nx-l', side).filter(function (x) { return x.offsetParent; }), i = L.indexOf(document.activeElement); if (i < 0) return;
    var k = ev.key, x = $('.nx-x', L[i].parentNode);
    if (k === 'ArrowDown' || k === 'ArrowUp') { ev.preventDefault(); (L[i + (k === 'ArrowDown' ? 1 : -1)] || L[i]).focus(); }
    else if (k === 'Home') { ev.preventDefault(); L[0].focus(); } else if (k === 'End') { ev.preventDefault(); L[L.length - 1].focus(); }
    else if (x && (k === 'ArrowLeft' || k === 'ArrowRight')) { var want = (k === 'ArrowLeft') === !en(); if ((x.getAttribute('aria-expanded') === 'true') !== want) x.click(); }
  }
  function setMin(v) { P.min = !!v; save(); applyMin(); sideSig = ''; drawSide(); }
  function applyMin() { H.classList.toggle('nx-min', !!P.min); }
  function drawer(v) { var was = H.classList.contains('nx-drawer'); if (was === !!v) return; H.classList.toggle('nx-drawer', !!v); if (v) { var f = $('.nx-l[aria-current]', side) || $('.nx-l', side); if (f) f.focus(); } else if (side.contains(document.activeElement)) { var m = $('[data-a="menu"]', top); if (m) m.focus(); } }
  function back() { guard(function () { if (view() && !A.panelOpen()) return go('v:'); if (window.neBack) window.neBack(); else history.back(); }); }

  function meName() { var m = NE.me || {}; return (en() && m.fullNameEn) || m.fullNameAr || m.userName || ''; }
  function meTitle() { var f = NE.field && NE.field.employee, m = NE.me || {}; return (f && f.jobTitle) || (m.position && (m.position.nameAr || m.position)) || (m.roles || []).map(function (r) { return r.nameAr || r.name; }).join('، '); }
  var topSig = '';
  function drawTop() {
    var h = here(), dark = isDark(), un = unread(), fav = P.fav.indexOf(h.id) >= 0;
    var html = '<button type="button" class="nx-ib" data-a="menu" aria-label="فتح القائمة وإغلاقها" data-tip="القائمة (Ctrl+B)">' + ic('menu') + '</button>' +
      '<button type="button" class="nx-ib nx-back" data-a="back" aria-label="رجوع إلى الصفحة السابقة" data-tip="رجوع"' + (h.id === 'v:' ? ' style="display:none"' : '') + '>' + ic('arrow-right', 'nx-flip') + '</button>' +
      '<div class="nx-ttl"><h1>' + esc(h.t) + '</h1>' + (h.crumbs.length ? '<nav aria-label="مسار الصفحة"><ol class="nx-bc">' + h.crumbs.map(function (c) { return '<li>' + (c.id ? '<button type="button" data-d="' + esc(c.id) + '">' + esc(c.t) + '</button>' : '<span>' + esc(c.t) + '</span>') + ic('chevron-left', 'nx-flip') + '</li>'; }).join('') + '<li aria-current="page">' + esc(h.t) + '</li></ol></nav>' : '') + '</div>' +
      (h.id !== 'v:' && h.id !== 'v:fav' ? '<button type="button" class="nx-ib nx-star' + (fav ? ' on' : '') + '" data-a="fav" aria-pressed="' + fav + '" aria-label="' + (fav ? 'إزالة من المفضلة' : 'إضافة إلى المفضلة') + '" data-tip="' + (fav ? 'إزالة من المفضلة' : 'إضافة إلى المفضلة') + '">' + ic('star') + '</button>' : '') +
      '<button type="button" class="nx-ib nx-prt" data-a="print" aria-label="طباعة الصفحة" data-tip="طباعة (Ctrl+P)" hidden>' + ic('printer') + '</button>' +
      '<button type="button" class="nx-search" data-a="search" aria-label="بحث شامل" aria-keyshortcuts="Control+K">' + ic('search') + '<span>' + T('ابحث في المنظومة', 'Search') + '</span><kbd>Ctrl K</kbd></button>' +
      '<button type="button" class="nx-b pri nx-new" data-a="new" aria-haspopup="menu" aria-label="إنشاء جديد">' + ic('plus') + '<span class="nx-newt">' + T('إنشاء', 'New') + '</span></button>' +
      '<button type="button" class="nx-ib" data-a="notify" aria-label="الإشعارات' + (un ? '، ' + un + ' غير مقروء' : '') + '" data-tip="الإشعارات">' + ic('bell') + '<span class="nx-dot nx-num">' + (un ? un > 99 ? '99+' : un : '') + '</span></button>' +
      '<button type="button" class="nx-ib nx-theme" data-a="theme" aria-label="' + (dark ? 'الوضع النهاري' : 'الوضع الليلي') + '" data-tip="' + (dark ? 'الوضع النهاري' : 'الوضع الليلي') + '">' + ic(dark ? 'sun' : 'moon') + '</button>' +
      '<button type="button" class="nx-user" data-a="user" aria-haspopup="menu" aria-label="حساب ' + esc(meName()) + '"><span class="nx-av" aria-hidden="true">' + esc(meName().trim().charAt(0) || '؟') + '</span><span class="nx-un"><b>' + esc(meName()) + '</b><small>' + esc(meTitle()) + '</small></span></button>';
    if (html === topSig) return; topSig = html;
    var f = document.activeElement, fk = f && top.contains(f) && f.getAttribute('data-a');
    top.innerHTML = html; if (fk) { var b = $('[data-a="' + fk + '"]', top); if (b) b.focus(); }
    document.title = h.t + ' | ' + T('الطاقة الوطنية', 'ALTAKA-ALWATANIYAH');
    toolsSig = '';
  }
  function topClick(ev) {
    var b = ev.target.closest('button'); if (!b) return; var a = b.dataset.a;
    if (b.dataset.d) return open({ id: b.dataset.d });
    if (a === 'menu') innerWidth > 900 ? setMin(!P.min) : drawer(!H.classList.contains('nx-drawer'));
    else if (a === 'back') back(); else if (a === 'search') palette(); else if (a === 'new') menu(b, createItems()); else if (a === 'notify') notifyPanel();
    else if (a === 'theme') setTheme(isDark() ? 'light' : 'dark'); else if (a === 'user') menu(b, userItems()); else if (a === 'print') window.nePrintPage && window.nePrintPage(); else if (a === 'fav') toggleFav(here());
  }
  function toggleFav(d) { var i = P.fav.indexOf(d.id); if (i >= 0) P.fav.splice(i, 1); else if (!destById(d.id)) return toast('لا يمكن إضافة هذه الصفحة إلى المفضلة', 'bad'); else P.fav.push(d.id); save(); toast(i >= 0 ? 'أُزيلت من المفضلة' : 'أُضيفت إلى المفضلة', 'ok'); draw(); paint(); }

  function createItems() {
    var L = [];
    if (can('correspondence.create')) L.push({ t: 'كتاب صادر', ic: 'send', id: 'r:/correspondence/new' }, { t: 'تسجيل كتاب وارد', ic: 'inbox', id: 'r:/correspondence/new?dir=in' });
    if (formSub().length) L.push({ t: 'استمارة أو طلب', ic: 'clipboard-list', id: 'r:/hr/forms?tab=myreq' });
    if (hasDept('sales')) L.push({ t: 'مشروع جديد', ic: 'folder-kanban', run: function () { A.openPanel('office', 'new', 'مشروع جديد'); } });
    if (A.office().some(function (x) { return x.h === 'visits'; })) L.push({ t: 'زيارة ميدانية', ic: 'map-pinned', run: function () { A.openPanel('office', 'visits', 'الزيارات الميدانية'); } });
    if (hasDept('fin') && A.office().some(function (x) { return x.h === 'pricing'; })) L.push({ t: 'تسعير مشروع', ic: 'calculator', run: function () { A.openPanel('office', 'pricing/new', 'تسعير المشاريع'); } });
    if (A.office().some(function (x) { return x.h === 'reports'; })) L.push({ t: 'تقرير دوري', ic: 'file-text', run: function () { A.openPanel('office', 'reports', 'التقارير الدورية'); } });
    if (A.office().some(function (x) { return x.h === 'notices'; })) L.push({ t: 'إشعار للموظفين', ic: 'megaphone', run: function () { A.openPanel('office', 'notices', 'إرسال إشعار / تبليغ'); } });
    if (can('users.create')) L.push({ t: 'مستخدم', ic: 'user-plus', id: 'r:/users?new=1' }); if (can('org.create')) L.push({ t: 'وحدة تنظيمية', ic: 'network', id: 'r:/organization?new=1' });
    return L;
  }
  function native(re) { // أوامر ERP الأصلية (قفل، لغة، خروج): من شريطها العلوي أو من قائمة شاشتها الرئيسية
    var b = $$('#root header.no-print button').filter(function (x) { return re.test((x.title || '') + ' ' + x.textContent); })[0]; if (b) return b.click();
    var u = $$('#root .h-16 button').filter(function (x) { return x.querySelector('.rounded-full'); })[0]; if (!u) return;
    u.click(); setTimeout(function () { var i = $$('#root .h-16 .card button').filter(function (x) { return re.test(x.textContent); })[0]; if (i) i.click(); }, 60);
  }
  function userItems() {
    var L = [{ head: '<b>' + esc(meName()) + '</b><small>' + esc(meTitle()) + '</small>' }, { t: T('حسابي', 'My account'), ic: 'user-round', id: 'r:/account' },
      { t: T('ألوان الواجهة وحجم الخط', 'Colours and type size'), ic: 'sliders-horizontal', run: function () { window.neOpenCustomize && window.neOpenCustomize(); } },
      { t: isDark() ? 'الوضع النهاري' : 'الوضع الليلي', ic: isDark() ? 'sun' : 'moon', run: function () { setTheme(isDark() ? 'light' : 'dark'); } },
      { t: 'حسب إعداد الجهاز', ic: 'monitor', on: P.theme === 'auto', run: function () { setTheme('auto'); } },
      { t: en() ? 'العربية' : 'English', ic: 'languages', run: function () { native(/Language|English|العربية/); } },
      { t: T('قفل الشاشة', 'Lock screen'), ic: 'lock', kbd: 'Ctrl L', run: function () { native(/قفل الشاشة|Lock/); } }, { hr: 1 }];
    if (can('backup.view')) L.push({ t: 'النسخ الاحتياطي', ic: 'database-backup', id: 'r:/backup', small: backupText() });
    L.push({ t: T('الواجهة السابقة', 'Previous interface'), ic: 'undo-2', run: function () { confirmDlg({ title: 'العودة إلى الواجهة السابقة؟', text: 'يتغيّر التصميم على هذا الجهاز فقط، وستسجّل الدخول من جديد. يمكنك الرجوع إلى الواجهة الجديدة في أي وقت من الزر أسفل الشاشة.', ok: 'فتح الواجهة السابقة' }).then(function (y) { if (y) { set(CLASSIC, '1'); location.reload(); } }); } },
      { t: T('تسجيل الخروج', 'Sign out'), ic: 'log-out', dng: true, run: function () { native(/تسجيل الخروج|Sign out/); } });
    return L;
  }

  /* ---------- 7) المكونات: Menu · Modal · Confirm · Toast · Tooltip · DataTable ---------- */
  var popEl = null, popBtn = null;
  function closeMenu(focus) { if (!popEl) return; popEl.remove(); popEl = null; if (popBtn) { popBtn.setAttribute('aria-expanded', 'false'); if (focus && popBtn.isConnected) popBtn.focus(); } popBtn = null; }
  function menu(btn, items) {
    if (popBtn === btn) return closeMenu(true); closeMenu();
    popBtn = btn; btn.setAttribute('aria-expanded', 'true');
    popEl = el('<div class="nx-ui nx-pop no-print" role="menu"></div>');
    items.forEach(function (x) {
      if (x.hr) return popEl.appendChild(el('<hr>')); if (x.head) return popEl.appendChild(el('<div class="nx-ph1">' + x.head + '</div>'));
      var b = el('<button type="button" class="nx-mi' + (x.dng ? ' dng' : '') + '" role="' + (x.check != null ? 'menuitemcheckbox' : 'menuitem') + '"' + (x.check != null ? ' aria-checked="' + !!x.check + '"' : '') + '>' + ic(x.check != null ? (x.check ? 'check' : 'x') : x.ic) + '<span class="nx-grow">' + esc(x.t) + (x.small ? '<br><small>' + esc(x.small) + '</small>' : '') + '</span>' + (x.kbd ? '<kbd>' + x.kbd + '</kbd>' : '') + (x.on ? ic('check') : '') + '</button>');
      b.onclick = function () { if (x.keep) return x.run(b); closeMenu(); x.run ? guard(x.run) : open(x); }; popEl.appendChild(b);
    });
    document.body.appendChild(popEl);
    var r = btn.getBoundingClientRect(), w = popEl.offsetWidth, h = popEl.offsetHeight;
    popEl.style.left = Math.max(8, Math.min(innerWidth - w - 8, en() ? r.right - w : r.left)) + 'px'; popEl.style.top = (r.bottom + 8 + h > innerHeight && r.top > h + 8 ? r.top - h - 8 : r.bottom + 8) + 'px';
    var f = $('.nx-mi', popEl); if (f) f.focus();
    popEl.addEventListener('keydown', function (ev) { var L = $$('.nx-mi', popEl), i = L.indexOf(document.activeElement); if (ev.key === 'ArrowDown' || ev.key === 'ArrowUp') { ev.preventDefault(); L[(i + (ev.key === 'ArrowDown' ? 1 : -1) + L.length) % L.length].focus(); } else if (ev.key === 'Escape') { ev.stopPropagation(); closeMenu(true); } else if (ev.key === 'Tab') closeMenu(); });
  }
  document.addEventListener('pointerdown', function (ev) { if (popEl && !popEl.contains(ev.target) && !(popBtn && popBtn.contains(ev.target))) closeMenu(); }, true);

  // طبقة فوق الصفحة: حصر التركيز وإعادته عند الإغلاق
  function overlay(node, onClose) {
    var prev = document.activeElement, closed = false;
    function close(v) { if (closed) return; closed = true; document.removeEventListener('keydown', key, true); node.remove(); if (prev && prev.isConnected && prev.focus) prev.focus(); if (onClose) onClose(v); }
    function key(ev) {
      if (node !== $$('.nx-ov,.nx-dr').pop()) return;
      if (ev.key === 'Escape') { ev.preventDefault(); ev.stopPropagation(); close(); }
      else if (ev.key === 'Tab') { var L = $$('button,input,select,a[href],[tabindex="0"]', node).filter(function (x) { return x.offsetParent && !x.disabled; }); if (!L.length) return; if (ev.shiftKey && (document.activeElement === L[0] || !node.contains(document.activeElement))) { ev.preventDefault(); L[L.length - 1].focus(); } else if (!ev.shiftKey && (document.activeElement === L[L.length - 1] || !node.contains(document.activeElement))) { ev.preventDefault(); L[0].focus(); } }
    }
    node.addEventListener('pointerdown', function (ev) { if (ev.target === node && node.classList.contains('nx-ov')) close(); });
    document.addEventListener('keydown', key, true); document.body.appendChild(node); return close;
  }
  function confirmDlg(o) {
    return new Promise(function (res) {
      var n = el('<div class="nx-ui nx-ov no-print"><div class="nx-md" role="alertdialog" aria-modal="true" aria-labelledby="nxd-t" aria-describedby="nxd-p"><h2 id="nxd-t">' + esc(o.title) + '</h2><p id="nxd-p">' + esc(o.text) + '</p><div class="nx-mf"><button type="button" class="nx-b ' + (o.danger ? 'dng' : 'pri') + '" data-y>' + esc(o.ok) + '</button><button type="button" class="nx-b" data-n>' + esc(o.cancel || 'إلغاء') + '</button></div></div></div>');
      var close = overlay(n, function (v) { res(v === true); });
      $('[data-y]', n).onclick = function () { close(true); }; $('[data-n]', n).onclick = function () { close(false); }; $(o.danger ? '[data-n]' : '[data-y]', n).focus();
    });
  }
  function toast(msg, kind) {
    var w = document.getElementById('nx-toasts') || document.body.appendChild(el('<div id="nx-toasts" class="nx-ui no-print" role="status" aria-live="polite"></div>'));
    var t = el('<div class="nx-to ' + (kind || '') + '">' + ic(kind === 'bad' ? 'circle-alert' : 'circle-check') + '<span>' + esc(msg) + '</span></div>'); w.appendChild(t); setTimeout(function () { t.remove(); }, kind === 'bad' ? 6000 : 3000);
  }
  // Tooltip واحد لكل العناصر (data-tip)، ويظهر في القائمة عند الطي فقط
  var tip = null, tipT = null;
  function tipShow(b) { tipHide(); if (side.contains(b) && !b.closest('.nx-foot') && !(P.min && innerWidth > 900)) return; if (b.closest('.nx-foot') && !(P.min && innerWidth > 900)) return; tipT = setTimeout(function () { if (!b.isConnected) return; tip = el('<div id="nx-tip" role="tooltip">' + esc(b.dataset.tip) + '</div>'); document.body.appendChild(tip); var r = b.getBoundingClientRect(), w = tip.offsetWidth, h = tip.offsetHeight; if (side.contains(b)) { tip.style.top = (r.top + r.height / 2 - h / 2) + 'px'; tip.style.left = (en() ? r.right + 12 : r.left - w - 12) + 'px'; } else { tip.style.top = (r.bottom + 6) + 'px'; tip.style.left = Math.max(8, Math.min(innerWidth - w - 8, r.left + r.width / 2 - w / 2)) + 'px'; } }, 250); }
  function tipHide() { clearTimeout(tipT); if (tip) { tip.remove(); tip = null; } }
  ['mouseover', 'focusin'].forEach(function (e) { document.addEventListener(e, function (ev) { var b = ev.target.closest && ev.target.closest('[data-tip]'); if (b) { if (e === 'focusin' && !b.matches(':focus-visible')) return; tipShow(b); } else tipHide(); }); });
  document.addEventListener('pointerdown', tipHide, true); document.addEventListener('focusout', tipHide);

  function empty(icon, t, p, btn) { return '<div class="nx-em">' + ic(icon) + '<b>' + esc(t) + '</b>' + (p ? '<p>' + esc(p) + '</p>' : '') + (btn || '') + '</div>'; }
  function errorState(m) { return '<div class="nx-em err" role="alert">' + ic('wifi-off') + '<b>تعذّر تحميل البيانات</b><p>' + esc(m) + '</p><button type="button" class="nx-b sm" data-a="retry">' + ic('refresh-cw') + 'إعادة المحاولة</button></div>'; }
  function skel(n) { var s = ''; for (var i = 0; i < n; i++) s += '<span class="nx-sk" style="width:' + [92, 78, 86, 64][i % 4] + '%;margin:14px 0"></span>'; return '<div style="padding:8px 16px" aria-busy="true" aria-label="جارٍ التحميل">' + s + '</div>'; }

  /* DataTable: بحث فوري، تصفية، فرز، ترقيم، اختيار أعمدة، رأس ثابت، وتفضيلات محفوظة لكل مستخدم */
  function dataTable(host, o) {
    var S = P.tbl[o.id] = P.tbl[o.id] || {}, st = { q: '', f: '', page: 1 }, size = o.size || 10;
    function cols() { return o.cols.filter(function (c) { return c.must || (S.hide || []).indexOf(c.k) < 0; }); }
    function rows() {
      var q = plain(st.q), L = o.rows.filter(function (r) { return (!st.f || r.kind === st.f) && (!q || plain(o.cols.map(function (c) { return c.v(r); }).join(' ')).indexOf(q) >= 0); });
      if (S.sort) { var c = o.cols.filter(function (x) { return x.k === S.sort; })[0]; if (c) L = L.slice().sort(function (a, b) { var x = (c.s || c.v)(a), y = (c.s || c.v)(b); return (typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y), 'ar', { numeric: true })) * (S.dir || 1); }); }
      return L;
    }
    host.innerHTML = '<div class="nx-card nx-dt"><div class="nx-tb"><div class="nx-si">' + ic('search') + '<input class="nx-in" type="search" placeholder="بحث في القائمة" aria-label="بحث في القائمة"></div>' +
      (o.filters ? '<select class="nx-in" style="width:auto" aria-label="تصفية حسب النوع"><option value="">كل الأنواع</option>' + o.filters.map(function (f) { return '<option value="' + f[0] + '">' + esc(f[1]) + '</option>'; }).join('') + '</select>' : '') +
      '<span class="nx-grow"></span><button type="button" class="nx-b sm" data-c aria-haspopup="menu">' + ic('columns-3') + 'الأعمدة</button></div><div class="nx-body"></div></div>';
    var body = $('.nx-body', host);
    $('input', host).oninput = function () { st.q = this.value; st.page = 1; d(); };
    var sel = $('select', host); if (sel) sel.onchange = function () { st.f = this.value; st.page = 1; d(); };
    $('[data-c]', host).onclick = function () { menu(this, o.cols.filter(function (c) { return !c.must; }).map(function (c) { return { t: c.t, check: (S.hide || []).indexOf(c.k) < 0, keep: true, run: function (b) { var h = S.hide = S.hide || [], i = h.indexOf(c.k); if (i >= 0) h.splice(i, 1); else h.push(c.k); save(); b.setAttribute('aria-checked', i >= 0); b.querySelector('svg').outerHTML = ic(i >= 0 ? 'check' : 'x'); d(); } }; })); };
    body.addEventListener('click', function (ev) {
      var b = ev.target.closest('[data-s]'); if (b) { if (S.sort === b.dataset.s) { if (S.dir === -1) { delete S.sort; S.dir = 1; } else S.dir = -1; } else { S.sort = b.dataset.s; S.dir = 1; } save(); d(); var nb = $('[data-s="' + b.dataset.s + '"]', body); if (nb) nb.focus(); return; }
      b = ev.target.closest('[data-pg]'); if (b) { st.page += +b.dataset.pg; return d(); }
      b = ev.target.closest('[data-r]'); if (b) o.open(o.rows.filter(function (r) { return r.key === b.dataset.r; })[0]);
    });
    function d() {
      var L = rows(), C = cols(), pages = Math.max(1, Math.ceil(L.length / size)); st.page = Math.min(Math.max(1, st.page), pages);
      if (!o.rows.length) { body.innerHTML = o.empty; return; }
      if (!L.length) { body.innerHTML = empty('search', 'لا نتائج مطابقة', 'غيّر كلمات البحث أو نوع المعاملة.'); return; }
      body.innerHTML = '<div class="nx-tw" tabindex="0" role="region" aria-label="' + esc(o.label) + '"><table><thead><tr>' + C.map(function (c) { return '<th scope="col"' + (S.sort === c.k ? ' aria-sort="' + (S.dir === -1 ? 'descending' : 'ascending') + '"' : '') + '><button type="button" data-s="' + c.k + '">' + esc(c.t) + ic(S.sort === c.k ? 'arrow-up' : 'arrow-up-down') + '</button></th>'; }).join('') + '</tr></thead><tbody>' +
        L.slice((st.page - 1) * size, st.page * size).map(function (r) { return '<tr>' + C.map(function (c) { return '<td class="' + (c.c || '') + '" data-l="' + esc(c.t) + '">' + (c.h ? c.h(r) : esc(c.v(r))) + '</td>'; }).join('') + '</tr>'; }).join('') + '</tbody></table></div>' +
        (pages > 1 || o.rows.length > 5 ? '<div class="nx-pg"><span class="nx-grow">' + cnt(L.length, 'معاملة واحدة', 'معاملتان', 'معاملات', 'معاملة') + '</span>' + (pages > 1 ? '<button type="button" class="nx-b sm" data-pg="-1"' + (st.page === 1 ? ' disabled' : '') + '>السابق</button><span class="nx-num">' + st.page + ' من ' + pages + '</span><button type="button" class="nx-b sm" data-pg="1"' + (st.page === pages ? ' disabled' : '') + '>التالي</button>' : '') + '</div>' : '');
    }
    d();
  }

  /* ---------- 8) بيانات لوحة القيادة (واجهات ERP الموجودة فقط) ---------- */
  var DATA = {}, loading = null, loadedAt = 0;
  var ST = { draft: ['مسودة', ''], pending: ['بانتظار الموافقة', 'pending'], returned: ['معاد للتعديل', 'pending'], rejected: ['مرفوض', 'no'], issued: ['موافق عليه', 'ok'], cancelled: ['ملغى', 'no'], follow: ['قيد المراجعة', 'review'], late: ['متأخر', 'late'], archived: ['مؤرشف', 'arch'] };
  var CORR = { A: 'adm', H: 'adm', F: 'fin', P: 'ops', R: 'eng', S: 'sales', T: 'pur', D: 'trn' }, HRD = { ADM: 'adm', HR: 'adm', FIN: 'fin', PRJ: 'ops', ENG: 'eng', PUR: 'pur', SAL: 'sales', TRN: 'trn', LEG: 'leg' };
  function deptName(k) { var d = deptOf(k); return d ? d.t : '—'; }
  function soft(p) { return p.then(function (v) { return { v: v }; }, function (e) { return { e: e }; }); }
  function load(force) {
    if (loading) return loading; if (!force && Date.now() - loadedAt < 20000) return Promise.resolve(DATA);
    var me = NE.me && NE.me.id, corr = can('correspondence.view'), forms = can('forms.use') || can('forms.approve') || can('forms.all'), no = Promise.resolve(null), J = {
      counters: corr ? api('/api/correspondence/counters') : no, queue: corr ? api('/api/correspondence?view=queue&pageSize=50') : no, assigned: corr ? api('/api/correspondence?view=mine&pageSize=50') : no, overdue: corr ? api('/api/correspondence?view=overdue&pageSize=50') : no,
      done: corr ? api('/api/correspondence?view=inboundDone&pageSize=1') : no, notify: forms || corr ? api('/api/notify') : no,
      dash: can('audit.view') || can('backup.view') ? api('/api/dashboard') : no, activity: can('audit.view') ? no : api('/api/activity/mine')
    }, K = Object.keys(J);
    loading = Promise.all(K.map(function (k) { return soft(J[k]); })).then(function (R) {
      loading = null; if (!NE.me || NE.me.id !== me) return DATA; // تبدّل المستخدم أثناء التحميل
      var D = { err: {} }; K.forEach(function (k, i) { if (R[i].e) D.err[k] = R[i].e.message; else D[k] = R[i].v; });
      D.items = build2(D); D.net = D.err.counters && D.err.notify; DATA = D; loadedAt = Date.now(); draw(); paint(); return D;
    });
    return loading;
  }
  // قائمة واحدة لما ينتظر إجراءً من المستخدم: كتب + طلبات + وارد مسند إليه
  function build2(D) {
    var L = [], seen = {}, me = (NE.me || {}).id, now = today(), soon = new Date(Date.now() + 3 * 864e5).toISOString().slice(0, 10);
    ((D.queue && D.queue.items) || []).forEach(function (x) {
      var mineL = x.createdById === me, act = x.status === 'pending' ? (D.counters && D.counters.canApprove ? 'مراجعة واعتماد' : null) : x.status === 'draft' && mineL ? 'إكمال وإرسال' : x.status === 'returned' && mineL ? 'تعديل وإعادة إرسال' : null; if (!act) return; seen[x.id] = 1;
      L.push({ key: 'c' + x.id, kind: x.status === 'pending' ? 'appr' : 'letter', no: x.number || '—', t: x.subject || 'بلا موضوع', sub: x.type, dep: CORR[x.deptCode], by: x.createdByName, at: x.createdAt, pr: 0, st: ST[x.status] || ST.draft, act: act, go: 'r:/correspondence/letter/' + x.id });
    });
    ((D.assigned && D.assigned.items) || []).concat(((D.overdue && D.overdue.items) || []).filter(function (x) { return x.assigneeUserId === me || !x.assigneeUserId; })).forEach(function (x) {
      if (seen[x.id]) return; seen[x.id] = 1; var late = x.dueDate && x.dueDate < now;
      L.push({ key: 'c' + x.id, kind: 'inb', no: x.number || '—', t: x.subject || 'بلا موضوع', sub: 'وارد من ' + (x.fromParty || '—'), dep: CORR[x.deptCode], by: x.createdByName, at: x.createdAt, due: x.dueDate, pr: late ? 2 : x.dueDate && x.dueDate <= soon ? 1 : 0, st: late ? ST.late : ST.follow, act: x.assigneeUserId ? 'متابعة وإغلاق' : 'تعيين مسؤول', go: 'r:/correspondence/letter/' + x.id });
    });
    ((D.notify && D.notify.waiting) || []).forEach(function (x) {
      if (x.link && seen[(x.link.match(/letter\/([^/?]+)/) || [])[1]]) return;
      L.push({ key: 'n' + x.id, kind: 'req', no: x.number || '—', t: x.title, sub: 'المرحلة: ' + (x.stage || '—'), dep: HRD[x.dept], by: x.emp || '—', at: new Date(Date.now() - (x.hours || 0) * 36e5).toISOString(), pr: x.overdue ? 2 : 0, st: x.overdue ? ST.late : ST.pending, act: 'مراجعة واعتماد', go: x.link ? 'r:' + x.link : 'r:/hr/forms?tab=myappr&req=' + x.id, req: x.link ? null : x.id });
    });
    return L.sort(function (a, b) { return b.pr - a.pr || (a.at < b.at ? 1 : -1); });
  }
  function openItem(r) {
    guard(function () { go(r.go); if (r.req) setTimeout(function () { try { var f = $('.ne-hr-frame iframe'); if (f && f.contentWindow.neOpenRequest) f.contentWindow.neOpenRequest(r.req); } catch (e) {} }, 900); });
  }
  var PRI = [['عادية', ''], ['تستحق قريباً', 'pending'], ['متأخرة', 'late']];
  function badge(s) { return '<span class="nx-st ' + s[1] + '">' + esc(s[0]) + '</span>'; }
  function itemTable(host, id, rows, emptyHtml, size) {
    dataTable(host, { id: id, rows: rows, size: size, label: 'معاملات تحتاج إلى إجراء', open: openItem, empty: emptyHtml, filters: [['appr', 'كتب بانتظار الاعتماد'], ['req', 'طلبات واستمارات'], ['inb', 'كتب واردة'], ['letter', 'مسودات ومعادة']], cols: [
      { k: 'no', t: 'الرقم', v: function (r) { return r.no; }, h: function (r) { return '<bdi dir="ltr">' + esc(r.no) + '</bdi>'; }, c: 'nw' },
      { k: 't', t: 'الموضوع', must: 1, v: function (r) { return r.t + ' ' + r.sub; }, h: function (r) { return '<div class="nx-main">' + esc(r.t) + '</div><div class="nx-sm">' + esc(r.sub) + '</div>'; }, c: 'wide' },
      { k: 'dep', t: 'الإدارة', v: function (r) { return deptName(r.dep); } }, { k: 'by', t: 'مقدم الطلب', v: function (r) { return r.by || '—'; } },
      { k: 'at', t: 'تاريخ الإنشاء', v: function (r) { return dateShort(r.at); }, s: function (r) { return r.at; }, c: 'nw nx-num' },
      { k: 'pr', t: 'الأولوية', v: function (r) { return PRI[r.pr][0]; }, s: function (r) { return r.pr; }, h: function (r) { return r.pr ? badge(PRI[r.pr]) : '<span class="nx-sm">عادية</span>'; }, c: 'nw' },
      { k: 'st', t: 'الحالة', v: function (r) { return r.st[0]; }, h: function (r) { return badge(r.st); }, c: 'nw' },
      { k: 'act', t: 'الإجراء المطلوب', must: 1, v: function (r) { return r.act; }, h: function (r) { return '<button type="button" class="nx-b sm" data-r="' + esc(r.key) + '">' + esc(r.act) + '</button>'; }, c: 'nw' }] });
  }
  function backupText() { var b = DATA.dash && DATA.dash.backup; if (!b) return ''; return b.last ? (b.last.status === 'succeeded' ? 'آخر نسخة: ' : 'فشلت آخر نسخة: ') + ago(b.last.startedAt) : 'لا توجد نسخة احتياطية'; }

  /* ---------- 9) الصفحات: لوحة القيادة · مهامي · الموافقات · المفضلة · الإدارة ---------- */
  var painted = null;
  function paint() {
    if (!built) return; var v = view(), on = v != null; H.classList.toggle('nx-home', on && H.classList.contains('nx-on')); if (!on || !NE.me) { painted = null; return; }
    var changed = painted !== v; painted = v; if (changed) main.scrollTop = 0;
    // لا تُعاد كتابة الصفحة أثناء البحث داخل جدولها
    if (!changed && main.contains(document.activeElement) && document.activeElement.tagName === 'INPUT' && document.activeElement.value) return;
    var pg = el('<div class="nx-page"></div>'), sc = main.scrollTop;
    (v === '' ? pgHome : v === 'tasks' ? pgTasks : v === 'approvals' ? pgApprovals : v === 'fav' ? pgFav : v.indexOf('dept:') === 0 ? pgDept : pg404)(pg, v);
    main.replaceChildren(pg); main.scrollTop = sc; load();
  }
  function ready() { return loadedAt > 0; }
  function head(t, p, acts) { return '<div class="nx-ph"><div class="nx-grow"><h2>' + t + '</h2>' + (p ? '<p>' + p + '</p>' : '') + '</div>' + (acts ? '<div class="nx-pa">' + acts + '</div>' : '') + '</div>'; }
  function kpis() {
    var C = DATA.counters, N = DATA.notify, L = []; if (!C && !N) return L;
    var due = (DATA.assigned && DATA.assigned.items || []).filter(function (x) { return x.dueDate && x.dueDate <= today(); }).length;
    if (C) { L.push({ t: 'الكتب الواردة', v: C.inboundOpen, n: 'قيد المتابعة', ic: 'inbox', c: 'info', go: 'r:/correspondence/inbound' }, { t: 'الكتب الصادرة', v: C.issuedThisYear, n: 'منذ بداية ' + new Date().getFullYear(), ic: 'send', c: '', go: 'r:/correspondence/register' }); }
    var ap = counts().appr; L.push({ t: 'بانتظار موافقتك', v: ap, n: ap ? [C && C.canApprove && C.pending ? cnt(C.pending, 'كتاب واحد', 'كتابان', 'كتب', 'كتاباً') : '', N && N.count ? cnt(N.count, 'طلب واحد', 'طلبان', 'طلبات', 'طلباً') : ''].filter(Boolean).join('، ') : 'لا شيء ينتظرك', ic: 'circle-check', c: 'warn', go: 'v:approvals' });
    var late = (C ? C.overdue : 0) + (N ? N.overdue : 0); L.push({ t: 'المعاملات المتأخرة', v: late, n: late ? 'تجاوزت موعدها' : 'لا تأخير', ic: 'clock', c: late ? 'dng' : 'neu', alert: late > 0, go: C && C.overdue ? 'r:/correspondence/inbound?overdue=1' : N && N.overdue ? 'r:/hr/forms?tab=myappr' : 'v:tasks' });
    if (C) { L.push({ t: 'مهام مسندة إليك', v: C.assignedToMe + C.returned, n: due ? '<b>' + due + ' تستحق الآن</b>' : 'لا شيء يستحق اليوم', ic: 'list-checks', c: '', go: 'v:tasks' }); if (DATA.done) L.push({ t: 'المعاملات المنجزة', v: DATA.done.total, n: 'وارد أُغلقت متابعته', ic: 'clipboard-check', c: 'neu', go: 'r:/correspondence/inbound?done=1' }); }
    return L;
  }
  function quick() {
    var L = []; if (can('correspondence.create')) L.push({ t: 'إنشاء كتاب صادر', ic: 'send', id: 'r:/correspondence/new' }, { t: 'تسجيل كتاب وارد', ic: 'inbox', id: 'r:/correspondence/new?dir=in' });
    if (formSub().length) L.push({ t: 'إنشاء طلب أو استمارة', ic: 'clipboard-list', id: 'r:/hr/forms?tab=myreq' });
    if (navItems().some(function (n) { return n.path === '/archive'; })) L.push({ t: 'البحث في الأرشيف', ic: 'folder-search', id: 'r:/archive' });
    else if (A.office().some(function (x) { return x.h === 'archive'; })) L.push({ t: 'أرشيف المشاريع', ic: 'folder-search', id: 'o:archive' });
    if (L.length) L.push({ t: 'الموافقات المعلقة', ic: 'circle-check', id: 'v:approvals' });
    if (A.tools().some(function (x) { return x.h === 'scan'; })) L.push({ t: 'مسح رمز الحضور', ic: 'qr-code', id: 'f:scan' });
    return L;
  }
  function bindD(root) { root.addEventListener('click', function (ev) { var b = ev.target.closest('[data-go]'); if (b) return open(destById(b.dataset.go) || { id: b.dataset.go }); b = ev.target.closest('[data-fav]'); if (b) return toggleFav({ id: b.dataset.fav }); b = ev.target.closest('[data-a="retry"]'); if (b) { b.setAttribute('aria-busy', 'true'); loadedAt = 0; load(true); } }); }
  function pendingBy() { var m = {}; (DATA.items || []).forEach(function (r) { if (r.dep) m[r.dep] = (m[r.dep] || 0) + 1; }); return m; }
  function star(id, name) { var on = P.fav.indexOf(id) >= 0; return '<button type="button" class="nx-ib nx-fv' + (on ? ' on' : '') + '" data-fav="' + esc(id) + '" aria-pressed="' + on + '" aria-label="' + (on ? 'إزالة ' : 'إضافة ') + esc(name) + (on ? ' من المفضلة' : ' إلى المفضلة') + '" data-tip="' + (on ? 'إزالة من المفضلة' : 'إضافة إلى المفضلة') + '">' + ic('star') + '</button>'; }
  function deptCard(d, pend) {
    var ok = hasDept(d.k), soonD = ok && !A.deptItems(d).length, m = DEP[d.k] || ['building-2', ''], n = pend[d.k], id = 'v:dept:' + d.k;
    var foot = !ok ? ic('lock').replace('nx-i ', 'nx-i nx-lk ') + 'لا توجد صلاحية' : soonD ? 'قريباً' : (n ? '<span class="nx-st pending">' + cnt(n, 'معاملة معلّقة', 'معاملتان معلّقتان', 'معاملات معلّقة', 'معاملة معلّقة') + '</span>' : 'متاحة') + ic('chevron-left', 'nx-flip');
    return '<article class="nx-card nx-d' + (ok && !soonD ? '' : ' lock') + '">' + (ok && !soonD ? '<button type="button" class="nx-dm" data-go="' + id + '">' : '<div class="nx-dm" aria-disabled="true">') + '<span class="nx-di">' + ic(ok ? m[0] : m[0]) + '</span><h3>' + esc(d.t) + '</h3><p>' + esc(m[1]) + '</p><span class="nx-df">' + foot + '</span>' + (ok && !soonD ? '</button>' + star(id, d.t) : '</div>') + '</article>';
  }
  function pgHome(pg) {
    var hr = new Date().getHours(), hi = hr < 12 ? 'صباح الخير' : 'مساء الخير', bk = can('backup.view') && DATA.dash && DATA.dash.backup, late = bk && (!bk.last || bk.last.status !== 'succeeded' || bk.hoursSinceSuccess > 48);
    var K = kpis(), Q = quick(), pend = pendingBy(), ds = depts();
    pg.innerHTML = head(hi + '، ' + esc(meName()), 'إليك ملخص أعمالك لهذا اليوم. ' + esc(dateLong(new Date())), bk ? '<button type="button" class="nx-b sm" data-go="r:/backup">' + ic('database-backup') + (late ? '<span class="nx-st late">' + esc(backupText()) + '</span>' : esc(backupText())) + '</button>' : '') +
      '<div class="nx-kpis">' + (K.length ? K.map(function (k) { return '<button type="button" class="nx-card nx-k' + (k.alert ? ' alert' : '') + '" data-go="' + esc(k.go) + '"><span class="nx-kt">' + esc(k.t) + '</span><span class="nx-ki ' + k.c + '">' + ic(k.ic) + '</span><span class="nx-kv">' + esc(k.v) + '</span><span class="nx-kn">' + k.n + '</span></button>'; }).join('') : !ready() ? [1, 2, 3, 4, 5, 6].map(function () { return '<div class="nx-card nx-k" aria-hidden="true"><span class="nx-sk" style="width:70%"></span><span class="nx-ki neu"></span><span class="nx-kv"><span class="nx-sk" style="width:48px;height:28px"></span></span><span class="nx-kn"><span class="nx-sk" style="width:60%"></span></span></div>'; }).join('') : DATA.net ? '<div class="nx-card" style="grid-column:1/-1">' + errorState(DATA.err.counters) + '</div>' : '') + '</div>' +
      (Q.length ? '<section class="nx-sec" aria-labelledby="nxh-q"><div class="nx-sh"><h2 id="nxh-q">إجراءات سريعة</h2></div><div class="nx-card nx-qas">' + Q.map(function (q) { return '<button type="button" class="nx-qa" data-go="' + esc(q.id) + '">' + ic(q.ic) + '<span>' + esc(q.t) + '</span></button>'; }).join('') + '</div></section>' : '') +
      '<section class="nx-sec" aria-labelledby="nxh-d"><div class="nx-sh"><h2 id="nxh-d">الإدارات</h2></div>' + (NE.field ? '<div class="nx-deps">' + ds.map(function (d) { return deptCard(d, pend); }).join('') + '</div>' : NE.fieldError ? '<div class="nx-card">' + errorState(NE.fieldError) + '</div>' : '<div class="nx-deps">' + ds.map(function () { return '<div class="nx-card nx-d" aria-hidden="true">' + skel(3) + '</div>'; }).join('') + '</div>') + '</section>' +
      '<div class="nx-two nx-sec"><section aria-labelledby="nxh-t" style="min-width:0"><div class="nx-sh"><h2 id="nxh-t">معاملات تحتاج إلى إجراء</h2></div><div data-t></div></section>' +
      '<section aria-labelledby="nxh-a"><div class="nx-sh"><h2 id="nxh-a">' + (can('audit.view') ? 'آخر النشاطات' : 'نشاطي الأخير') + '</h2><span class="nx-grow"></span>' + (can('audit.view') ? '<button type="button" class="nx-b gho sm" data-go="r:/audit">السجل الكامل</button>' : '') + '</div><div class="nx-card" data-tl></div></section></div>';
    bindD(pg); tableOr($('[data-t]', pg), 'home', DATA.items, 6, empty('circle-check', 'لا شيء ينتظرك', 'ستظهر هنا الكتب والطلبات التي تحتاج إلى قرارك أو متابعتك.'));
    var ac = can('audit.view') ? DATA.dash && DATA.dash.recentActivity : DATA.activity, e = DATA.err && (DATA.err.dash || DATA.err.activity);
    $('[data-tl]', pg).innerHTML = !ready() ? skel(6) : ac && ac.length ? '<ol class="nx-tl" tabindex="0" aria-label="النشاطات">' + ac.slice(0, 12).map(function (x) { return '<li class="' + (x.outcome && x.outcome !== 'success' ? 'bad' : '') + '"><b>' + esc(x.summary || x.action) + '</b><small>' + (x.userName ? esc(x.userName) + '، ' : '') + esc(ago(x.at)) + '</small></li>'; }).join('') + '</ol>' : e ? errorState(e) : empty('history', 'لا نشاط بعد', '');
  }
  function tableOr(host, id, rows, size, emp) { if (!ready()) host.innerHTML = '<div class="nx-card">' + skel(6) + '</div>'; else if (DATA.net) host.innerHTML = '<div class="nx-card">' + errorState(DATA.err.counters) + '</div>'; else itemTable(host, id, rows || [], emp, size); }
  function pgTasks(pg) {
    var f = fieldItems().filter(function (x) { return x.id === 'f:mytasks'; })[0], ft = ((NE.field && NE.field.tasks) || []).filter(function (t) { return t.status !== 'completed' && t.status !== 'cancelled'; }).length;
    pg.innerHTML = head('كل ما ينتظر إجراءً منك', 'الكتب والطلبات والوارد المسند إليك، الأقرب استحقاقاً أولاً.', f ? '<button type="button" class="nx-b" data-go="f:mytasks">' + ic('hard-hat') + 'مهامي الميدانية' + (ft ? ' <span class="nx-st pending nx-num">' + ft + '</span>' : '') + '</button>' : '') + '<div data-t></div>';
    bindD(pg); tableOr($('[data-t]', pg), 'tasks', DATA.items, 15, empty('circle-check', 'أنجزت كل ما عليك', 'لا معاملات بانتظارك الآن.'));
  }
  function pgApprovals(pg) {
    pg.innerHTML = head('الموافقات المعلقة', 'الكتب الرسمية والطلبات التي وصلت إلى مرحلة اعتمادك.', (corrSub().length ? '<button type="button" class="nx-b" data-go="r:/correspondence/queue">' + ic('mail') + 'اعتمادات الكتب</button>' : '') + (formSub().length ? '<button type="button" class="nx-b" data-go="r:/hr/forms?tab=myappr">' + ic('clipboard-check') + 'اعتمادات الطلبات</button>' : '')) + '<div data-t></div>';
    bindD(pg); tableOr($('[data-t]', pg), 'appr', DATA.items && DATA.items.filter(function (r) { return r.kind === 'appr' || r.kind === 'req'; }), 15, empty('circle-check', 'لا موافقات معلقة', 'عند وصول كتاب أو طلب إلى مرحلتك سيظهر هنا.'));
  }
  function svCard(x) { return '<div class="nx-card nx-sv"><button type="button" class="nx-svm" data-go="' + esc(x.id) + '"><span class="nx-ki">' + ic(x.ic) + '</span><span class="nx-grow">' + esc(x.t) + '</span>' + (x.ext && x.id.charAt(0) === 'u' ? ic('external-link') : '') + '</button>' + star(x.id, x.t) + '</div>'; }
  function pgFav(pg) {
    var L = P.fav.map(destById).filter(Boolean);
    pg.innerHTML = head('صفحاتك المفضلة', 'تظهر أيضاً في القائمة الجانبية تحت «المفضلة».') + (L.length ? '<div class="nx-svs">' + L.map(svCard).join('') + '</div>' : '<div class="nx-card">' + empty('star', 'لا صفحات مفضلة بعد', 'افتح أي صفحة ثم اضغط النجمة بجانب عنوانها لتجدها هنا.') + '</div>'); bindD(pg);
  }
  function pgDept(pg, v) {
    var d = deptOf(v.slice(5)); if (!d) return pg404(pg);
    if (NE.field && !hasDept(d.k)) { pg.innerHTML = '<div class="nx-card">' + empty('lock', 'لا توجد صلاحية', 'هذه الإدارة متاحة لمنتسبيها وللإدارة العليا. راجع مدير النظام إن كنت تحتاج إليها.', '<button type="button" class="nx-b" data-go="v:">العودة إلى لوحة القيادة</button>') + '</div>'; return bindD(pg); }
    var L = NE.field ? deptServices(d) : null, own = d.items.length, base = L && L.filter(function (x) { return d.items.some(function (i) { return svId(i, d) === x.id; }); }), com = L && L.filter(function (x) { return base.indexOf(x) < 0; });
    pg.innerHTML = '<div class="nx-ph"><p>' + esc((DEP[d.k] || [])[1] || '') + '</p></div>' + (!L ? '<div class="nx-card">' + skel(4) + '</div>' : '<div class="nx-svs">' + base.map(svCard).join('') + '</div>' + (com.length ? '<section class="nx-sec"><div class="nx-sh"><h2>خدمات مشتركة</h2></div><div class="nx-svs">' + com.map(svCard).join('') + '</div></section>' : '')) + '<section class="nx-sec"><div class="nx-sh"><h2>معاملات الإدارة التي تنتظرك</h2></div><div data-t></div></section>';
    bindD(pg); tableOr($('[data-t]', pg), 'dept', DATA.items && DATA.items.filter(function (r) { return r.dep === d.k; }), 8, empty('circle-check', 'لا معاملات معلقة لهذه الإدارة', ''));
  }
  function pg404(pg) { pg.innerHTML = '<div class="nx-card">' + empty('search', 'الصفحة غير موجودة', 'ربما تغيّر الرابط.', '<button type="button" class="nx-b" data-go="v:">العودة إلى لوحة القيادة</button>') + '</div>'; bindD(pg); }

  /* ---------- 10) البحث الشامل (Ctrl+K) ---------- */
  function palette() {
    if ($('.nx-cmd')) return; closeMenu(); drawer(false);
    var n = el('<div class="nx-ui nx-ov top no-print"><div class="nx-cmd" role="dialog" aria-modal="true" aria-label="بحث شامل"><div class="nx-cq">' + ic('search') + '<input type="text" role="combobox" aria-expanded="true" aria-controls="nx-cl" aria-autocomplete="list" placeholder="شاشة، كتاب، موظف، أو أمر" aria-label="بحث شامل" autocomplete="off"><kbd>Esc</kbd></div><div class="nx-cl" id="nx-cl" role="listbox"></div></div></div>');
    var close = overlay(n), inp = $('input', n), list = $('.nx-cl', n), all = allDest(), seq = 0, tm = null, remote = [], busy = false, sel = 0, flat = [];
    var cmds = createItems().map(function (x) { return Object.assign({}, x, { t: 'إنشاء: ' + x.t }); }).concat([{ t: 'طباعة الصفحة الحالية', ic: 'printer', kbd: 'Ctrl P', run: function () { window.nePrintPage && window.nePrintPage(); }, no: view() != null || A.panelOpen() }], userItems().filter(function (x) { return x.t && x.t !== T('حسابي', 'My account') && !x.small; }).map(function (x) { return x.t === 'حسب إعداد الجهاز' ? Object.assign({}, x, { t: 'الوضع الليلي حسب إعداد الجهاز', on: 0 }) : x; })).filter(function (x) { return !x.no; });
    cmds.push({ t: 'تشغيل أو إيقاف تقليل الحركة', ic: 'activity', run: function () { P.calm = !P.calm; save(); applyTheme(); } });
    var recent = []; try { recent = JSON.parse(get('ne.nx.recent') || '[]').map(destById).filter(Boolean); } catch (e) {}
    function render() {
      var q = plain(inp.value.trim()), G = [];
      function hit(x) { return plain(x.t + ' ' + (x.g || '')).indexOf(q) >= 0; }
      if (!q) { if (recent.length) G.push(['آخر ما فتحته', recent.slice(0, 5)]); G.push(['الشاشات', all.slice(0, 40)]); G.push(['أوامر', cmds]); }
      else { if (remote.length) G.push(['نتائج السجلات', remote]); G.push(['الشاشات', all.filter(hit).sort(function (a, b) { return (plain(b.t).indexOf(q) >= 0) - (plain(a.t).indexOf(q) >= 0); }).slice(0, 12)]); G.push(['أوامر', cmds.filter(hit)]); }
      G = G.filter(function (g) { return g[1].length; }); flat = []; sel = Math.min(sel, 1e3);
      list.innerHTML = G.map(function (g) { return '<div class="nx-ct">' + g[0] + '</div>' + g[1].map(function (x) { var i = flat.push(x) - 1; return '<button type="button" tabindex="-1" class="nx-mi" role="option" id="nxo' + i + '" data-i="' + i + '">' + ic(x.ic) + '<span class="nx-grow">' + esc(x.t) + '</span>' + (x.g ? '<small>' + esc(x.g) + '</small>' : '') + (x.kbd ? '<kbd>' + x.kbd + '</kbd>' : '') + '</button>'; }).join(''); }).join('') || (busy ? skel(4) : empty('search', 'لا نتائج', 'جرّب جزءاً من رقم الكتاب أو الموضوع أو اسم الشاشة.'));
      mark();
    }
    function mark() { sel = Math.max(0, Math.min(sel, flat.length - 1)); $$('.nx-mi', list).forEach(function (b, i) { b.setAttribute('aria-selected', i === sel); if (i === sel) b.scrollIntoView({ block: 'nearest' }); }); inp.setAttribute('aria-activedescendant', flat.length ? 'nxo' + sel : ''); }
    function pick(i) { var x = flat[i]; if (!x) return; close(); if (x.run) guard(x.run); else open(x); }
    inp.oninput = function () {
      sel = 0; clearTimeout(tm); var q = inp.value.trim(), my = ++seq; if (q.length < 2) { remote = []; busy = false; return render(); } busy = true; render();
      tm = setTimeout(function () {
        Promise.all([soft(api('/api/search?q=' + encodeURIComponent(q))), can('correspondence.view') ? soft(api('/api/correspondence?view=register&pageSize=6&q=' + encodeURIComponent(q))) : {}, can('archive.view') ? soft(api('/api/archive?pageSize=5&q=' + encodeURIComponent(q))) : {}]).then(function (R) {
          if (my !== seq) return; busy = false; var L = [], seen = {};
          function add(x) { if (!seen[x.id]) { seen[x.id] = 1; L.push(x); } }
          ((R[1].v && R[1].v.items) || []).forEach(function (x) { add({ id: 'r:/correspondence/letter/' + x.id, t: (x.number ? x.number + '، ' : '') + x.subject, g: 'كتاب', ic: 'mail' }); });
          (Array.isArray(R[0].v) ? R[0].v : []).forEach(function (x) { add({ id: 'r:' + x.route, t: x.title, g: x.subtitle || '', ic: x.type === 'user' ? 'user-round' : x.type === 'org_unit' ? 'network' : 'file-text' }); });
          ((R[2].v && R[2].v.items) || []).forEach(function (x) { add({ id: 'r:/archive?q=' + encodeURIComponent(x.title || x.number || q), t: x.title || x.subject || x.number, g: 'الأرشيف', ic: 'archive' }); });
          remote = L; render();
        });
      }, 220);
    };
    inp.onkeydown = function (ev) { if (ev.key === 'ArrowDown') { ev.preventDefault(); sel++; mark(); } else if (ev.key === 'ArrowUp') { ev.preventDefault(); sel--; mark(); } else if (ev.key === 'Enter') { ev.preventDefault(); pick(sel); } };
    list.onclick = function (ev) { var b = ev.target.closest('[data-i]'); if (b) pick(+b.dataset.i); };
    render(); inp.focus();
  }

  /* ---------- 11) NotificationPanel ---------- */
  function bells() { return window.neBell && window.neBell.list ? window.neBell.list() : []; }
  function unread() { return bells().filter(function (x) { return !x.read; }).length + (DATA.notify ? DATA.notify.count : 0); }
  var ntab = 'all';
  function notifyPanel() {
    if ($('.nx-dr')) return; closeMenu(); drawer(false);
    var n = el('<div class="nx-ui nx-dr no-print" role="dialog" aria-modal="true" aria-label="الإشعارات"><header><h2>الإشعارات</h2><button type="button" class="nx-b gho sm" data-k="all">تحديد الكل كمقروء</button><button type="button" class="nx-ib" data-k="x" aria-label="إغلاق">' + ic('x') + '</button></header><div class="nx-tabs" role="tablist"></div><div class="nx-db"></div><footer></footer></div>');
    var close = overlay(n, function () { NE.nxNotify = null; });
    function d() {
      var W = (DATA.notify && DATA.notify.waiting) || [], D = (DATA.notify && DATA.notify.decided) || [], B = bells(), un = B.filter(function (x) { return !x.read; }).length;
      if (ntab === 'all' && !un && W.length && !d.once) ntab = 'wait'; d.once = 1;
      $('.nx-tabs', n).innerHTML = [['all', 'التبليغات', un], ['wait', 'بانتظار اعتمادك', W.length], ['dec', 'قرارات طلباتك', D.length]].map(function (t) { return '<button type="button" role="tab" aria-selected="' + (ntab === t[0]) + '" data-tab="' + t[0] + '">' + t[1] + (t[2] ? ' <span class="nx-num">(' + t[2] + ')</span>' : '') + '</button>'; }).join('');
      $('.nx-db', n).innerHTML = ntab === 'all' ? (B.length ? B.map(function (x) { return '<button type="button" class="nx-nt' + (x.read ? '' : ' un') + '" data-b="' + esc(x.id) + '"><b>' + (x.priority === 'high' ? '<span class="nx-st no">مهم</span> ' : '') + esc(x.title) + '</b>' + (x.body ? '<p>' + esc(x.body) + '</p>' : '') + '<small>' + esc([x.from, x.fromUnit, ago(x.createdAt)].filter(Boolean).join('، ')) + '</small></button>'; }).join('') : empty('bell', 'لا تبليغات', 'ستصلك هنا تبليغات الإدارة وإشعارات الميدان والمكتب.'))
        : ntab === 'wait' ? (W.length ? W.map(function (x) { return '<button type="button" class="nx-nt un" data-w="' + esc(x.id) + '"><b>' + esc(x.title) + '</b><p>' + esc(x.number || '') + (x.emp ? '، ' + esc(x.emp) : '') + '</p><small>المرحلة: ' + esc(x.stage || '—') + '، منذ ' + (x.hours < 24 ? cnt(x.hours || 1, 'ساعة', 'ساعتين', 'ساعات', 'ساعة') : cnt(Math.floor(x.hours / 24), 'يوم', 'يومين', 'أيام', 'يوماً')) + '</small></button>'; }).join('') : empty('circle-check', 'لا طلبات بانتظارك', ''))
          : (D.length ? D.map(function (x) { var s = { approved: ['موافق عليه', 'ok'], rejected: ['مرفوض', 'no'], returned: ['معاد للتعديل', 'pending'] }[x.status] || [x.status, '']; return '<button type="button" class="nx-nt" data-q="1"><b>' + esc(x.title) + '</b><small><bdi dir="ltr">' + esc(x.number || '') + '</bdi></small> ' + badge(s) + '</button>'; }).join('') : empty('clipboard-list', 'لا قرارات جديدة على طلباتك', ''));
      var o = A.org(); $('footer', n).innerHTML = o && o.notice ? '<button type="button" class="nx-b" data-k="send">' + ic('megaphone') + 'إرسال إشعار للموظفين</button>' : ''; $('footer', n).style.display = o && o.notice ? '' : 'none';
    }
    n.addEventListener('click', function (ev) {
      var b = ev.target.closest('button'); if (!b) return; var k = b.dataset;
      if (k.k === 'x') close(); else if (k.k === 'all') { window.neBell.mark(bells().filter(function (x) { return !x.read; }).map(function (x) { return x.id; })); d(); drawTop(); toast('حُدِّدت التبليغات كمقروءة', 'ok'); }
      else if (k.k === 'send') { close(); guard(function () { A.openPanel('office', 'notices', 'إرسال إشعار / تبليغ'); }); } else if (k.tab) { ntab = k.tab; d(); $('[data-tab="' + ntab + '"]', n).focus(); }
      else if (k.b) { b.classList.toggle('x'); b.classList.remove('un'); window.neBell.mark([k.b]); draw(); } else if (k.w) { close(); var x = DATA.items.filter(function (r) { return r.key === 'n' + k.w; })[0]; if (x) openItem(x); } else if (k.q) { close(); open({ id: 'r:/hr/forms?tab=myreq' }); }
    });
    NE.nxNotify = d; d(); $('[data-k="x"]', n).focus(); if (window.neBell) window.neBell.poll(); load(true).then(function () { if (NE.nxNotify) d(); });
  }
  NE.openNotify = notifyPanel;
  NE.onBell = function () { if (built) { drawTop(); drawSide(); if (NE.nxNotify) NE.nxNotify(); } };

  /* ---------- 12) النموذج غير المحفوظ ومنع تكرار الإرسال ---------- */
  var dirty = null, sentAt = 0;
  function hrDoc() { try { var f = $('.ne-hr-frame iframe'); return f && f.contentDocument; } catch (e) { return null; } }
  function isDirty() {
    if (!dirty) return false;
    if (dirty === 'corr') return /^#\/correspondence\/(new|letter\/[^/]+\/edit)/.test(location.hash) && Date.now() - sentAt > 4000;
    var d = hrDoc(); return !!(d && d.getElementById('modalBackdrop')) && Date.now() - sentAt > 4000;
  }
  function guard(fn) {
    if (!isDirty()) { return fn(); }
    confirmDlg({ title: 'لديك تغييرات غير محفوظة', text: dirty === 'corr' ? 'إن غادرت الآن قد تفقد ما كتبته في هذا الكتاب. يمكنك البقاء والضغط على «حفظ مسودة».' : 'إن غادرت الآن ستفقد ما أدخلته في الاستمارة. يمكنك البقاء والضغط على «حفظ كمسودة».', ok: 'المغادرة دون حفظ', cancel: 'البقاء في الصفحة', danger: true }).then(function (y) { if (y) { dirty = null; fn(); } });
  }
  document.addEventListener('input', function (ev) { if (ev.isTrusted && ev.target.closest && ev.target.closest('#root main') && /^#\/correspondence\/(new|letter\/[^/]+\/edit)/.test(location.hash)) dirty = 'corr'; }, true);
  document.addEventListener('click', function (ev) {
    var a = ev.target.closest && ev.target.closest('#root main a[href^="#/"]'); // تبويبات المراسلات أثناء كتابة كتاب
    if (a && isDirty()) { ev.preventDefault(); ev.stopImmediatePropagation(); var h = a.getAttribute('href'); guard(function () { location.hash = h; }); return; }
    var b = ev.target.closest && ev.target.closest('#root main button'); if (b && /^(حفظ|إرسال|اعتماد|تسجيل)/.test(b.textContent.trim())) { if (Date.now() - sentAt < 900) { ev.preventDefault(); ev.stopImmediatePropagation(); return; } sentAt = Date.now(); }
  }, true);
  window.addEventListener('beforeunload', function (ev) { if (isDirty()) { ev.preventDefault(); ev.returnValue = ''; } });

  /* ---------- 13) المظهر: تطبيق الهوية على شاشات ERP والوضع الليلي ----------
     شيفرة ERP مترجمة وألوانها مكتوبة في ملفاتها، فتُقرأ قواعد الأنماط المحمّلة ويُشتق منها ملف ألوان واحد:
     نهاراً: استبدال ألوان محددة برموز نظام التصميم. ليلاً: تحويل كل لون بحسب دوره (خلفية، نص، حد).
     ملفا erp-ui.css (رموزهما جاهزة) وقواعد الطباعة لا تُمسّ. */
  var LIGHT = { '194239': '103d34', '174138': '103d34', '0f3d2e': '103d34', '1a4a3d': '103d34', '12322b': '0c2f28', '0d2620': '0a2821', '2a6b57': '16865c', '1f5246': '0c2f28', '215646': '0f6b49', '30cc61': '22c55e', '1e9a48': '16865c', '22a74e': '16865c', 'f5f8f6': 'f5f7fa', 'f3f7f4': 'f5f7fa', 'f2f5f1': 'f5f7fa', '14231f': '172b35', '10261f': '172b35', '0b211c': '172b35', '33433d': '334155', '5f6f69': '526074', '5c6f68': '526074', '6b7c75': '526074', '6b7c76': '526074', '6b6f76': '526074', '4b6159': '526074', '8a9a94': '5d6c82', '8a9c95': '5d6c82', '7a8a83': '5d6c82', '9aa9a3': '5d6c82', 'd6453d': 'c4342c', 'e2eae6': 'e2e8f0', 'dde8e2': 'e2e8f0', 'dfe8e2': 'e2e8f0', 'dfe8e3': 'e2e8f0', 'e3ebe6': 'e2e8f0', 'e9f1ed': 'edf1f6', 'd9e2db': 'e2e8f0' };
  // ألوان نص أصلية تباينها دون 4.5:1 على خلفيتها
  var LTEXT = { '1c8441': '12733a', 'd97706': '9a5b05', 'e0951b': '92600a', 'b7791f': '8f5c0c', 'ef4444': 'dc2626', '1f9d55': '15803d', '2b7fd0': '1d65b0', '0e8f8a': '0b716d', '30cc61': '12733a', '1e9a48': '12733a', '22a74e': '12733a' };
  /* ألوان باستيل (2026-12-22): لون صريح واحد للقائمة الجانبية، ودرجة أعمق منه للأزرار بتباين 4.5:1 مع الأبيض.
     تُضاف إلى نافذة «ألوان الواجهة وحجم الخط» الأصلية، وتُحفظ مع تفضيلات المستخدم. ألوان الحالات (أخضر/أحمر/برتقالي) لا تتبدل. */
  var PALS = {
    mint: ['نعناعي', 158, .48, .82], pistachio: ['فستقي', 92, .44, .80], sky: ['سماوي', 200, .70, .84], blue: ['أزرق هادئ', 224, .72, .87],
    lavender: ['خزامي', 264, .62, .88], rose: ['وردي', 340, .72, .88], coral: ['مرجاني', 8, .78, .86], apricot: ['مشمشي', 28, .86, .83], butter: ['أصفر زبدي', 47, .82, .80]
  };
  function lum(c) { var f = c.map(function (v) { v /= 255; return v <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); }); return .2126 * f[0] + .7152 * f[1] + .0722 * f[2]; }
  function rgbS(c) { return 'rgb(' + c.join(' ') + ')'; }
  function deep(h, s, need) { var l = .5, c; do { l -= .01; c = unhsl(h, s, l); } while (1.05 / (lum(c) + .05) < need && l > .1); return c; }
  function pal() { var p = PALS[P.pal]; if (!p) return null; return { h: p[1], side: unhsl(p[1], p[2], p[3]), pri: deep(p[1], .5, 5.6), pri2: deep(p[1], .5, 7.5), ink: unhsl(p[1], .38, .17), mut: deep(p[1], .32, 7.4) }; }
  function palCss(dark) {
    var p = pal(); if (!p) return ''; var h = p.h, u = function (s, l) { return rgbS(unhsl(h, s, l)); };
    return 'html[data-nx-pal]:root{' + (dark ? '--nx-primary:' + rgbS(p.pri) + ';--nx-primary-2:' + rgbS(p.pri2) + ';--nx-secondary:' + u(.45, .62) + ';--nx-brand-t:' + u(.3, .19) + ';--nx-brand-x:' + u(.6, .8) + ';--nx-side:' + u(.28, .13) + ';--nx-side-text:' + u(.3, .86) + ';--nx-side-mut:' + u(.2, .66) + ';--nx-side-sub:' + u(.24, .78) + ';--nx-side-on:' + u(.3, .24) + ';--nx-side-acc:' + u(.7, .76)
      : '--nx-primary:' + rgbS(p.pri) + ';--nx-primary-2:' + rgbS(p.pri2) + ';--nx-secondary:' + rgbS(p.pri) + ';--nx-brand-t:' + u(.6, .93) + ';--nx-brand-x:' + rgbS(p.pri2) + ';--nx-side:' + rgbS(p.side) + ';--nx-side-text:' + rgbS(p.ink) + ';--nx-side-mut:' + rgbS(p.mut) + ';--nx-side-sub:' + rgbS(p.ink) + ';--nx-side-strong:' + u(.45, .11) + ';--nx-side-hover:rgba(255,255,255,.4);--nx-side-on:rgba(255,255,255,.72);--nx-side-line:' + 'rgba(0,0,0,.13);--nx-side-acc:' + rgbS(p.pri) + ';--nx-side-badge:' + rgbS(p.pri) + ';--nx-side-badge-x:#fff') + '}';
  }
  // ألوان الهوية الخضراء في شاشات ERP ← لون الباستيل؛ أخضر الحالات (درجته بين 95 و148) يبقى
  function palOf(rgb, role, dark) {
    var p = pal(); if (!p) return rgb; var c = hsl(rgb[0], rgb[1], rgb[2]), brand = c[0] >= 148 && c[0] <= 185 && c[3] > .02 || (c[0] > 95 && c[0] <= 185 && c[3] > .005 && c[3] < .06); if (!brand) return rgb;
    if (role === 'bg' && c[2] < .42) return c[2] < .13 ? p.pri2 : p.pri; if (role === 'text') return c[2] < .24 ? p.ink : c[2] < .5 ? p.pri : unhsl(p.h, Math.min(c[1], .5), c[2]);
    return unhsl(p.h, Math.min(c[1], .6), c[2]);
  }
  function applyPal() { var s = document.getElementById('nx-pal'), t = palCss(isDark()); if (!s) { s = document.createElement('style'); s.id = 'nx-pal'; document.head.appendChild(s); } if (s.textContent !== t) s.textContent = t; H.toggleAttribute('data-nx-pal', !!t); }
  // نافذة «تخصيص الواجهة» الأصلية: مجموعة ألوان إضافية فيها
  var openCz = window.neOpenCustomize;
  if (openCz) window.neOpenCustomize = function () {
    var r = openCz.apply(this, arguments), box = document.getElementById('neCz'), pend = PALS[P.pal] ? P.pal : null; if (!box) return r; var bd = $('.bd', box);
    function add() {
      if ($('.nx-pals', bd)) return; var row = $('.row', bd), g = $('[data-theme="green"]', bd); if (!row) return; if (pend && g) g.classList.remove('on');
      row.insertAdjacentHTML('afterend', '<h4 class="nx-pals">ألوان باستيل</h4><div class="row">' + Object.keys(PALS).map(function (k) { var p = PALS[k]; return '<button type="button" class="th' + (pend === k ? ' on' : '') + '" data-pal="' + k + '" aria-pressed="' + (pend === k) + '"><i style="background:' + rgbS(unhsl(p[1], p[2], p[3])) + '"></i><i style="background:' + rgbS(deep(p[1], .5, 5.6)) + '"></i>' + p[0] + '</button>'; }).join('') + '</div>');
    }
    new MutationObserver(add).observe(bd, { childList: true }); add();
    box.addEventListener('click', function (ev) { // قبل مستمعي النافذة الأصلية
      var b = ev.target.closest('button'); if (!b) return;
      if (b.dataset.pal) { ev.stopPropagation(); ev.preventDefault(); var g = $('[data-theme="green"]', bd); add.self = 1; g.click(); add.self = 0; pend = b.dataset.pal; var old = $('.nx-pals', bd); if (old) { old.nextElementSibling.remove(); old.remove(); } add(); var n = $('[data-pal="' + pend + '"]', bd); if (n) n.focus(); }
      else if (b.dataset.theme && !add.self) pend = null;
      else if (b.hasAttribute('data-reset')) { pend = null; P.pal = null; later(); }
      else if (b.hasAttribute('data-save')) { P.pal = pend; later(); }
    }, true);
    function later() { set('ne.nx', JSON.stringify(P)); applyTheme(); sideSig = topSig = ''; draw(); clearTimeout(saveT); saveT = setTimeout(push, 3000); } // بعد حفظ ERP لتفضيلاته
    return r;
  };
  function hx(n) { return ('0' + Math.round(n).toString(16)).slice(-2); }
  function hsl(r, g, b) { r /= 255; g /= 255; b /= 255; var M = Math.max(r, g, b), m = Math.min(r, g, b), d = M - m, l = (M + m) / 2, s = d ? d / (1 - Math.abs(2 * l - 1)) : 0, h = !d ? 0 : M === r ? ((g - b) / d + 6) % 6 : M === g ? (b - r) / d + 2 : (r - g) / d + 4; return [h * 60, s, l, d]; }
  function unhsl(h, s, l) { var c = (1 - Math.abs(2 * l - 1)) * s, x = c * (1 - Math.abs(h / 60 % 2 - 1)), m = l - c / 2, a = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x]; return a.map(function (v) { return Math.round((v + m) * 255); }); }
  function darkOf(rgb, role) {
    var c = hsl(rgb[0], rgb[1], rgb[2]), h = c[0], s = c[1], l = c[2], neu = c[3] < .085;
    if (role === 'text') { if (l > .78) return rgb; if (neu || (l < .24 && c[3] < .2)) return l < .36 ? [230, 238, 241] : [163, 180, 189]; return unhsl(h, Math.min(s, .72), Math.max(l, .72)); }
    if (role === 'line') { if (l > .6) return neu || c[3] < .1 ? [42, 62, 71] : unhsl(h, Math.min(s, .4), .34); return l < .3 ? unhsl(h, Math.min(s, .5), .42) : rgb; }
    if (l > .985) return [21, 36, 43]; if (l > .955 && neu) return rgb[0] === 245 || rgb[0] === 243 || rgb[0] === 242 ? [14, 26, 31] : [27, 45, 53];
    if (l > .82) return neu || (h > 95 && h < 185 && c[3] < .09) ? [30, 48, 56] : unhsl(h, Math.min(s, .42), .19);
    if (s > .45 && l > .38) return unhsl(h, Math.min(s, .65), h > 45 && h < 110 ? .24 : .3); // زر ملوّن: النص فوقه يصير فاتحاً
    if (l > .62) return neu ? [59, 82, 93] : rgb; if (l < .22) return c[3] < .02 ? rgb : h > 95 && h < 185 ? [27, 106, 80] : unhsl(h, Math.min(s, .5), .28); return rgb;
  }
  var CRE = /#[0-9a-fA-F]{3,8}\b|rgba?\((?:[^()]|\([^()]*\))*\)|\b(?:white|black)\b/g;
  function conv(val, role, dark) {
    return val.replace(CRE, function (m) {
      var rgb, tail = '', q;
      if (m === 'white' || m === 'black') rgb = m === 'white' ? [255, 255, 255] : [0, 0, 0];
      else if (m.charAt(0) === '#') { var x = m.slice(1); if (x.length === 3 || x.length === 4) x = x.replace(/./g, '$&$&'); if (x.length !== 6 && x.length !== 8) return m; rgb = [0, 2, 4].map(function (i) { return parseInt(x.substr(i, 2), 16); }); if (x.length === 8) tail = ' / ' + (parseInt(x.slice(6), 16) / 255).toFixed(3); }
      else { q = /rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)\s*(?:[,/]\s*(.+))?\)$/.exec(m); if (!q) return m; rgb = [+q[1], +q[2], +q[3]]; if (q[4]) tail = ' / ' + q[4]; }
      var al = tail && parseFloat(tail.replace(/^ \/ /, '')), out = dark && role === 'bg' && al < .9 && rgb[0] + rgb[1] + rgb[2] < 200 ? rgb : dark ? darkOf(rgb, role) : (function () { if (role === 'none') return rgb; var k0 = hx(rgb[0]) + hx(rgb[1]) + hx(rgb[2]), k = (role === 'text' && LTEXT[k0]) || LIGHT[k0]; return k ? [0, 2, 4].map(function (i) { return parseInt(k.substr(i, 2), 16); }) : rgb; })();
      if (role !== 'none') out = palOf(out, role, dark);
      return 'rgb(' + out.join(' ') + tail + ')';
    });
  }
  function roleOf(p) { if (/^(background|background-color|background-image|--tw-gradient)/.test(p)) return 'bg'; if (/^(color|fill|stroke|caret-color|-webkit-text-fill-color|text-decoration)/.test(p)) return 'text'; if (/^(border|outline|column-rule)/.test(p)) return 'line'; if (p.slice(0, 2) === '--' && p.slice(0, 5) !== '--tw-' && p.slice(0, 4) !== '--nx') return /^--c$|red$|-[6-9]00$|ink|text|mut|fg|dk|font|accent|teal|sun$|gr/.test(p) && !/soft|tint|bg/.test(p) ? 'text' : /line|border/.test(p) ? 'line' : 'bg'; return null; }
  function decls(css) { var L = [], d = 0, s = 0, i, q = null; for (i = 0; i <= css.length; i++) { var c = css[i]; if (q) { if (c === q) q = null; continue; } if (c === '"' || c === "'") q = c; else if (c === '(') d++; else if (c === ')') d--; else if ((c === ';' && !d) || i === css.length) { var x = css.slice(s, i), k = x.indexOf(':'); if (k > 0) L.push([x.slice(0, k).trim(), x.slice(k + 1).trim()]); s = i + 1; } } return L; }
  function vars(doc) { var V = {}; try { var cs = doc.styleSheets; [].forEach.call(cs, function (s) { if (skip(s)) return; try { [].forEach.call(s.cssRules, function (r) { if (r.selectorText && /(^|,)\s*:root/.test(r.selectorText) && !/dark/.test(r.selectorText)) decls(r.style.cssText).forEach(function (d) { if (d[0].slice(0, 2) === '--') V[d[0]] = d[1]; }); }); } catch (e) {} }); } catch (e) {} return V; }
  function skip(s) { var o = s.ownerNode; if (s.disabled || !o) return true; if (o.id === 'nx-skin' || o.id === 'nx-pal' || o.id === 'ne-font') return true; if (s.__nx == null) { try { s.__nx = [].some.call(s.cssRules, function (r) { return r.selectorText === ':root' && r.style.getPropertyValue('--nx-mark'); }) ? 1 : 0; } catch (e) { s.__nx = 1; } } return s.__nx === 1 || s.media.mediaText === 'print'; }
  function res(v, V, n) { return n > 5 ? v : v.replace(/var\((--[\w-]+)(?:\s*,\s*((?:[^()]|\([^()]*\))*))?\)/g, function (m, k, f) { return k.slice(0, 5) === '--tw-' || k.slice(0, 4) === '--nx' ? m : V[k] != null ? res(V[k], V, (n || 0) + 1) : f ? 'var(' + k + ',' + res(f, V, (n || 0) + 1) + ')' : m; }); }
  function derive(doc, dark) {
    var V = vars(doc), out = [];
    function walk(rules) {
      var o = '';
      [].forEach.call(rules, function (r) {
        if (r.type === 4) { if (/print/.test(r.conditionText || r.media.mediaText)) return; var i = walk(r.cssRules); if (i) o += '@media ' + (r.conditionText || r.media.mediaText) + '{' + i + '}'; return; }
        if (r.type === 12) { var j = walk(r.cssRules); if (j) o += '@supports ' + r.conditionText + '{' + j + '}'; return; }
        if (!r.style || !r.selectorText || /data-theme="?dark|prefers-color|#ne-pv|\.ne-esd canvas|\.ne-rte-tb \.sw/.test(r.selectorText)) return;
        var b = ''; decls(r.style.cssText).forEach(function (d) {
          var role = roleOf(d[0]); if (!role) return; var pr = /\s*!important$/.test(d[1]), v = d[1].replace(/\s*!important$/, ''), w = res(v, V, 0);
          if (!CRE.test(w)) { CRE.lastIndex = 0; return; } CRE.lastIndex = 0; if (/url\(/.test(w) && w.length > 400) return; b += d[0] + ':' + conv(w, role, dark) + (pr ? '!important' : '') + ';';
        });
        if (b) o += r.selectorText + '{' + b + '}';
      }); return o;
    }
    [].forEach.call(doc.styleSheets, function (s) { if (skip(s)) return; try { out.push(walk(s.cssRules)); } catch (e) {} });
    return '@media screen{' + out.join('') + '}';
  }
  function frameCss(dark, main_) { // إصلاحات بسيطة داخل الإطارات (الاستمارات، المكتب، الميدان)
    return (main_ ? '' : '.ne-ph h1,.ne-ph .hx-crumb,.ne-ph-ic,.ne-ph .ne-back{display:none!important}.ne-ph{margin-bottom:12px!important;min-height:40px;align-items:center!important}.ne-ph p{margin:0!important;font-size:14.5px}.ne-ph-t{flex:1 1 280px;min-width:0}' +
      '@font-face{font-family:"NE Latin";font-weight:100 900;font-display:swap;src:url("/app/ui-fonts/inter-latin.woff2") format("woff2");unicode-range:U+0020-007E,U+00A0-00FF,U+2010-2027,U+2030-2044,U+20AC}' +
      '#fxSearch,.section-actions input,.section-actions select{height:40px;padding:0 12px;border:1px solid ' + (dark ? '#3B525D' : '#CBD5E1') + ';border-radius:10px;font:inherit;font-size:14px;min-width:220px;background:' + (dark ? '#1B2D35' : '#fff') + ';color:inherit}' +
      '.btn-accent,.ne-tabs a.on{background-image:none!important;background-color:' + (getComputedStyle(H).getPropertyValue('--nx-primary').trim() || '#103D34') + '!important;color:#fff!important}.fx-card,.card,.kpi{border-radius:16px}.btn,.ne-btn{border-radius:10px}.modal{border-radius:20px}.modal::before{display:none}' +
      '.table-wrap{max-height:calc(100vh - 160px);overflow:auto}.table-wrap thead th{position:sticky;top:0;z-index:2}th[data-nxs]{cursor:pointer}th[data-nxs]:focus-visible,button:focus-visible,a:focus-visible,.ne-tabs a:focus-visible{outline:2px solid ' + (dark ? '#7DA6FF' : '#2563EB') + ';outline-offset:2px}th[aria-sort]::after{content:"\\2191";margin-inline-start:6px}th[aria-sort="descending"]::after{content:"\\2193"}' +
      '@media (max-width:900px){.ne-tabs{flex-wrap:nowrap!important;overflow-x:auto;scrollbar-width:none}.ne-tabs a{flex:none}.ne-ph-a [data-act=openCmdk] kbd{display:none}}@media (prefers-reduced-motion:reduce){*,*::before,*::after{animation-duration:1ms!important;transition-duration:1ms!important}}') +
      (P.calm ? '*,*::before,*::after{animation-duration:1ms!important;transition-duration:1ms!important}' : '') +
      (dark ? 'html{color-scheme:dark!important}input,select,textarea{color-scheme:dark}' + (main_ ? '' : 'body{color:#E6EEF1}input:not([type=checkbox]):not([type=radio]),select,textarea{background-color:#1B2D35;color:#E6EEF1;border-color:#3B525D}') : '');
  }
  // ne-custom.js يعطّل ملفات التنسيق عند اختيار لون آخر؛ وعند إعادة تفعيلها يتركها Chrome بلا محتوى (sheet = null) فتسقط الصفحة بلا تنسيق
  function heal(doc, isMain) {
    // مع لون نظامي غير الأخضر يستبدل ne-custom.js الملفات بنسخ ملوّنة بعد لحظات، فلا نتدخل
    var th; try { th = JSON.parse(get('ne-ui-prefs') || '{}').theme; } catch (e) {} if (th && th !== 'green') return;
    [].forEach.call(doc.querySelectorAll('link[rel="stylesheet"]'), function (l) {
      if (l.sheet) { l.__nxok = 1; return; } if (!l.__nxok || l.disabled) return;
      var n = l.cloneNode(); n.disabled = false; n.addEventListener('load', function () { n.__nxok = 1; skinDoc(doc, isMain); }); l.replaceWith(n);
    });
  }
  function skinDoc(doc, isMain) {
    if (!doc || !doc.head) return; heal(doc, isMain); var dark = isDark(), s = doc.getElementById('nx-skin');
    if (!s) { s = doc.createElement('style'); s.id = 'nx-skin'; }
    doc.documentElement.setAttribute('data-nx-theme', dark ? 'dark' : 'light');
    s.textContent = derive(doc, dark) + frameCss(dark, isMain); s.removeAttribute('data-ne-orig'); if (doc.documentElement.lastElementChild !== s) doc.documentElement.appendChild(s); // بعد body: ليسبق أنماط النوافذ المكتوبة داخلها
    inline(doc.body, dark); watchDoc(doc, isMain);
  }
  // الألوان المكتوبة داخل العناصر (style="…") في الوضع الليلي؛ يُحفظ الأصل ليُعاد نهاراً
  function inline1(e, dark) {
    if (!e.getAttribute || (e.closest && e.closest('.nx-ui,[contenteditable="true"],.ne-rte-tb,#ne-pv,.ne-pvbar,#neCz .th'))) return;
    var st = e.getAttribute('style'), key = (dark ? 'd' : 'l') + (P.pal || '') + '|';
    if (st && e.getAttribute('data-nx-now') === key + st) return;
    if (e.hasAttribute('data-nx-st')) { if ((e.getAttribute('data-nx-now') || '').replace(/^\w+\|/, '') === st) st = e.getAttribute('data-nx-st'); e.removeAttribute('data-nx-st'); e.removeAttribute('data-nx-now'); if (st !== e.getAttribute('style')) e.setAttribute('style', st); }
    if (st && /#[0-9a-f]{3}|rgb|white|black/i.test(st)) {
      var hit = false, n = decls(st).map(function (d) { var r = roleOf(d[0]); if (!r) return d[0] + ':' + d[1]; var c = conv(d[1], r, dark); if (c !== conv(d[1], 'none', false)) hit = true; return d[0] + ':' + c; }).join(';');
      if (hit) { e.setAttribute('data-nx-st', st); e.setAttribute('style', n); e.setAttribute('data-nx-now', key + e.getAttribute('style')); }
    }
  }
  function inline(root, dark) { if (!root || !root.querySelectorAll) return; inline1(root, dark); [].forEach.call(root.querySelectorAll('[style]'), function (e) { inline1(e, dark); }); }
  function watchDoc(doc, isMain) {
    if (doc.__nxw) return; doc.__nxw = 1; var W = doc.defaultView, t = null;
    new W.MutationObserver(function (ms) { if (ms.some(function (m) { return [].some.call(m.addedNodes, function (n) { return n.id !== 'nx-skin' && n.id !== 'nx-pal' && (n.tagName === 'STYLE' || n.tagName === 'LINK'); }); })) { clearTimeout(t); t = setTimeout(function () { skinDoc(doc, isMain); }, 80); } }).observe(doc.head, { childList: true });
    if (doc.body) new W.MutationObserver(function (ms) { var dk = isDark();
      // نوافذ تحمل وسم style داخلها (مثل «تخصيص الواجهة»)
      if (ms.some(function (m) { return [].some.call(m.addedNodes, function (n) { return n.nodeType === 1 && (n.tagName === 'STYLE' || n.querySelector('style')); }); })) { clearTimeout(t); t = setTimeout(function () { skinDoc(doc, isMain); }, 0); }
      ms.forEach(function (m) { if (m.type === 'attributes') inline1(m.target, dk); else [].forEach.call(m.addedNodes, function (n) { if (n.nodeType === 1) inline(n, dk); }); }); }).observe(doc.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['style'] });
    [].forEach.call(doc.querySelectorAll('link[rel="stylesheet"]'), function (l) { l.addEventListener('load', function () { clearTimeout(t); t = setTimeout(function () { skinDoc(doc, isMain); }, 80); }); });
  }
  function isDark() { return P.theme === 'dark' || (P.theme === 'auto' && window.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches); }
  function setTheme(v) { P.theme = v; save(); applyTheme(); topSig = ''; draw(); }
  function applyTheme() { var d = isDark(); H.setAttribute('data-nx-theme', d ? 'dark' : 'light'); applyPal(); skinAll(); var m = $('meta[name="theme-color"]'); if (m) m.content = d ? '#0B211C' : pal() ? rgbS(pal().side) : '#103D34'; }
  function skinAll() { skinDoc(document, true); $$('iframe').forEach(function (f) { frameIn(f, true); }); }
  new MutationObserver(function () { heal(document, true); }).observe(H, { subtree: true, attributes: true, attributeFilter: ['data-ne-off'] });
  try { matchMedia('(prefers-color-scheme: dark)').addEventListener('change', function () { if (P.theme === 'auto') { applyTheme(); topSig = ''; draw(); } }); } catch (e) {}
  window.addEventListener('ne-prefs', function () { heal(document, true); setTimeout(skinAll, 1500); setTimeout(function () { sideSig = ''; applyPal(); skinAll(); draw(); paint(); }, 400); });

  /* ---------- 14) الإطارات الداخلية: الاستمارات والموارد البشرية والمكتب والميدان ---------- */
  function frameIn(f, again) {
    if (f.id === 'ne-pvf' || f.closest('#ne-pv')) return; var w, d; try { w = f.contentWindow; d = f.contentDocument; } catch (e) { return; } if (!d || !d.body || d.URL === 'about:blank' || d.readyState === 'loading') return;
    if (/\/app\/tools\/(survey|execution|verify)\.html/.test(d.URL)) return; // أوراق تقارير تُصدَّر PDF من الصفحة نفسها: تبقى بألوانها
    if (d.__nx && !again) return; var first = !d.__nx; d.__nx = 1; skinDoc(d, false);
    [].forEach.call(d.querySelectorAll('iframe'), function (g) { if (!g.__nxl) { g.__nxl = 1; g.addEventListener('load', function () { frameIn(g); }); } frameIn(g, again); });
    if (!first) return;
    var sk = f.parentNode.querySelector('.nx-fsk'); if (sk) setTimeout(function () { sk.remove(); }, 120);
    d.addEventListener('keydown', function (ev) {
      if ((ev.ctrlKey || ev.metaKey) && /^(k|ن)$/i.test(ev.key)) { ev.preventDefault(); ev.stopImmediatePropagation(); palette(); } else if ((ev.ctrlKey || ev.metaKey) && /^(b|لا)$/i.test(ev.key) && !d.activeElement.isContentEditable) { ev.preventDefault(); setMin(!P.min); }
      else if ((ev.key === 'Enter' || ev.key === ' ') && ev.target.matches && ev.target.matches('th[data-nxs],.ne-tabs a')) { ev.preventDefault(); ev.target.click(); }
    }, true);
    if (!/\/hr\//.test(d.URL)) return;
    d.addEventListener('input', function (ev) { if (ev.isTrusted && ev.target.closest && ev.target.closest('#modalBackdrop') && d.querySelector('#modalBackdrop [data-act="fxSend"]')) dirty = 'form'; }, true);
    w.addEventListener('click', function (ev) { // على window قبل مستمعي الصفحة
      var b = ev.target.closest && ev.target.closest('[data-act]'), th = ev.target.closest && ev.target.closest('th[data-nxs]'); if (th) return sortTh(th);
      if (!b) return; var a = b.getAttribute('data-act');
      if (/^(fxSend|rqApprove|rqReject|rqReturn)/.test(a)) { if (b.__nxt && Date.now() - b.__nxt < 1500) { ev.preventDefault(); ev.stopImmediatePropagation(); return; } b.__nxt = sentAt = Date.now(); }
      else if (a === 'closeModal' && dirty === 'form' && !b.__nxok && isDirty()) { if (b.id === 'modalBackdrop' && ev.target !== b) return; ev.preventDefault(); ev.stopImmediatePropagation(); guard(function () { b.__nxok = 1; b.click(); b.__nxok = 0; }); }
    }, true);
    new w.MutationObserver(function () { clearTimeout(d.__nxt); d.__nxt = setTimeout(function () { hrTools(d); }, 60); }).observe(d.body, { childList: true, subtree: true }); hrTools(d);
  }
  // زر الطباعة في شريط أدوات صفحة الموارد البشرية + فرز جداولها
  function hrTools(d) {
    var a = d.querySelector('.ne-ph-a');
    if (a && !a.querySelector('.nx-pr') && window.nePrintPage) { var b = d.createElement('button'); b.type = 'button'; b.className = 'ne-btn nx-pr'; b.title = 'طباعة هذه الصفحة (Ctrl+P)'; b.innerHTML = '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + ICONS.printer + '</svg><span>طباعة</span>'; b.onclick = function () { window.nePrintPage(); }; a.appendChild(b); }
    var on = innerWidth <= 900 && d.querySelector('.ne-tabs a.on'); if (on && d.__nxtab !== on.textContent) { d.__nxtab = on.textContent; on.scrollIntoView({ block: 'nearest', inline: 'center' }); }
    [].forEach.call(d.querySelectorAll('.ne-tabs a:not([tabindex])'), function (x) { x.setAttribute('tabindex', '0'); x.setAttribute('role', 'button'); });
    [].forEach.call(d.querySelectorAll('.hx-body table'), function (t) {
      if (t.__nx || !t.tHead || t.tHead.rows.length !== 1 || !t.tBodies[0] || t.closest('.modal') || t.tBodies[0].rows.length < 3 || t.querySelector('tbody input,tbody select,[rowspan],tbody td[colspan]')) return; t.__nx = 1;
      [].forEach.call(t.tHead.rows[0].cells, function (h) { if (h.textContent.trim()) { h.setAttribute('data-nxs', '1'); h.tabIndex = 0; h.title = 'فرز حسب ' + h.textContent.trim(); } });
    });
  }
  function sortTh(th) {
    var t = th.closest('table'), i = th.cellIndex, dir = th.getAttribute('aria-sort') === 'ascending' ? -1 : 1, B = t.tBodies[0];
    function key(r) { var s = (r.cells[i] ? r.cells[i].textContent : '').trim(), m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})/.exec(s); if (m) return +(m[3] + ('0' + m[2]).slice(-2) + ('0' + m[1]).slice(-2)); var n = s.replace(/[,،\s]/g, ''); return /^-?\d+(\.\d+)?$/.test(n) ? +n : s; }
    [].slice.call(B.rows).map(function (r) { return [key(r), r]; }).sort(function (a, b) { return (typeof a[0] === 'number' && typeof b[0] === 'number' ? a[0] - b[0] : String(a[0]).localeCompare(String(b[0]), 'ar', { numeric: true })) * dir; }).forEach(function (x) { B.appendChild(x[1]); });
    [].forEach.call(th.parentNode.cells, function (c) { c.removeAttribute('aria-sort'); }); th.setAttribute('aria-sort', dir === 1 ? 'ascending' : 'descending');
  }
  function frames() {
    $$('iframe').forEach(function (f) {
      if (f.id === 'ne-pvf' || f.__nxl) return; f.__nxl = 1;
      var box = f.closest('.ne-hr-frame,#ne-field'), sk = null;
      if (box) { sk = el('<div class="nx-ui nx-fsk" aria-busy="true" aria-label="جارٍ تحميل الصفحة"><span class="nx-sk" style="width:220px;height:22px"></span><div class="nx-card"><span class="nx-sk" style="width:60%"></span><span class="nx-sk" style="width:88%"></span><span class="nx-sk" style="width:74%"></span></div><div class="nx-card"><span class="nx-sk" style="width:80%"></span><span class="nx-sk" style="width:52%"></span></div></div>'); box.style.position = box.id === 'ne-field' ? '' : 'relative'; box.appendChild(sk); setTimeout(function () { sk.remove(); }, 6000); }
      f.addEventListener('load', function () { f.contentDocument && (f.contentDocument.__nx = 0); frameIn(f); }); frameIn(f);
    });
  }

  /* ---------- 15) شريط أدوات صفحات ERP الأصلية: زر الطباعة ---------- */
  var NOPRINT = /^\/(correspondence\/(new|settings|letter\/)|settings|account|layout|hr\/|field|attendance-devices|integration|security)/, toolsSig = '';
  function pageTools() {
    var p = (location.hash || '#/').slice(1).split('?')[0], pb = $('.nx-prt', top); if (!pb) return;
    var want = view() == null && !A.panelOpen() && !NOPRINT.test(p), hd = want && $('#root main .page .mb-6.items-end.justify-between'), own = hd && $$('button', hd).some(function (b) { return !b.closest('.nx-tools') && /^\s*(طباعة|Print)/.test(b.textContent); }), t = $('#root main .nx-tools');
    var tab = innerWidth <= 900 && $('#root main nav.no-print a[aria-current="page"]'); if (tab && pageTools.h !== location.hash) { pageTools.h = location.hash; tab.scrollIntoView({ block: 'nearest', inline: 'center' }); }
    pb.hidden = !(want && !hd); if (t && (!want || own || t.parentNode !== hd)) { t.remove(); t = null; }
    if (hd && !own && !t) { t = el('<div class="nx-tools no-print"><button type="button" class="btn-outline" title="طباعة هذه الصفحة (Ctrl+P)">' + ic('printer').replace('<svg', '<svg width="17" height="17"') + 'طباعة</button></div>'); t.firstChild.onclick = function () { window.nePrintPage(); }; hd.appendChild(t); }
  }

  /* ---------- 16) التشغيل ---------- */
  function shown() { return !!($('#root aside.no-print') || $('#root .grid > button')) && !!NE.me && !$('#root input[autocomplete="username"]'); }
  function draw() { if (built && H.classList.contains('nx-on')) { drawTop(); drawSide(); pageTools(); } }
  var tk = null, lastUser = null;
  function tick() {
    tk = null; var on = shown(), was = H.classList.contains('nx-on');
    if (on) {
      build(); H.classList.add('nx-on'); H.classList.remove('nx-off');
      if (lastUser !== NE.me.id) { lastUser = NE.me.id; DATA = {}; loadedAt = 0; painted = null; pull(); }
      draw(); frames(); if (!was || (painted == null && view() != null)) paint();
      if (NE.field !== tick.f || NE.fieldError !== tick.e) { tick.f = NE.field; tick.e = NE.fieldError; paint(); draw(); }
    } else if (was || !H.classList.contains('nx-off')) { H.classList.remove('nx-on', 'nx-home', 'nx-drawer'); H.classList.add('nx-off'); closeMenu(); $$('.nx-dr,.nx-ov').forEach(function (x) { x.remove(); }); if (!NE.me || $('#root input[autocomplete="username"]')) { lastUser = null; prefsFor = null; DATA = {}; loadedAt = 0; painted = null; dirty = null; if (main) main.replaceChildren(); } }
  }
  function sched() { if (!tk) tk = setTimeout(tick, 60); }
  NE.onPanel = function () { drawTop(); drawSide(); pageTools(); frames(); };
  window.addEventListener('hashchange', function () {
    dirty = null; closeMenu(); drawer(false); if (!built) return; if (A.panelOpen()) A.closePanel(); paint(); draw();
    var id = here().id; if (id !== 'v:' && destById(id)) { var R = []; try { R = JSON.parse(get('ne.nx.recent') || '[]'); } catch (e) {} R = [id].concat(R.filter(function (x) { return x !== id; })).slice(0, 8); set('ne.nx.recent', JSON.stringify(R)); }
    loadedAt = Math.min(loadedAt, Date.now() - 15000);
  });
  window.addEventListener('keydown', function (ev) {
    if (!H.classList.contains('nx-on') || $('#root .fixed.inset-0.z-\\[80\\]')) return; var c = ev.ctrlKey || ev.metaKey, k = ev.key.toLowerCase();
    if (c && !ev.shiftKey && !ev.altKey && (k === 'k' || k === 'ن')) { ev.preventDefault(); ev.stopImmediatePropagation(); palette(); }
    else if (c && !ev.shiftKey && !ev.altKey && (k === 'b' || k === 'لا') && !(document.activeElement && document.activeElement.isContentEditable)) { ev.preventDefault(); ev.stopImmediatePropagation(); setMin(!P.min); }
    else if (c && k === 'l' && view() != null) { ev.preventDefault(); native(/قفل الشاشة|Lock/); }
    else if (ev.key === 'Escape' && H.classList.contains('nx-drawer')) drawer(false);
  }, true);
  // زر الرجوع في أندرويد: يغلق طبقات الواجهة الجديدة أولاً
  var backPrev = window.appBack;
  window.appBack = function () { if (popEl) { closeMenu(); return true; } if ($('.nx-ov,.nx-dr')) { document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); return true; } if (H.classList.contains('nx-drawer')) { drawer(false); return true; } if (view() && !A.panelOpen()) { go('v:'); return true; } return backPrev ? backPrev() : false; };
  document.addEventListener('visibilitychange', function () { if (!document.hidden && H.classList.contains('nx-on')) load(); });
  setInterval(function () { if (!document.hidden && H.classList.contains('nx-on') && !$('.nx-ov')) load(true); }, 60000);

  H.classList.add('nx', 'nx-off'); applyMin(); H.setAttribute('data-nx-theme', isDark() ? 'dark' : 'light');
  NE.nx = { open: open, palette: palette, toast: toast, confirm: confirmDlg, setTheme: setTheme, refresh: function () { return load(true); } };
  function boot() { applyTheme(); new MutationObserver(sched).observe(document.getElementById('root'), { childList: true, subtree: true }); tick(); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
  window.addEventListener('load', skinAll);
})();
