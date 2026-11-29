import test from 'node:test';
import assert from 'node:assert/strict';
import { analyzeBot, stripInvisible, utf8ByteLength } from './botHealthCheck';
import type { BotButton, BotConfig, ButtonFlow } from '../types/bot';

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

function makeButton(overrides: Partial<BotButton> = {}): BotButton {
  return {
    id: 'btn_1',
    text: 'زر',
    type: 'inline',
    actionType: 'none',
    row: 0,
    order: 0,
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

test('بوت سليم لا ينتج مشاكل ودرجته 100', () => {
  const report = analyzeBot(makeBot());
  assert.equal(report.issues.length, 0);
  assert.equal(report.score, 100);
});

test('stripInvisible يزيل محارف الاتجاه ويكشف النص الفارغ', () => {
  assert.equal(stripInvisible('‎ ‏'), '');
  assert.equal(stripInvisible('  أ  '), 'أ');
  assert.equal(stripInvisible(undefined), '');
});

test('utf8ByteLength يعد البايتات لا الأحرف', () => {
  assert.equal(utf8ByteLength('abc'), 3);
  assert.equal(utf8ByteLength('أ'), 2);
});

test('يكتشف غياب التوكن وعدم الاتصال', () => {
  assert.ok(codes(makeBot({ token: undefined, isConnected: false })).includes('NO_TOKEN'));
  const notConnected = analyzeBot(makeBot({ isConnected: false, connectionError: 'خطأ ما' }));
  assert.equal(notConnected.issues[0].code, 'NOT_CONNECTED');
  assert.equal(notConnected.issues[0].severity, 'info');
});

test('يكتشف رسالة بداية فارغة أو أطول من الحد', () => {
  const empty = makeBot({ startMessage: { text: '‎', isSaved: false, media: [] } });
  assert.ok(codes(empty).includes('START_EMPTY'));

  const long = makeBot({ startMessage: { text: 'x'.repeat(4097), isSaved: true, media: [] } });
  assert.ok(codes(long).includes('TEXT_TOO_LONG'));

  const skipped = makeBot({ startMessage: { text: '', isSaved: true, skipMessage: true, media: [] } });
  assert.ok(!codes(skipped).includes('START_EMPTY'));
});

test('يكتشف زراً بنص فارغ ويقبل الزر الذي له إيموجي مخصص', () => {
  assert.ok(codes(makeBot({ inlineButtons: [makeButton({ text: '‎' })] })).includes('BUTTON_EMPTY_TEXT'));
  assert.ok(
    !codes(makeBot({ inlineButtons: [makeButton({ text: '', customEmojiId: '123' })] })).includes(
      'BUTTON_EMPTY_TEXT'
    )
  );
});

test('يكتشف callback_data الطويل بالبايت وليس بعدد الأحرف', () => {
  // 33 حرفاً عربياً = 66 بايت > 64 رغم أن عدد الأحرف أقل من 64
  const bot = makeBot({ inlineButtons: [makeButton({ callbackData: 'أ'.repeat(33) })] });
  assert.ok(codes(bot).includes('CALLBACK_TOO_LONG'));

  const ok = makeBot({ inlineButtons: [makeButton({ callbackData: 'أ'.repeat(32) })] });
  assert.ok(!codes(ok).includes('CALLBACK_TOO_LONG'));
});

test('يكتشف callback_data مكرراً بين أزرار مختلفة', () => {
  const bot = makeBot({
    inlineButtons: [
      makeButton({ id: 'a', callbackData: 'same', text: 'أ' }),
      makeButton({ id: 'b', callbackData: 'same', text: 'ب', order: 1 }),
    ],
  });
  assert.ok(codes(bot).includes('DUPLICATE_CALLBACK'));
});

test('يتحقق من روابط الأزرار وتطبيقات الويب', () => {
  const bot = makeBot({
    inlineButtons: [
      makeButton({ id: 'a', actionType: 'url', url: '' }),
      makeButton({ id: 'b', actionType: 'url', url: 'not a url', order: 1 }),
      makeButton({ id: 'c', actionType: 'url', url: 'javascript:alert(1)', order: 2 }),
      makeButton({ id: 'd', actionType: 'url', url: 'https://example.com', order: 3 }),
      makeButton({ id: 'e', actionType: 'url', url: 'tg://resolve?domain=x', order: 4 }),
      makeButton({ id: 'f', actionType: 'web_app', webAppUrl: 'http://example.com', order: 5 }),
      makeButton({ id: 'g', actionType: 'web_app', webAppUrl: 'https://example.com', order: 6 }),
    ],
  });
  const found = codes(bot);
  assert.equal(found.filter((c) => c === 'URL_MISSING').length, 1);
  assert.equal(found.filter((c) => c === 'URL_INVALID').length, 2);
  assert.equal(found.filter((c) => c === 'WEBAPP_NOT_HTTPS').length, 1);
});

test('يتحقق من نص زر النسخ', () => {
  const bot = makeBot({
    inlineButtons: [
      makeButton({ id: 'a', actionType: 'copy_text', copyText: '  ' }),
      makeButton({ id: 'b', actionType: 'copy_text', copyText: 'x'.repeat(257), order: 1 }),
    ],
  });
  const found = codes(bot);
  assert.ok(found.includes('COPY_TEXT_EMPTY'));
  assert.ok(found.includes('COPY_TEXT_TOO_LONG'));
});

test('يكتشف الصف الأعرض من 8 أزرار وأكثر من 100 زر بلا تقسيم', () => {
  const wide = Array.from({ length: 9 }, (_, i) =>
    makeButton({ id: `w${i}`, text: `زر ${i}`, row: 0, order: i })
  );
  assert.ok(codes(makeBot({ inlineButtons: wide })).includes('ROW_TOO_WIDE'));

  const many = Array.from({ length: 101 }, (_, i) =>
    makeButton({ id: `m${i}`, text: `زر ${i}`, row: i, order: 0 })
  );
  assert.ok(codes(makeBot({ inlineButtons: many })).includes('TOO_MANY_BUTTONS'));

  const paginated = makeBot({
    inlineButtons: many,
    inlinePagination: {
      enabled: true,
      mode: 'auto',
      itemsPerPage: 6,
      navigation: {
        showPrevNext: true,
        prevText: 'السابق',
        nextText: 'التالي',
        showFirstLast: false,
        firstText: '«',
        lastText: '»',
        position: 'bottom',
      },
      indicator: { enabled: false, template: '', showInNavigationBar: false },
    },
  });
  assert.ok(!codes(paginated).includes('TOO_MANY_BUTTONS'));
});

test('زر تدفق بلا رد يعطي تحذيراً، ويختفي عند وجود التدفق أو skipFlow', () => {
  const noFlow = makeBot({ inlineButtons: [makeButton({ actionType: 'flow' })] });
  assert.ok(codes(noFlow).includes('FLOW_MISSING'));

  const withFlow = makeBot({
    inlineButtons: [makeButton({ actionType: 'flow' })],
    buttonFlows: { btn_1: makeFlow('btn_1') },
  });
  assert.ok(!codes(withFlow).includes('FLOW_MISSING'));

  const skipped = makeBot({ inlineButtons: [makeButton({ actionType: 'flow', skipFlow: true })] });
  assert.ok(!codes(skipped).includes('FLOW_MISSING'));
});

test('يكتشف التدفق اليتيم والتدفق الفارغ', () => {
  const orphan = makeBot({ buttonFlows: { ghost: makeFlow('ghost') } });
  assert.ok(codes(orphan).includes('ORPHAN_FLOW'));

  const empty = makeBot({
    inlineButtons: [makeButton({ actionType: 'flow' })],
    buttonFlows: { btn_1: makeFlow('btn_1', { message: { text: '', isSaved: false } }) },
  });
  assert.ok(codes(empty).includes('FLOW_EMPTY'));

  const hasSubs = makeBot({
    inlineButtons: [makeButton({ actionType: 'flow' })],
    buttonFlows: {
      btn_1: makeFlow('btn_1', {
        message: { text: '', isSaved: false },
        subButtons: [makeButton({ id: 'sub_1', text: 'فرعي', parentId: 'btn_1' })],
      }),
    },
  });
  assert.ok(!codes(hasSubs).includes('FLOW_EMPTY'));
});

test('يتحقق من إجراءات الاستطلاع وأهداف التدفقات', () => {
  const bot = makeBot({
    inlineButtons: [makeButton({ actionType: 'flow' })],
    buttonFlows: {
      btn_1: makeFlow('btn_1', {
        actions: [
          {
            id: 'a1',
            type: 'send_poll',
            enabled: true,
            order: 0,
            config: { pollQuestion: 'سؤال', pollOptions: ['واحد'] },
          },
          {
            id: 'a2',
            type: 'send_poll',
            enabled: true,
            order: 1,
            config: { pollQuestion: 'اختبار', pollType: 'quiz', pollOptions: ['أ', 'ب'] },
          },
          { id: 'a3', type: 'jump_to_flow', enabled: true, order: 2, config: { targetFlowId: 'nope' } },
          {
            id: 'a4',
            type: 'send_poll',
            enabled: false,
            order: 3,
            config: { pollQuestion: '', pollOptions: [] },
          },
        ],
      }),
    },
  });
  const found = codes(bot);
  assert.equal(found.filter((c) => c === 'POLL_INVALID').length, 2);
  assert.ok(found.includes('ACTION_TARGET_MISSING'));
});

test('يتحقق من الأوامر: الاسم والوصف والتكرار والهدف', () => {
  const bot = makeBot({
    commands: [
      { command: '/Start', description: 'بدء' },
      { command: 'help', description: '' },
      { command: 'help', description: 'مساعدة', targetFlowId: 'missing' },
      { command: 'ok_cmd', description: 'سليم' },
    ],
  });
  const found = codes(bot);
  assert.ok(found.includes('COMMAND_INVALID'));
  assert.ok(found.includes('COMMAND_DESC_INVALID'));
  assert.ok(found.includes('COMMAND_DUPLICATE'));
  assert.ok(found.includes('COMMAND_TARGET_MISSING'));
});

test('يتحقق من أطوال الملف التعريفي', () => {
  const bot = makeBot({
    profile: { shortDescription: 'x'.repeat(121), description: 'y'.repeat(513) },
  });
  assert.equal(codes(bot).filter((c) => c === 'PROFILE_TOO_LONG').length, 2);
});

test('الأخطاء تُرتب قبل التحذيرات والدرجة تنخفض حسب الخطورة', () => {
  const bot = makeBot({
    token: undefined,
    isConnected: false,
    inlineButtons: [makeButton({ text: '‎' })],
  });
  const report = analyzeBot(bot);
  assert.equal(report.issues[0].severity, 'error');
  assert.equal(report.counts.error, 1);
  assert.equal(report.counts.warning, 1);
  assert.equal(report.score, 100 - 15 - 5);
  assert.equal(report.stats.buttons, 1);
});

test('معرّفات المشاكل فريدة حتى عند تكرار نفس المشكلة', () => {
  const bot = makeBot({
    inlineButtons: [
      makeButton({ id: 'a', text: '‎' }),
      makeButton({ id: 'b', text: '‏', order: 1 }),
    ],
  });
  const ids = analyzeBot(bot).issues.map((i) => i.id);
  assert.equal(new Set(ids).size, ids.length);
});

test('يعمل مع بوت ناقص الحقول دون أن يرمي استثناء', () => {
  const sparse = { id: 'x', name: 'x' } as unknown as BotConfig;
  assert.doesNotThrow(() => analyzeBot(sparse));
});
