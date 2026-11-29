import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatInlineButtonObject,
  formatReplyButtonObject,
  formatTelegramInlineKeyboard,
  validateInlineButton,
  validateReplyButton,
} from './telegramFormatters';
import { buildTelegramSendBody, sanitizeTelegramMarkup } from './telegramDelivery';
import { analyzeBot } from './botHealthCheck';
import { exportBotDesignJson, parseBotDesignJson } from './jsonBotBlueprint';
import type { BotButton, BotConfig, ButtonFlow } from '../types/bot';

/**
 * الميزة 1: الأزرار المعطلة (Bot API 10.3).
 * InlineKeyboardButton.disabled من نوع DisabledButton (كائن فارغ حالياً)، وهو أحد الحقول التي
 * تحدد نوع الزر، فلا يُرسل معه url/callback_data. لا يوجد مقابل له في KeyboardButton.
 */

function makeButton(overrides: Partial<BotButton> = {}): BotButton {
  return {
    id: 'btn_1',
    text: 'زر',
    type: 'inline',
    actionType: 'flow',
    row: 0,
    order: 0,
    ...overrides,
  };
}

function makeBot(overrides: Partial<BotConfig> = {}): BotConfig {
  return {
    id: 'bot_1',
    name: 'Test',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    token: '123:abc',
    isConnected: true,
    startMessage: { text: 'مرحباً', isSaved: true, media: [] },
    inlineButtons: [],
    replyButtons: [],
    buttonFlows: {},
    ...overrides,
  };
}

function makeFlow(buttonId: string, overrides: Partial<ButtonFlow> = {}): ButtonFlow {
  return {
    id: buttonId,
    buttonId,
    message: { text: 'رد', isSaved: true },
    media: [],
    subButtons: [],
    ...overrides,
  };
}

const codes = (bot: BotConfig) => analyzeBot(bot).issues.map((i) => i.code);

// ---------------------------------------------------------------------------
// المُنسِّق
// ---------------------------------------------------------------------------

test('الزر المعطل يُرسل text و disabled:{} فقط بلا callback_data أو url', () => {
  const out = formatInlineButtonObject(makeButton({ disabled: true }));
  assert.deepEqual(out, { text: 'زر', disabled: {} });
  assert.equal('callback_data' in out, false);
});

test('التعطيل يتقدم على أي إجراء آخر (url / web_app / copy_text) لأن الحقل حصري', () => {
  const urlBtn = formatInlineButtonObject(
    makeButton({ disabled: true, actionType: 'url', url: 'https://example.com' })
  );
  assert.deepEqual(urlBtn, { text: 'زر', disabled: {} });

  const webApp = formatInlineButtonObject(
    makeButton({ disabled: true, actionType: 'web_app', webAppUrl: 'https://example.com/app' })
  );
  assert.equal('web_app' in webApp, false);

  const copy = formatInlineButtonObject(
    makeButton({ disabled: true, actionType: 'copy_text', copyText: 'X' })
  );
  assert.equal('copy_text' in copy, false);
  assert.deepEqual(copy.disabled, {});
});

test('الزر المعطل يحتفظ بـ style و icon_custom_emoji_id (مسموحان مع أي نوع زر)', () => {
  const out = formatInlineButtonObject(
    makeButton({ disabled: true, style: 'danger', customEmojiId: '5368324170671202286' })
  );
  assert.equal(out.style, 'danger');
  assert.equal(out.icon_custom_emoji_id, '5368324170671202286');
  assert.deepEqual(out.disabled, {});
});

test('includeInternalId يُبقي id للزر المعطل ليعمل التحديد في المحاكي', () => {
  const out = formatInlineButtonObject(makeButton({ id: 'b9', disabled: true }), true);
  assert.equal(out.id, 'b9');
  assert.deepEqual(out.disabled, {});
});

test('disabled:false أو غيابه لا يغير شكل الزر (توافق البوتات المحفوظة سابقاً)', () => {
  const legacy = formatInlineButtonObject(makeButton());
  const explicitFalse = formatInlineButtonObject(makeButton({ disabled: false }));
  assert.deepEqual(legacy, { text: 'زر', callback_data: 'btn_1' });
  assert.deepEqual(explicitFalse, legacy);
  assert.equal('disabled' in legacy, false);
});

