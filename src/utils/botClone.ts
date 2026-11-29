import type { BotConfig } from '../types/bot';

const CLONE_SUFFIX = 'نسخة';

/**
 * يولّد اسماً غير مكرر للنسخة: «الاسم (نسخة)» ثم «الاسم (نسخة 2)» وهكذا.
 * إذا كان الاسم الأصلي نفسه نسخة («X (نسخة)») تُبنى النسخة التالية على «X».
 */
export function generateCloneName(originalName: string, existingNames: string[]): string {
  const base =
    (originalName || 'بوت')
      .replace(new RegExp(`\\s*\\(${CLONE_SUFFIX}(?:\\s+\\d+)?\\)\\s*$`), '')
      .trim() || 'بوت';
  const taken = new Set(existingNames.map((n) => (n || '').trim()));

  let candidate = `${base} (${CLONE_SUFFIX})`;
  let n = 2;
  while (taken.has(candidate)) {
    candidate = `${base} (${CLONE_SUFFIX} ${n})`;
    n++;
  }
  return candidate;
}

function deepClone<T>(value: T): T {
  if (typeof structuredClone === 'function') {
    return structuredClone(value);
  }
  return JSON.parse(JSON.stringify(value)) as T;
}

/**
 * يبني مخطط (blueprint) لنسخة جديدة من البوت يحتفظ بالتصميم كاملاً (الرسائل والأزرار
 * والتدفقات والأوامر والإعدادات) ويستبعد كل ما يخص هوية الاتصال: التوكن وحالة الاتصال
 * واسم المستخدم والقدرات التي يرجعها تيليجرام. معرفات الأزرار تبقى كما هي لأنها فريدة
 * داخل البوت الواحد فقط وتحافظ على ارتباط التدفقات بأزرارها.
 */
export function buildCloneBlueprint(bot: BotConfig, existingNames: string[]): Partial<BotConfig> {
  const copy = deepClone(bot) as Partial<BotConfig>;

  delete copy.id;
  delete copy.createdAt;
  delete copy.updatedAt;
  delete copy.token;
  delete copy.isConnected;
  delete copy.botUsername;
  delete copy.botFirstName;
  delete copy.connectionError;
  delete copy.capabilities;

  copy.name = generateCloneName(bot.name, existingNames);
  return copy;
}
