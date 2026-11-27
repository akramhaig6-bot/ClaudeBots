# القسم 12: الأخطاء والاستثناءات والحالات الحدية (Errors, Exceptions & Edge Cases)

> **جزء من الموسوعة الهندسية — TeleCraft Studio (Akram System)**  
> السابق: [القسم 11](./11-roles-permissions-and-access-control.md) | المرجع الكامل: [`COMPLETE_SYSTEM_SPECIFICATION.md`](../COMPLETE_SYSTEM_SPECIFICATION.md) | التالي: [القسم 13](./13-ui-architecture-and-design-system.md)

---

### 12.1 مصفوفة الأعطال المحتملة وآليات المعالجة الفعلية

| الفئة | الخطأ / الحالة الحدية | آلية التعامل في النظام حالياً |
|---|---|---|
| **قيود Telegram Bot API** | تجاوز `callback_data` لحد `64 byte` UTF-8 (خاصة مع النصوص العربية) | التحقق الحقيقي بالبايتات عبر `TextEncoder` في `flowEngine.ts` و `UnifiedButtonForm.tsx` وعرض العداد مع تنبيه فوري. |
| | فشل إرسال بسبب تنسيق HTML مكسور أو `message_effect_id` أو زر `web_app` غير HTTPS أو `pay`/`callback_game` | الانتقال التلقائي عبر المستويات الثلاثة (`clean -> compat -> safe`) في `callTelegramApiWithFallback` لتجريد السبب وضمان وصول الرسالة. |
| | رفض `sendChecklist` لأن حساب البوت لا يملك صلاحية Business المناسبة | تحول تلقائي في `server.ts` إلى إرسال قائمة المهام كرسالة HTML منسقة قابلة للقراءة. |
| | تعذر `sendMessageDraft` على حسابات/إصدارات لا تدعمه | تحول تلقائي إلى إرسال رسالة ثم تعديلها تدريجياً عبر `editMessageText` لمحاكاة البث المتدرج. |
| | خطأ `401 Unauthorized` أثناء الاستطلاع (`getUpdates`) | تصنيف الخطأ عبر `classifyTelegramPollingError` -> إيقاف العامل وتحديث البوت إلى غير متصل. |
| | خطأ `409 Conflict` (تشغيل التوكن من خادم آخر متزامن) | تصنيف الصراع دون إسقاط الخادم وإعطاء رسالة واضحة؛ مع محاولة إعادة الضبط بعد إزالة Webhook. |
| **قيود الشبكة والحاوية** | فشل اتصال Node نحو `api.telegram.org` بسبب IPv6 مكسور في الحاوية | فرض `family: 4` على جميع اتصالات `https.request` في `server.ts`. |
| | توقف أو تجمد عامل Polling بصمت | مراقب الصحة (`Watchdog`) يفحص العمال كل `15s` ويعيد التشغيل متى لزم عبر `shouldRestartPoller`. |
| **أعطال التخزين** | تلف ملف `data/bots.json` أو انقطاع أثناء الكتابة | الكتابة التسلسلية عبر قفل `withBotsWriteLock` والاحتفاظ بنسخة `data/bots.json.bak` للاسترجاع التلقائي. |
| | إعادة ضبط/تصفير القرص في بيئة سحابية عابرة | خزنة المتصفح الثنائية (`localStorage` + `IndexedDB`) تسترجع البوتات عند إعادة الفتح عبر `reconcileBots` ولا تعيد المحذوفات أبداً بفضل `telecraft_deleted_bots_v1`. |
| | امتلاء `localStorage` بسبب كبر حجم تصميم البوت | ابتلاع استثناء الحصة التخزينية والاعتماد على `IndexedDB` غير المقيدة نسبياً في `botPersistence.ts`. |
| **أخطاء JSON والاستيراد** | لصق كود به تعليقات، فواصل عربية `،`، علامات تنصيص ذكية، `True/None`، أو أقواس غير مغلقة | محرك `autoFixJsonCode` يعالج كل هذه الحالات آلياً قبل التحويل؛ كما يمرر `parseBotDesignJson` أي JSON عام (حتى مصفوفات أو كائنات عشوائية) نحو بوت قابل للمعاينة. |
| **أخطاء MTProto (Scan)** | انتهاء مهلة رمز OTP أو طلب كلمة مرور `2FA` (`SESSION_PASSWORD_NEEDED`) | ترجمة أخطاء GramJS في `formatGramJsError`، وتوجيه نموذج المصادقة لخطوة `awaiting-2fa` مع الحفاظ على جلسة المصادقة المفتوحة. |
| | حظر معدل الطلبات (`FLOOD_WAIT_X`) أثناء التفاعل أو الزحف الآلي | استخراج عدد الثواني من الخطأ وإبلاغ المستخدم بوضوح وإيقاف الزحف بأمان دون فقدان أي حدث التُقط سابقاً. |
| | حلقات التنقل اللامتناهية أثناء الزحف (`رجوع` / `التالي` / `Main Menu`) | فلترة استباقية عبر `isLikelyLoopOrPaginationButton` وتتبع `visitedKeys` و `visitedMenus` بحد عمق وأقصى للخطوات. |
| **أخطاء الوسائط والأشجار** | رفع ملف أكبر من `25MB` | فرض الحد في `Multer` وفي الواجهة مع إشعار رفض منظم. |
| | حذف زر يحتوي شجرة متفرعة أو وجود مرجع دائري بين التدفقات | اجتياز آمن بمجموعة زيارات (`Set`) في `deleteButtonAndDescendants` و `duplicateButtonTree`. |
