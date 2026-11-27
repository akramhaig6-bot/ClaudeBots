# القسم 9: علاقات النظام وتبعياته (System Relationships & Dependencies)

> **جزء من الموسوعة الهندسية — TeleCraft Studio (Akram System)**  
> السابق: [القسم 8](./08-user-flows-and-operational-scenarios.md) | المرجع الكامل: [`COMPLETE_SYSTEM_SPECIFICATION.md`](../COMPLETE_SYSTEM_SPECIFICATION.md) | التالي: [القسم 10](./10-data-and-information-flow.md)

---

### 9.1 مخطط الاعتماديات بين الطبقات والمحركات

```text
[React Components (19 UI Modules)]
        │
        ├──> [src/services/api.ts] ───────────(HTTP REST / JSON / Multipart)──────────┐
        │                                                                             ▼
        ├──> [src/utils/botPersistence.ts] (LocalStorage + IndexedDB)        [server.ts (Express)]
        ├──> [src/utils/flowEngine.ts + pagination.ts] (Sim & State)             │      │
        ├──> [src/utils/telegramFormatters.ts] (Layout & Markup Helpers)         │      ├──> Telegram Bot API
        ├──> [src/utils/jsonBotBlueprint.ts + botBackupExport.ts]                │      │    (api.telegram.org)
        └──> [src/utils/scanBlueprintBuilder.ts]                                 │      │
                                                                                 ▼      ▼
                                                                    [server/telegramScanner.ts]
                                                                    (GramJS MTProto Client)
                                                                                 │
                                                                                 ▼
                                                                      [data/*.json + uploads/*]
```

### 9.2 مصفوفة عقود واجهة برمجة التطبيقات الداخلية (`REST API` في `server.ts` و `src/services/api.ts`)

| المجموعة | المسار والطريقة | المرسل / المستهلك | الوظيفة والاعتماد المتبادل |
|---|---|---|---|
| **إدارة البوتات** | `GET /api/bots` | `App` عند التشغيل | جلب كل البوتات من `data/bots.json` لتوفيقها مع المتصفح |
| | `POST /api/bots` | `BotList`, `JsonQuickDeploy`, `ScanTelegram`, `App` | إنشاء بوت جديد أو استعادة بوت من الخزنة المحلية |
| | `PUT /api/bots/:id` | `App` (عند أي حفظ/تعديل) | تحديث بيانات البوت كاملة؛ إذا تغير التوكن وبوت متصل يضبط عامل الاستطلاع |
| | `DELETE /api/bots/:id` | `BotList`, `BotEditor`, `App` | إيقاف عامل الاستطلاع وحذف البوت من القرص |
| **التوصيل والمزامنة** | `POST /api/bots/:id/connect` | `TokenSection`, `JsonQuickDeploy`, `ScanTelegram` | التحقق من التوكن via `getMe`، تحديث `botUsername`/`isConnected`، بدء Polling |
| | `POST /api/bots/:id/disconnect` | `TokenSection` | إيقاف عامل Polling وتصفير حالة الاتصال |
| | `POST /api/bots/:id/sync-profile` | `BotSettingsSection` | مزامنة الأوامر (`setMyCommands`) والاسم والأوصاف وزر القائمة (`setChatMenuButton`) |
| **الوسائط** | `POST /api/upload` | `MediaUploader` | رفع ملف حتى `25MB` إلى `/uploads` وإرجاع رابط محلي وتقدير النوع |
| **فحص صحة النظام** | `GET /api/health` | مراقبة داخلية / تشخيص | إعادة حالة الخادم وعدد البوتات والعمال النشطين |
| **مصادقة وجلسات Scan** | `GET /api/scan/status` | `ScanTelegramSection` | حالة الاتصال الحالية، الجلسة النشطة، قائمة الجلسات المحفوظة، والملخصات |
| | `GET /api/scan/sessions` | `ScanTelegramSection` | سرد جميع الجلسات المحفوظة مع ترويسة الجلسة النشطة |
| | `POST /api/scan/sessions/activate` | `ScanTelegramSection` | تبديل الحساب النشط وإعادة ربط مستمع MTProto بالجلسة المختارة |
| | `DELETE /api/scan/sessions/:sessionId` | `ScanTelegramSection` | حذف جلسة محفوظة وإغلاقها إن كانت نشطة |
| | `POST /api/scan/auth/start` | `ScanTelegramSection` | بدء مصادقة رقم هاتف وإرسال OTP عبر MTProto |
| | `POST /api/scan/auth/verify` | `ScanTelegramSection` | إتمام التحقق برمز OTP أو كلمة مرور 2FA وحفظ الجلسة في الخزنة |
| | `POST /api/scan/auth/logout` | `ScanTelegramSection` | تسجيل الخروج من الجلسة النشطة (مع خيار مسح/إدارة الجلسة) |
| **الالتقاط والزحف** | `GET /api/scan/captured` | `ScanTelegramSection` | جلب قائمة كل البوتات الملتقطة وأحداثها من `data/scan-captures.json` |
| | `POST /api/scan/start-bot` | `ScanTelegramSection` | إرسال `/start` أو أمر مبدئي لبوت معين وبدء تتبع رسائله |
| | `POST /api/scan/interact` | `ScanTelegramSection` | إرسال نص/رد أو النقر برمجياً على زر Inline (مع إعادة تشغيل المسار عند الحاجة) |
| | `POST /api/scan/sync` | `ScanTelegramSection` | جلب فوري لآخر الرسائل من سجل المحادثة الحقيقية مع البوت |
| | `POST /api/scan/crawl` | `ScanTelegramSection` | إطلاق أو متابعة الزحف الآلي الشامل `startFullBotCrawl` |
| | `POST /api/scan/crawl/abort` | `ScanTelegramSection` | إيقاف عملية الزحف الآلي الجارية بأمان |
| | `PATCH /api/scan/captured/:id/link` | `ScanTelegramSection` | تعيين `manualParentOverrides` لربط حدث معين بزر أب أو بـ `__start__` |
| | `PATCH /api/scan/captured/:id/rename` | `ScanTelegramSection` | تعديل الاسم المخصص للبوت الملتقط |
| | `DELETE /api/scan/captured/:id` | `ScanTelegramSection` | إزالة سجل بوت ملتقط من `scan-captures.json` |