test('لوحة inline كاملة تخلط الأزرار المعطلة والعادية', () => {
  const keyboard = formatTelegramInlineKeyboard([
    makeButton({ id: 'a', text: 'مفعل', order: 0 }),
    makeButton({ id: 'b', text: 'معطل', order: 1, disabled: true }),
  ]);
  assert.deepEqual(keyboard, [
    [
      { text: 'مفعل', callback_data: 'a' },
      { text: 'معطل', disabled: {} },
    ],
  ]);
});

test('أزرار Reply تتجاهل disabled لأن KeyboardButton لا يملك هذا الحقل', () => {
  const out = formatReplyButtonObject(
    makeButton({ type: 'reply', actionType: 'request_contact', disabled: true })
  );
  assert.equal('disabled' in out, false);
  assert.equal(out.request_contact, true);
});

// ---------------------------------------------------------------------------
// التحقق
// ---------------------------------------------------------------------------

test('زر معطل بإجراء غير صالح لا يُرفض لأن إجراءه لا يُرسل، ويظهر تحذير فقط', () => {
  const res = validateInlineButton(
    makeButton({ disabled: true, actionType: 'url', url: 'not a url' })
  );
  assert.equal(res.valid, true);
  assert.equal(res.errors.length, 0);
  assert.equal(res.warnings.length, 1);
});

test('الزر الفعّال بنفس الإجراء غير الصالح ما زال مرفوضاً (لا انحدار)', () => {
  const res = validateInlineButton(makeButton({ actionType: 'url', url: 'not a url' }));
  assert.equal(res.valid, false);
});

test('الزر المعطل بنص فارغ ما زال مرفوضاً', () => {
  const res = validateInlineButton(makeButton({ disabled: true, text: '   ' }));
  assert.equal(res.valid, false);
});

test('التعطيل على زر Reply يعطي تحذيراً ولا يبطل الزر', () => {
  const res = validateReplyButton(
    makeButton({ type: 'reply', actionType: 'request_location', disabled: true })
  );
  assert.equal(res.valid, true);
  assert.equal(res.warnings.length, 1);
});

// ---------------------------------------------------------------------------
// مسار الإرسال والتراجع
// ---------------------------------------------------------------------------

const disabledMarkup = () => ({
  inline_keyboard: [
    [
      { id: 'ok', text: 'مفعل', callback_data: 'ok' },
      { id: 'off', text: 'معطل', style: 'primary', disabled: {} },
    ],
  ],
});

test('المستوى clean يُبقي disabled:{} ويحذف id الداخلي فقط', () => {
  const clean = sanitizeTelegramMarkup(disabledMarkup(), 'clean');
  assert.deepEqual(clean.inline_keyboard[0][1], { text: 'معطل', style: 'primary', disabled: {} });
  assert.deepEqual(clean.inline_keyboard[0][0], { text: 'مفعل', callback_data: 'ok' });
});

test('المستويان compat و safe يسقطان disabled ويستبدلانه بـ callback_data = id حتى لا تضيع القائمة', () => {
  const compat = sanitizeTelegramMarkup(disabledMarkup(), 'compat');
  assert.equal('disabled' in compat.inline_keyboard[0][1], false);
  assert.equal(compat.inline_keyboard[0][1].callback_data, 'off');
  assert.equal(compat.inline_keyboard[0][1].style, 'primary');

  const safe = sanitizeTelegramMarkup(disabledMarkup(), 'safe');
  assert.equal('disabled' in safe.inline_keyboard[0][1], false);
  assert.equal(safe.inline_keyboard[0][1].callback_data, 'off');
  // الزر العادي لا يتأثر بالتراجع
  assert.equal(safe.inline_keyboard[0][0].callback_data, 'ok');
});

test('buildTelegramSendBody يمرر disabled في clean ويتراجع عنه في compat', () => {
  const body = { chat_id: 1, text: 'x', reply_markup: disabledMarkup() };
  assert.deepEqual(
    buildTelegramSendBody(body, 'clean').reply_markup.inline_keyboard[0][1].disabled,
    {}
  );
  assert.equal(
    'disabled' in buildTelegramSendBody(body, 'compat').reply_markup.inline_keyboard[0][1],
    false
  );
});

