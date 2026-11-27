# القسم 10: تدفق البيانات والمعلومات (Data & Information Flow)

> **جزء من الموسوعة الهندسية — TeleCraft Studio (Akram System)**  
> السابق: [القسم 9](./09-system-relationships-and-dependencies.md) | المرجع الكامل: [`COMPLETE_SYSTEM_SPECIFICATION.md`](../COMPLETE_SYSTEM_SPECIFICATION.md) | التالي: [القسم 11](./11-roles-permissions-and-access-control.md)

---

### 10.1 الكيانات والبيانات المحورية (`src/types/bot.ts` و `src/types/scan.ts`)
* **`BotConfig`:** الجذر الموحد لكل بوت، يضم:
  * الهوية والاتصال (`id`, `name`, `token?`, `isConnected`, `botUsername?`, `createdAt`, `updatedAt`).
  * المحتوى الجذري (`startMessage`, `inlineButtons[]`, `replyButtons[]`).
  * الترقيم والتخطيط الجذري (`inlinePagination`, `replyPagination`, `inlineLayoutSettings`, `replyLayoutSettings`).
  * شجرة التدفقات (`buttonFlows: Record<string, ButtonFlow>`) — كل عقدة فيها تملك رسالتها، وسائطها، أزرارها الفرعية `subButtons[]`، إجراءاتها `actions[]`، ترقيمها وتخطيطها الخاص، ووضعها `flowMode`.
  * الهوية والأوامر (`commands[]`, `includeDefaultCommands?`, `profile?`, `settings?`, `apiFeatures?`).
* **`CapturedBotRecord` و `SavedTelegramSession`:** كيانات الماسح تضم بيانات الجلسة (`apiId`, `apiHash`, `phoneNumber`, `sessionString`, معلومات الحساب) وأحداث الالتقاط (`CapturedMessageEvent[]` بما فيها الكيانات المحولة لـ HTML، لقطات الأزرار `CapturedButtonSnapshot[]`, الميديا المستخرجة أو المرجعية، والربط اليدوي `manualParentOverrides`).

### 10.2 دورة حياة التعديل والحفظ والمزامنة
1. **إدخال المستخدم في المحرر أو المحاكي:** يحدّث مكوّن الـ UI كائن `BotConfig` محلياً عبر `onUpdateBot`.
2. **التأمين الفوري في المتصفح:** تمرر دالة التحديث في `App.tsx` النسخة المحدثة عبر `upsertBotInVault` إلى `localStorage` و `IndexedDB` قبل انتظار رد الشبكة.
3. **المزامنة التسلسلية مع الخادم:** تُجدوَل عملية `PUT /api/bots/:id` في طابور خاص بالبوت (`updateQueueRef`) لتلافي انقلاب ترتيب الطلبات المتلاحقة؛ ويستلم الخادم الكائن ويحفظه ذرياً في `data/bots.json` + `data/bots.json.bak`.
4. **الاستهلاك وقت التشغيل (Runtime on Telegram):** عند وصول تحديث للمستخدم عبر `getUpdates`، يقرأ العامل الفوري أحدث مرجع للبوت، يحدّث جلسة المستخدم في `SessionManager`، يستدعي `executeFlow` و `renderMenu`، ويبعث الطلب المصفّى عبر `callTelegramApiWithFallback`.
