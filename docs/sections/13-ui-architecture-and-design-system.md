# القسم 13: معمارية واجهة المستخدم ونظام التصميم (UI Architecture & Design System)

> **جزء من الموسوعة الهندسية — TeleCraft Studio (Akram System)**  
> السابق: [القسم 12](./12-errors-exceptions-and-edge-cases.md) | المرجع الكامل: [`COMPLETE_SYSTEM_SPECIFICATION.md`](../COMPLETE_SYSTEM_SPECIFICATION.md) | التالي: [القسم 14](./14-quality-testing-and-technical-assessment.md)

---

### 13.1 نظام الألوان والخطوط والاتجاه (`index.html` و `src/index.css`)
* **اللغة والاتجاه:** وثيقة HTML مهيأة بـ `<html lang="ar" dir="rtl">` لفرض التخطيط العربي الأصيل في كامل العناصر.
* **الخطوط المعتمدة:**
  * خط النصوص والعناوين: **Cairo** (الأوزان `400`, `500`, `600`, `700`, `800`) عبر Google Fonts.
  * خط الأكواد والتوكنات وعناوين HTTP: **JetBrains Mono** (الأوزان `400`, `500`, `600`).
* **لوحة الألوان والوضعين (Light / Dark Mode):**
  * يطبق النظام تبديل الثيم عبر الصنف `.dark` على عنصر `<html>` (`@custom-variant dark (&:where(.dark, .dark *));` في Tailwind v4) مع حفظ الاختيار في `localStorage.telecraft_theme`.
  * **الوضع الفاتح:** خلفية عامة سماوية باردة `#F2F7FC` وخلفيات فرعية `#F5F9FD` وبطاقات بيضاء `#FFFFFF` بحدود `border-sky-200` / `border-slate-200` ولون تمييز أساسي `sky-600` (`#0284c7`).
  * **الوضع الداكن:** خلفية `bg-slate-950`، بطاقات `bg-slate-900`، حدود `border-slate-800`، ونصوص `text-slate-100`.
  * **سمة المحاكي المستقلة (`simulatorTheme`):** داخل `TelegramSimulator` يوجد نظام ألوان خاص يحاكي تيليجرام الحقيقي في وضعيه الداكن (`#0E1621` / `#182533` / `#2B5278`) والفاتح (`#E5DDD5` أو خلفيات تيليجرام النهارية المنسقة)، وبشكل مستقل عن ثيم لوحة التحكم.
* **أشرطة التمرير:** مخصصة عبر CSS `::-webkit-scrollbar` بعرض `6px` وتدرج سماوي/رمادي متكيف مع الوضع الداكن.

### 13.2 أنماط التكوين البصري (Layout & Visual Patterns)
* **أزرار تيليجرام الملونة:** تطابق ألوان Telegram Bot API الحديثة (`primary` أزرق، `success` أخضر، `danger` أحمر، `default` قياسي، إضافةً للون التمييز الداخلي `warning` الكهرماني).
* **الأيقونات:** توحيد كامل عبر مكتبة `lucide-react` في جميع الأزرار والتبويبات والحالات والشارات.
* **ملاحظة تقنية حول الحركات الانتقالية:** تستخدم 7 مكونات (`Navbar`, `ConfirmModal`, `MediaUploader`, `PaginationSettingsModal`, `RowArrangerModal`, `SimulatorQuickEditor`, `UnifiedButtonForm`) أصنافاً مثل `animate-in fade-in zoom-in-95`، غير أن ملف `src/index.css` لا يستورد إضافة `tailwindcss-animate`؛ لذا تعتمد الانتقالات الفعلية حالياً على `transition-all` / `transition-colors` القياسية في Tailwind v4 دون تطبيق حركات الدخول تلك، كما أن حزمة `motion` المثبتة في `package.json` غير مستوردة في أي مكون.