// ---------------------------------------------------------------------------
// فاحص الصحة
// ---------------------------------------------------------------------------

test('الفاحص: زر معطل بإجراء ناقص لا يُنتج أخطاء إجراء (URL_MISSING / FLOW_MISSING)', () => {
  const bot = makeBot({
    inlineButtons: [
      makeButton({ id: 'u', text: 'رابط', actionType: 'url', url: '', disabled: true }),
      makeButton({ id: 'f', text: 'تدفق', actionType: 'flow', disabled: true, order: 1 }),
      makeButton({ id: 'ok', text: 'سليم', order: 2 }),
    ],
    buttonFlows: { ok: makeFlow('ok') },
  });
  const found = codes(bot);
  assert.equal(found.includes('URL_MISSING'), false);
  assert.equal(found.includes('FLOW_MISSING'), false);
});

test('الفاحص: زر معطل له تدفق بمحتوى يعطي DISABLED_HAS_FLOW بدرجة info', () => {
  const bot = makeBot({
    inlineButtons: [
      makeButton({ id: 'off', text: 'معطل', disabled: true }),
      makeButton({ id: 'on', text: 'فعال', order: 1 }),
    ],
    buttonFlows: { off: makeFlow('off'), on: makeFlow('on') },
  });
  const issue = analyzeBot(bot).issues.find((i) => i.code === 'DISABLED_HAS_FLOW');
  assert.ok(issue);
  assert.equal(issue!.severity, 'info');
  assert.match(issue!.message, /معطل/);
});

test('الفاحص: زر معطل بلا تدفق أو بتدفق فارغ لا يعطي DISABLED_HAS_FLOW', () => {
  const noFlow = makeBot({
    inlineButtons: [
      makeButton({ id: 'off', text: 'معطل', disabled: true }),
      makeButton({ id: 'on', text: 'فعال', order: 1 }),
    ],
    buttonFlows: { on: makeFlow('on') },
  });
  assert.equal(codes(noFlow).includes('DISABLED_HAS_FLOW'), false);

  const emptyFlow = makeBot({
    inlineButtons: [
      makeButton({ id: 'off', text: 'معطل', disabled: true }),
      makeButton({ id: 'on', text: 'فعال', order: 1 }),
    ],
    buttonFlows: {
      off: makeFlow('off', { message: null }),
      on: makeFlow('on'),
    },
  });
  assert.equal(codes(emptyFlow).includes('DISABLED_HAS_FLOW'), false);
});

test('الفاحص: التعطيل على زر reply يعطي DISABLED_REPLY_UNSUPPORTED', () => {
  const bot = makeBot({
    replyButtons: [
      makeButton({ id: 'r', type: 'reply', text: 'رد', actionType: 'none', disabled: true }),
    ],
  });
  assert.ok(codes(bot).includes('DISABLED_REPLY_UNSUPPORTED'));
});

test('الفاحص: كل أزرار القائمة معطلة تعطي ALL_BUTTONS_DISABLED، وبعضها فقط لا يعطيها', () => {
  const allOff = makeBot({
    inlineButtons: [
      makeButton({ id: 'a', text: 'أ', disabled: true }),
      makeButton({ id: 'b', text: 'ب', order: 1, disabled: true }),
    ],
  });
  const issue = analyzeBot(allOff).issues.find((i) => i.code === 'ALL_BUTTONS_DISABLED');
  assert.ok(issue);
  assert.equal(issue!.severity, 'warning');

  const someOff = makeBot({
    inlineButtons: [
      makeButton({ id: 'a', text: 'أ', disabled: true }),
      makeButton({ id: 'b', text: 'ب', order: 1 }),
    ],
    buttonFlows: { b: makeFlow('b') },
  });
  assert.equal(codes(someOff).includes('ALL_BUTTONS_DISABLED'), false);
});

