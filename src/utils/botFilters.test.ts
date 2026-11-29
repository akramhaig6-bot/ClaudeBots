import test from 'node:test';
import assert from 'node:assert/strict';
import {
  countBotButtons,
  filterAndSortBots,
  getBotStatus,
  normalizeSearchText,
  summarizeBots,
} from './botFilters';
import { buildCloneBlueprint, generateCloneName } from './botClone';
import type { BotButton, BotConfig } from '../types/bot';

function btn(id: string): BotButton {
  return { id, text: id, type: 'inline', actionType: 'none', row: 0, order: 0 };
}

function bot(overrides: Partial<BotConfig> & { id: string; name: string }): BotConfig {
  return {
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    isConnected: false,
    startMessage: { text: '', isSaved: false, media: [] },
    inlineButtons: [],
    replyButtons: [],
    buttonFlows: {},
    ...overrides,
  };
}

const sample = (): BotConfig[] => [
  bot({
    id: 'a',
    name: 'متجر الأزياء',
    token: 't1',
    isConnected: true,
    botUsername: 'fashion_bot',
    updatedAt: '2026-03-01T00:00:00.000Z',
    inlineButtons: [btn('1'), btn('2')],
  }),
  bot({
    id: 'b',
    name: 'Support Bot',
    token: 't2',
    isConnected: false,
    createdAt: '2026-02-01T00:00:00.000Z',
    updatedAt: '2026-02-01T00:00:00.000Z',
    replyButtons: [btn('3')],
    buttonFlows: {
      '3': {
        id: '3',
        buttonId: '3',
        message: null,
        media: [],
        subButtons: [btn('s1'), btn('s2'), btn('s3')],
      },
    },
  }),
  bot({ id: 'c', name: 'مسودة', updatedAt: '2026-01-15T00:00:00.000Z' }),
];

test('normalizeSearchText يوحّد الألف والياء والتاء المربوطة ويزيل التشكيل', () => {
  assert.equal(normalizeSearchText('أَزياء'), 'ازياء');
  assert.equal(normalizeSearchText('مكتبة'), 'مكتبه');
  assert.equal(normalizeSearchText('على'), 'علي');
  assert.equal(normalizeSearchText('  Hello   World '), 'hello world');
  assert.equal(normalizeSearchText(null), '');
});

test('countBotButtons يجمع الرئيسية والفرعية', () => {
  const [, support] = sample();
  assert.equal(countBotButtons(support), 4);
});

test('getBotStatus يميز المتصل وغير المتصل والمسودة', () => {
  const [a, b, c] = sample();
  assert.equal(getBotStatus(a), 'connected');
  assert.equal(getBotStatus(b), 'disconnected');
  assert.equal(getBotStatus(c), 'draft');
});

test('البحث يطابق الاسم واسم المستخدم دون حساسية للأحرف أو الهمزات', () => {
  const bots = sample();
  const run = (query: string) =>
    filterAndSortBots(bots, { query, status: 'all', sort: 'name' }).map((b) => b.id);

  assert.deepEqual(run('ازياء'), ['a']);
  assert.deepEqual(run('fashion'), ['a']);
  assert.deepEqual(run('SUPPORT'), ['b']);
  assert.deepEqual(run('bot'), ['a', 'b'].sort());
  assert.deepEqual(run('غير موجود'), []);
  assert.equal(run('').length, 3);
});

test('البحث بعدة كلمات يتطلب وجودها كلها', () => {
  const bots = sample();
  const ids = filterAndSortBots(bots, { query: 'support bot', status: 'all', sort: 'name' }).map(
    (b) => b.id
  );
  assert.deepEqual(ids, ['b']);
  assert.equal(
    filterAndSortBots(bots, { query: 'support متجر', status: 'all', sort: 'name' }).length,
    0
  );
});

test('التصفية حسب الحالة', () => {
  const bots = sample();
  const ids = (status: 'connected' | 'disconnected' | 'draft') =>
    filterAndSortBots(bots, { query: '', status, sort: 'name' }).map((b) => b.id);
  assert.deepEqual(ids('connected'), ['a']);
  assert.deepEqual(ids('disconnected'), ['b']);
  assert.deepEqual(ids('draft'), ['c']);
});

