# نظام تصميم الطاقة الوطنية ERP

الملفات: `erp-ui.css` (الرموز والمكونات)، `erp-ui.js` (السلوك)، `ui-fonts/` (خط Inter). تحقنها البوابة في `/erp/` بعد `erp-bridge.js`.

## لماذا طبقة محقونة؟
كود خادم ERP وواجهته مترجم داخل ملف exe بلا مصدر. لذلك تُبنى القائمة والشريط العلوي ولوحة القيادة فوق الواجهة الأصلية، وتبقى الشاشات نفسها وصلاحياتها وطلباتها من ERP.

## الرموز (CSS Variables)
| الدور | المتغير | نهاراً | ليلاً |
|---|---|---|---|
| أساسي | `--nx-primary` | #103D34 | #1B7A5A |
| ثانوي | `--nx-secondary` | #16865C | #16865C |
| تمييز | `--nx-accent` | #22C55E | #22C55E |
| خلفية | `--nx-bg` | #F5F7FA | #0E1A1F |
| سطح | `--nx-surface` | #FFFFFF | #15242B |
| نص | `--nx-text` | #172B35 | #E6EEF1 |
| نص ثانوي | `--nx-text-2` | #64748B | #A3B4BD |
| حد | `--nx-border` | #E2E8F0 | #2A3E47 |
| نجاح / تحذير / خطر / معلومة | `--nx-success` … `--nx-info` | #16A34A / #F59E0B / #DC2626 / #2563EB | نفسها |

- لكل لون دلالي خلفية خفيفة `-t` ونص مقروء `-x` (تباين 4.5:1 على الأقل).
- `#64748B` على خلفية الصفحة `#F5F7FA` تباينه 4.43، أي دون الحد بقليل. النص الثانوي فوق الخلفية مباشرة يستعمل `--nx-text-2-strong` (#526074).
- الزوايا: أزرار وحقول 10، بطاقات 16، نوافذ 20. المسافات مضاعفات 4 و8.
- الخطوط: IBM Plex Sans Arabic (من خادم ERP) وInter.
- الحركة: 150 إلى 200ms، وتتوقف مع `prefers-reduced-motion`.

## المكونات
| المكوّن | أين |
|---|---|
| AppLayout | `html.nx-on`، `build()` |
| Sidebar | `#nx-side`، `drawSide()`، `groups()` |
| TopNavbar / Breadcrumbs | `#nx-top`، `drawTop()`، `.nx-bc` |
| PageHeader | `head()`، `.nx-ph` |
| DepartmentCard | `deptCard()`، `.nx-d` |
| StatisticCard | `kpis()`، `.nx-k` |
| QuickAction | `quick()`، `.nx-qa` |
| DataTable / SearchInput | `dataTable()`، `.nx-dt`، `.nx-si` |
| StatusBadge | `badge()`، `.nx-st` |
| Modal / ConfirmDialog | `overlay()`، `confirmDlg()` |
| Drawer / NotificationPanel | `.nx-dr`، `notifyPanel()` |
| Toast / Tooltip | `toast()`، `data-tip` |
| Skeleton / Empty / Error | `skel()`، `empty()`، `errorState()` |
| DatePicker | حقل التاريخ الأصلي للمتصفح بتنسيق النظام (لا مكتبة إضافية) |

## الحالات
مسودة: رمادي. قيد المراجعة: أزرق (`review`). بانتظار الموافقة: برتقالي (`pending`). موافق عليه: أخضر (`ok`). مرفوض: أحمر (`no`). متأخر: أحمر داكن (`late`). مؤرشف: رمادي أزرق (`arch`).

## المظهر على شاشات ERP الأصلية
`derive()` يقرأ قواعد الأنماط المحمّلة ويكتب ملف ألوان واحداً (`#nx-skin`) داخل `@media screen`: نهاراً يستبدل الألوان القديمة بالجديدة (`LIGHT`، `LTEXT`)، وليلاً يحوّل كل لون بحسب دوره. مستثنى: معاينة الطباعة `#ne-pv`، محرر الكتاب، لوحة التوقيع، وأوراق الكشف والتنفيذ (تُصدَّر PDF من الصفحة نفسها).

## قواعد عند الإضافة
- لا تُعرّف إدارة أو صلاحية هنا. المصدر `DEPTS` و`NE.api` في `erp-bridge.js`.
- استعمل الرموز لا ألواناً مباشرة، ولا رقماً بلا مصدر من ERP.
- أي انتقال يمرّ عبر `open()` حتى يعمل تنبيه النموذج غير المحفوظ.

## الإيقاف
- لمستخدم على جهازه: قائمة الحساب، ثم «الواجهة السابقة».
- لكل المستخدمين: `"newUi": false` في `gateway\data\config.json` ثم إعادة تشغيل البوابة.