test('الفاحص: الأزرار المعطلة لا تُحتسب في تكرار callback_data ولا طوله', () => {
  const long = 'x'.repeat(80);
  const bot = makeBot({
    inlineButtons: [
      makeButton({ id: 'a', text: 'أ', callbackData: 'same', disabled: true }),
      makeButton({ id: 'b', text: 'ب', callbackData: 'same', order: 1, disabled: true }),
      makeButton({ id: 'c', text: 'ج', callbackData: long, order: 2, disabled: true }),
      makeButton({ id: 'd', text: 'د', order: 3 }),
    ],
    buttonFlows: { d: makeFlow('d') },
  });
  const found = codes(bot);
  assert.equal(found.includes('DUPLICATE_CALLBACK'), false);
  assert.equal(found.includes('CALLBACK_TOO_LONG'), false);
});

test('الفاحص: الزر الفعّال ما زال يُفحص كالسابق (لا انحدار)', () => {
  const bot = makeBot({
    inlineButtons: [makeButton({ id: 'u', text: 'رابط', actionType: 'url', url: '' })],
  });
  assert.ok(codes(bot).includes('URL_MISSING'));
});

test('الفاحص: بوت قديم بلا حقل disabled لا يظهر فيه أي من الرموز الجديدة', () => {
  const bot = makeBot({
    inlineButtons: [makeButton({ id: 'a', text: 'أ' })],
    replyButtons: [makeButton({ id: 'r', type: 'reply', text: 'رد', actionType: 'none' })],
    buttonFlows: { a: makeFlow('a') },
  });
  const found = codes(bot);
  assert.equal(found.includes('DISABLED_HAS_FLOW'), false);
  assert.equal(found.includes('DISABLED_REPLY_UNSUPPORTED'), false);
  assert.equal(found.includes('ALL_BUTTONS_DISABLED'), false);
});

// ---------------------------------------------------------------------------
// استيراد/تصدير JSON
// ---------------------------------------------------------------------------

test('استيراد payload رسمي من Bot API يقرأ disabled:{} كزر معطل', () => {
  const payload = JSON.stringify({
    chat_id: 1,
    text: 'مرحباً',
    reply_markup: {
      inline_keyboard: [
        [
          { text: 'مفعل', callback_data: 'go' },
          { text: 'معطل', disabled: {} },
        ],
      ],
    },
  });
  const res = parseBotDesignJson(payload);
  assert.equal(res.valid, true);
  const [enabled, off] = res.blueprint!.inlineButtons!;
  assert.equal(enabled.disabled, undefined);
  assert.equal(off.disabled, true);
  assert.equal(off.text, 'معطل');
});

test('استيراد صيغة TeleCraft يقبل disabled:true ويتجاهل false وغير inline', () => {
  const json = JSON.stringify({
    name: 'بوت',
    startMessage: { text: 'مرحباً', isSaved: true, media: [] },
    inlineButtons: [
      { id: 'a', text: 'أ', type: 'inline', actionType: 'flow', row: 0, order: 0, disabled: true },
      { id: 'b', text: 'ب', type: 'inline', actionType: 'flow', row: 0, order: 1, disabled: false },
    ],
    replyButtons: [
      { id: 'r', text: 'رد', type: 'reply', actionType: 'none', row: 0, order: 0, disabled: true },
    ],
    buttonFlows: {},
  });
  const res = parseBotDesignJson(json);
  assert.equal(res.valid, true);
  assert.equal(res.blueprint!.inlineButtons![0].disabled, true);
  assert.equal(res.blueprint!.inlineButtons![1].disabled, undefined);
  assert.equal(res.blueprint!.replyButtons![0].disabled, undefined);
});

test('التصدير ثم الاستيراد يحفظ حالة التعطيل (ذهاب وإياب)', () => {
  const bot = makeBot({
    inlineButtons: [
      makeButton({ id: 'a', text: 'أ', disabled: true }),
      makeButton({ id: 'b', text: 'ب', order: 1 }),
    ],
  });
  const res = parseBotDesignJson(exportBotDesignJson(bot));
  assert.equal(res.valid, true);
  const byId = Object.fromEntries(res.blueprint!.inlineButtons!.map((b) => [b.id, b]));
  assert.equal(byId.a.disabled, true);
  assert.equal(byId.b.disabled, undefined);
});
