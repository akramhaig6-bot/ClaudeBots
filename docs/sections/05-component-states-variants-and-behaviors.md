# القسم 5: حالات المكونات وتنويعاتها وسلوكها (Component States, Variants & Behaviors)

> **جزء من الموسوعة الهندسية — TeleCraft Studio (Akram System)**  
> السابق: [القسم 4](./04-complete-ui-component-specification.md) | المرجع الكامل: [`COMPLETE_SYSTEM_SPECIFICATION.md`](../COMPLETE_SYSTEM_SPECIFICATION.md) | التالي: [القسم 6](./06-user-perspective-and-ux.md)

---

### 5.1 مصفوفة حالات الواجهة الرئيسية ومكوناتها

| المكون | الحالات المتاحة | السلوك البصري والتفاعلي المصاحب |
|---|---|---|
| **App** | `loading`, `ready`, `error`, `globalNotice` | أثناء `loading` يعرض مؤشر تحميل مركزي؛ عند `globalNotice` يعرض شريط إشعار أعلى الشاشة يختفي أو يُغلق؛ يدعم استمرارية الحالة عبر `reconcileBots` في الخلفية |
| **BotList** | `empty`, `search-no-results`, `populated`, `creating-form-open`, `confirm-deleting` | يعرض دعوة ترحيبية عند `empty`، وبطاقة "لا توجد نتائج" عند البحث الفارغ؛ يُعطل زر الحذف مؤقتاً أثناء الإرسال لتجنب النقر المزدوج |
| **BotEditor** | `tab = start \| buttons \| token \| settings`, `dirty / saved`, `mobilePanel = editor \| simulator` | يحتفظ بعلامة تغييرات أو حفظ متزامن؛ يحوّل التخطيط تلقائياً من عمودين (`lg:grid-cols-12` / تقسيم جانبي) إلى تبويب مبدّل على الجوال |
| **TokenSection** | `empty`, `invalid-format`, `valid-disconnected`, `connecting`, `connected`, `error` | يلوّن حدود الإدخال وإشعار التحقق بالأحمر عند الخطأ، وبمؤشر تحميل دوّار أثناء `connecting`، ويعرض البطاقة الخضراء ورابط `t.me` عند `connected` |
| **TelegramSimulator** | `mode = interactive \| design \| reorder`, `theme = dark \| light`, `typing / loading`, `alertDialog`, `toast` | في `interactive` يضغط الأزرار لتنفيذ التدفق؛ في `design` يحوّل النقر على أي زر لفتح `SimulatorQuickEditor`؛ في `reorder` يفعّل أسهم/أدوات تحريك موضع الزر بصرياً؛ عند استلام نرد `callback_alert` يظهر إما `Toast` عائم أو نافذة منبثقة وسطية حسب `showAlert` |
| **JsonQuickDeploySection** | `empty`, `valid-parsed`, `invalid-needs-fix`, `autofixed`, `deploying`, `deployed` | يعرض عدد الأسطر والرموز، يفعّل زر `إصلاح تلقائي` عند وجود خطأ بناء، ويلغي قفل أزرار الحفظ والنشر فور نجاح `parseBotDesignJson` |
| **ScanTelegramSection** | `unauthenticated` (طلب API/Phone), `awaiting-code` (OTP), `awaiting-2fa`, `connected-idle`, `polling/capturing`, `crawling (running/stopping)`, `crawl-completed` | يدير شاشة متعددة المراحل للمصادقة، يعرض شريط تقدم الزحف الآلي مع العداد (تم فحص X من أصل Y مع العمق الحالي)، ويغلق أزرار الزحف البدء أثناء التشغيل مع إظهار زر `إيقاف الزحف` |
| **MediaUploader** | `mode = upload \| url`, `uploading`, `upload-error`, `has-items` | يعرض شريط تقدم/تحميل أثناء رفع Multer، ويبرز معاينة حقيقية للصور ومشغل مبسط أو أيقونة لبقية الوسائط مع شارة `Spoiler` عند التفعيل |

### 5.2 تنويعات الأزرار والتفاعلات (`BotButton`)
يدعم النظام نمطين هيكليين للأزرار:
1. **`inline` (أزرار ضمن الرسالة):** تدعم الأنماط اللونية الرسمية الخمسة (`default`, `primary`, `success`, `danger`, `warning`)، وأيقونة `customEmojiId`، و10 أنواع أفعال: `flow`, `url`, `web_app`, `login_url`, `switch_inline_query`, `switch_inline_query_current_chat`, `switch_inline_query_chosen_chat`, `copy_text`, `callback_game`, `pay` (أو `none` مع `skipFlow`).
2. **`reply` (أزرار لوحة المفاتيح السفلية):** تدعم الألوان الرسمية (بما في ذلك `style` لـ Bot API الحديث)، و6 أنواع أفعال: `flow`, `request_contact`, `request_location`, `request_poll`, `request_users`, `request_chat`.
