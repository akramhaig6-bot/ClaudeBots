import type { BotButton, BotConfig } from '../types/bot';

/**
 * منطق التنقل في المحرر (تبويبات + مكدس التدفقات) كدوال نقية قابلة للاختبار.
 * سبب وجوده: BotEditor كان يحتفظ بنسخ قديمة من الأزرار في مكدس التدفقات، ويعرض قسم «رسالة
 * البداية» بالخطأ عند فتح المحاكي أثناء تعديل تدفق، ولا يبني مسار الأجداد عند فتح زر فرعي.
 */

export type EditorViewTab =
  | 'start'
  | 'buttons'
  | 'token'
  | 'bot_settings'
  | 'flow'
  | 'simulator'
  | 'health';

/**
 * بحث صارم بالمعرّف فقط. (findButtonById يطابق callbackData أيضاً وهو مناسب لمسار الضغطات،
 * لكنه قد يُرجع زراً آخر عند حل مكدس التنقل إذا تطابق callbackData مع معرّف زر مختلف.)
 */
export function findButtonExact(
  bot: BotConfig,
  buttonId: string
): { button: BotButton; parentFlowId?: string } | null {
  const inline = bot.inlineButtons?.find((b) => b.id === buttonId);
  if (inline) return { button: inline };

  const reply = bot.replyButtons?.find((b) => b.id === buttonId);
  if (reply) return { button: reply };

  for (const [flowId, flow] of Object.entries(bot.buttonFlows || {})) {
    const sub = flow?.subButtons?.find((b) => b.id === buttonId);
    if (sub) return { button: sub, parentFlowId: flowId };
  }
  return null;
}

/**
 * يحدّث كل عنصر في المكدس من بيانات البوت الحالية. إذا حُذف زر (من المحاكي أو من محرر آخر أو
 * بعد استعادة نسخة) يُقتطع المكدس عند أول زر مفقود بدل الاحتفاظ بنسخة «شبح» تُنشئ تدفقاً يتيماً
 * عند أي حفظ.
 */
export function resolveFlowStack(bot: BotConfig, stack: BotButton[]): BotButton[] {
  const resolved: BotButton[] = [];
  for (const entry of stack) {
    const found = findButtonExact(bot, entry.id);
    if (!found) break;
    resolved.push(found.button);
  }
  return resolved;
}

/**
 * يبني مكدس التنقل لزر معيّن من الجذر إلى الزر نفسه، فيفتح الزر الفرعي من المحاكي بمسار صحيح
 * ويعود زر «رجوع» إلى تدفق الأب بدل القفز إلى قائمة الأزرار الرئيسية. آمن ضد الحلقات.
 */
export function buildFlowStackFor(bot: BotConfig, button: BotButton): BotButton[] {
  const chain: BotButton[] = [];
  const visited = new Set<string>();
  let current: BotButton | null = findButtonExact(bot, button.id)?.button ?? button;
  let parentId: string | undefined = findButtonExact(bot, button.id)?.parentFlowId;

  while (current && !visited.has(current.id)) {
    visited.add(current.id);
    chain.unshift(current);
    if (!parentId) break;
    const parent = findButtonExact(bot, parentId);
    current = parent?.button ?? null;
    parentId = parent?.parentFlowId;
  }
  return chain;
}

/**
 * التبويب الذي يحدد محتوى عمود المحرر. المحاكي يُعرض بجانب المحرر وليس بديلاً عنه، فعند اختياره
 * يبقى آخر محتوى مفتوح (بما فيه تدفق مفتوح). وإذا طلب 'flow' دون تدفق صالح نعود إلى الأزرار.
 */
export function resolveContentTab(
  currentTab: EditorViewTab,
  lastContentTab: EditorViewTab,
  hasFlow: boolean
): Exclude<EditorViewTab, 'simulator'> {
  const base = currentTab === 'simulator' ? lastContentTab : currentTab;
  const tab = base === 'simulator' ? 'start' : base;
  return tab === 'flow' && !hasFlow ? 'buttons' : tab;
}
