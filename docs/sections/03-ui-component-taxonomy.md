# القسم 3: التصنيف الشامل لمكونات واجهة المستخدم (UI Component Taxonomy)

> **جزء من الموسوعة الهندسية — TeleCraft Studio (Akram System)**  
> السابق: [القسم 2](./02-system-structure-and-sections.md) | المرجع الكامل: [`COMPLETE_SYSTEM_SPECIFICATION.md`](../COMPLETE_SYSTEM_SPECIFICATION.md) | التالي: [القسم 4](./04-complete-ui-component-specification.md)

---

| التصنيف الوظيفي | المكونات المنتمية | الدور المختصر |
|---|---|---|
| **مكونات الهيكل العام والتخطيط** | `App`, `BotEditor`, `JsonQuickDeploySection`, `ScanTelegramSection` | إدارة الشاشات الأربعة، تخطيط العمودين المتجاوب (`grid`/`flex`)، حفظ الحالة بين الواجهة والخادم |
| **مكونات التنقل والقوائم** | `Navbar`, تبويبات `BotEditor`, تبويبات `ButtonFlowEditor`, تبويبات `UnifiedButtonForm`, تبويبات `ScanTelegramSection` | التبديل بين الشاشات والأقسام الفرعية وأوضاع العمل وإدارة القوائم المنسدلة |
| **مكونات الأزرار والإجراءات** | عناصر الأزرار في `BotList`, `ButtonsSection`, `RowArrangerModal`, أزرار المحاكاة داخل `TelegramSimulator` و `ScanTelegramSection` | تشغيل الأفعال الرئيسية (إنشاء، حذف، حفظ، توصيل، زحف، تصدير، تصحيح، نشر، مزامنة) |
| **مكونات إدخال البيانات والنماذج** | `UnifiedButtonForm`, `StartMessageSection`, `TokenSection`, `BotSettingsSection`, `MediaUploader`, `MessageOptionsPanel`, `SimulatorQuickEditor` | جمع وإدخال النصوص والروابط والملفات والتوكنات وإعدادات Telegram Bot API |
| **مكونات عرض المعلومات والبيانات** | `BotList` (بطاقات البوتات)، `BotSettingsSection` (جدول الأوامر)، `ScanTelegramSection` (الشجرة والسجل الحي)، `TelegramSimulator` (عرض الفقاعات والوسائط والاستطلاعات) | إظهار الحالة الحية والبيانات الهيكلية والنتائج البصرية |
| **مكونات النوافذ والطبقات (Modals & Overlays)** | `ConfirmModal`, `PaginationSettingsModal`, `RowArrangerModal`, `TelegramApiInspectorModal`, قائمة تعدد البوتات المنسدلة في `Navbar`, نافذة معاينة ملف/حالة داخل `ScanTelegramSection` | حوارات مشروطة منبثقة لتعديلات مركّزة أو تأكيدات حرجة دون مغادرة السياق |
| **مكونات التنبيهات والإشعارات والتغذية الراجعة** | شريط حالة المزامنة والتنبيهات في `App` و `BotEditor` و `TokenSection` و `JsonQuickDeploySection` و `ScanTelegramSection`، و Toast الـ `callback_alert` داخل `TelegramSimulator` | إبلاغ المستخدم بنجاح/فشل العمليات وأخطاء التحقق وحالات الجلسات والتحميل |
| **مكونات المحاكاة والرسوم التفاعلية** | `TelegramSimulator`, مصمم تخطيط الصفوف الشبكي في `RowArrangerModal`, شريط أدوات تنسيق HTML | محاكاة واجهة هاتف تيليجرام الأصلية (ثيم داكن وفاتح)، الترتيب التفاعلي للأزرار |
| **مكونات الحساب والمصادقة والجلسات** | لوحة مصادقة MTProto وإدارة الجلسات المحفوظة في `ScanTelegramSection`، لوحة ربط التوكن في `TokenSection` | مصادقة المستخدم عبر الهاتف/OTP/2FA وإدارة الجلسات وتوثيق توكن BotFather |