test('الترتيب حسب التعديل والإنشاء والأزرار', () => {
  const bots = sample();
  const order = (sort: 'updated' | 'created' | 'buttons') =>
    filterAndSortBots(bots, { query: '', status: 'all', sort }).map((b) => b.id);
  assert.deepEqual(order('updated'), ['a', 'b', 'c']);
  assert.deepEqual(order('created'), ['b', 'a', 'c'].sort((x, y) => {
    const t = (id: string) => Date.parse(bots.find((b) => b.id === id)!.createdAt);
    return t(y) - t(x) || x.localeCompare(y);
  }));
  assert.deepEqual(order('buttons'), ['b', 'a', 'c']);
});

test('filterAndSortBots لا يعدّل المصفوفة الأصلية', () => {
  const bots = sample();
  const before = bots.map((b) => b.id);
  filterAndSortBots(bots, { query: '', status: 'all', sort: 'name' });
  assert.deepEqual(
    bots.map((b) => b.id),
    before
  );
});

test('summarizeBots يحسب الإجماليات', () => {
  const s = summarizeBots(sample());
  assert.deepEqual(s, {
    total: 3,
    connected: 1,
    disconnected: 1,
    draft: 1,
    buttons: 6,
    flows: 1,
  });
});

test('generateCloneName يولّد أسماء غير مكررة', () => {
  assert.equal(generateCloneName('متجر', []), 'متجر (نسخة)');
  assert.equal(generateCloneName('متجر', ['متجر (نسخة)']), 'متجر (نسخة 2)');
  assert.equal(generateCloneName('متجر', ['متجر (نسخة)', 'متجر (نسخة 2)']), 'متجر (نسخة 3)');
  // نسخ من نسخة لا تتراكم فيها اللواحق
  assert.equal(generateCloneName('متجر (نسخة)', ['متجر (نسخة)']), 'متجر (نسخة 2)');
  assert.equal(generateCloneName('', []), 'بوت (نسخة)');
});

test('buildCloneBlueprint ينسخ التصميم ويستبعد هوية الاتصال', () => {
  const original = bot({
    id: 'orig',
    name: 'الأصل',
    token: 'secret-token',
    isConnected: true,
    botUsername: 'orig_bot',
    botFirstName: 'Orig',
    connectionError: 'x',
    capabilities: { canJoinGroups: true },
    startMessage: { text: 'مرحباً', isSaved: true, media: [] },
    inlineButtons: [btn('1')],
    buttonFlows: {
      '1': { id: '1', buttonId: '1', message: { text: 'رد', isSaved: true }, media: [], subButtons: [] },
    },
    commands: [{ command: 'help', description: 'مساعدة' }],
  });

  const blueprint = buildCloneBlueprint(original, ['الأصل']);

  assert.equal(blueprint.name, 'الأصل (نسخة)');
  for (const key of [
    'id',
    'createdAt',
    'updatedAt',
    'token',
    'isConnected',
    'botUsername',
    'botFirstName',
    'connectionError',
    'capabilities',
  ] as const) {
    assert.equal(key in blueprint, false, `يجب ألا تحتوي النسخة على ${key}`);
  }
  assert.equal(blueprint.startMessage?.text, 'مرحباً');
  assert.equal(blueprint.inlineButtons?.length, 1);
  assert.equal(blueprint.commands?.[0].command, 'help');
  assert.equal(blueprint.buttonFlows?.['1'].buttonId, '1');
});

test('النسخة مستقلة تماماً عن الأصل (نسخ عميق)', () => {
  const original = bot({
    id: 'orig',
    name: 'الأصل',
    inlineButtons: [btn('1')],
    startMessage: { text: 'أصلي', isSaved: true, media: [] },
  });
  const blueprint = buildCloneBlueprint(original, []);

  blueprint.inlineButtons![0].text = 'تغيّر';
  blueprint.startMessage!.text = 'تغيّر';

  assert.equal(original.inlineButtons[0].text, '1');
  assert.equal(original.startMessage.text, 'أصلي');
});
