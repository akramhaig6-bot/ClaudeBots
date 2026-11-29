import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildFlowStackFor,
  findButtonExact,
  resolveContentTab,
  resolveFlowStack,
} from './editorNavigation';
import type { BotButton, BotConfig, ButtonFlow } from '../types/bot';

function btn(id: string, overrides: Partial<BotButton> = {}): BotButton {
  return { id, text: id, type: 'inline', actionType: 'flow', row: 0, order: 0, ...overrides };
}

function flow(buttonId: string, subButtons: BotButton[] = []): ButtonFlow {
  return {
    id: buttonId,
    buttonId,
    message: { text: 'x', isSaved: true },
    media: [],
    subButtons,
  };
}

function makeBot(overrides: Partial<BotConfig> = {}): BotConfig {
  return {
    id: 'bot',
    name: 'Bot',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    startMessage: { text: 'hi', isSaved: true, media: [] },
    inlineButtons: [],
    replyButtons: [],
    buttonFlows: {},
    ...overrides,
  };
}

// root -> child -> grand
const nestedBot = () =>
  makeBot({
    inlineButtons: [btn('root')],
    buttonFlows: {
      root: flow('root', [btn('child', { type: 'inline' })]),
      child: flow('child', [btn('grand')]),
      grand: flow('grand'),
    },
  });

test('findButtonExact يطابق المعرّف فقط ولا يخلط مع callbackData', () => {
  const bot = makeBot({
    inlineButtons: [btn('a', { callbackData: 'b' }), btn('b', { order: 1 })],
  });
  assert.equal(findButtonExact(bot, 'b')?.button.id, 'b');
  assert.equal(findButtonExact(bot, 'missing'), null);
});

test('findButtonExact يجد الأزرار الفرعية ويُرجع معرّف تدفق الأب', () => {
  const found = findButtonExact(nestedBot(), 'grand');
  assert.equal(found?.button.id, 'grand');
  assert.equal(found?.parentFlowId, 'child');
});

test('resolveFlowStack يحدّث العناصر من البوت الحالي', () => {
  const bot = makeBot({ inlineButtons: [btn('root', { text: 'الاسم الجديد' })] });
  const resolved = resolveFlowStack(bot, [btn('root', { text: 'الاسم القديم' })]);
  assert.equal(resolved[0].text, 'الاسم الجديد');
});

test('resolveFlowStack يُسقط الزر المحذوف بدل الاحتفاظ بنسخة شبح', () => {
  const bot = makeBot({ inlineButtons: [] });
  assert.deepEqual(resolveFlowStack(bot, [btn('deleted')]), []);
});

test('resolveFlowStack يقتطع المكدس عند أول زر مفقود ويُبقي ما قبله', () => {
  const bot = nestedBot();
  const stack = [btn('root'), btn('child'), btn('ghost'), btn('grand')];
  assert.deepEqual(
    resolveFlowStack(bot, stack).map((b) => b.id),
    ['root', 'child']
  );
});

test('resolveFlowStack مع مكدس فارغ يُرجع مصفوفة فارغة', () => {
  assert.deepEqual(resolveFlowStack(nestedBot(), []), []);
});

test('buildFlowStackFor يبني مسار الأجداد من الجذر إلى الزر', () => {
  const stack = buildFlowStackFor(nestedBot(), btn('grand'));
  assert.deepEqual(
    stack.map((b) => b.id),
    ['root', 'child', 'grand']
  );
});

test('buildFlowStackFor لزر من المستوى الأعلى يُرجع الزر وحده', () => {
  assert.deepEqual(
    buildFlowStackFor(nestedBot(), btn('root')).map((b) => b.id),
    ['root']
  );
});

test('buildFlowStackFor لزر غير موجود يتراجع إلى الزر نفسه (إغلاق قديم قبل وصول الحفظ)', () => {
  const stack = buildFlowStackFor(nestedBot(), btn('brand_new'));
  assert.deepEqual(
    stack.map((b) => b.id),
    ['brand_new']
  );
});

test('buildFlowStackFor آمن ضد الحلقات في البيانات', () => {
  // a داخل تدفق b، و b داخل تدفق a
  const bot = makeBot({
    buttonFlows: {
      a: flow('a', [btn('b')]),
      b: flow('b', [btn('a')]),
    },
  });
  const stack = buildFlowStackFor(bot, btn('a'));
  assert.ok(stack.length <= 2);
  assert.equal(new Set(stack.map((b) => b.id)).size, stack.length);
});

test('resolveContentTab: المحاكي يُبقي آخر محتوى مفتوح بدل رسالة البداية', () => {
  assert.equal(resolveContentTab('simulator', 'buttons', false), 'buttons');
  assert.equal(resolveContentTab('simulator', 'health', false), 'health');
  assert.equal(resolveContentTab('simulator', 'flow', true), 'flow');
});

test('resolveContentTab: تدفق بلا زر صالح يعود إلى الأزرار', () => {
  assert.equal(resolveContentTab('flow', 'start', false), 'buttons');
  assert.equal(resolveContentTab('simulator', 'flow', false), 'buttons');
});

test('resolveContentTab: التبويبات العادية كما هي، والاحتياط عند الغموض هو البداية', () => {
  assert.equal(resolveContentTab('token', 'start', false), 'token');
  assert.equal(resolveContentTab('flow', 'start', true), 'flow');
  assert.equal(resolveContentTab('simulator', 'simulator', false), 'start');
});
