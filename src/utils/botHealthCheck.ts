import type { BotButton, BotConfig, ButtonFlow, FlowAction } from '../types/bot';

/**
 * فاحص صحة البوت: يحلل إعدادات البوت محلياً (بدون اتصال بتيليجرام) ويكشف
 * المشاكل التي ستسبب فشل الإرسال أو سلوكاً غير متوقع، قبل أن يراها المستخدمون.
 *
 * الحدود المستخدمة مأخوذة من توثيق Telegram Bot API:
 *  - نص الرسالة حتى 4096 حرفاً، وتعليق الوسائط حتى 1024 حرفاً.
 *  - callback_data حتى 64 بايت (UTF-8).
 *  - حتى 8 أزرار في الصف الواحد و100 زر في الرسالة لوحة inline.
 *  - copy_text حتى 256 حرفاً، والاستطلاع من 2 إلى 10 خيارات.
 *  - أسماء الأوامر 1-32 حرفاً (a-z, 0-9, _) والوصف 1-256 حرفاً.
 */

export type HealthSeverity = 'error' | 'warning' | 'info';

export type HealthTab = 'start' | 'buttons' | 'token' | 'bot_settings' | 'flow';

export type HealthIssueCode =
  | 'NO_TOKEN'
  | 'NOT_CONNECTED'
  | 'START_EMPTY'
  | 'TEXT_TOO_LONG'
  | 'CAPTION_TOO_LONG'
  | 'BUTTON_EMPTY_TEXT'
  | 'CALLBACK_TOO_LONG'
  | 'DUPLICATE_CALLBACK'
  | 'DUPLICATE_LABEL'
  | 'URL_MISSING'
  | 'URL_INVALID'
  | 'WEBAPP_NOT_HTTPS'
  | 'COPY_TEXT_EMPTY'
  | 'COPY_TEXT_TOO_LONG'
  | 'ROW_TOO_WIDE'
  | 'TOO_MANY_BUTTONS'
  | 'FLOW_MISSING'
  | 'FLOW_EMPTY'
  | 'ORPHAN_FLOW'
  | 'ACTION_TARGET_MISSING'
  | 'POLL_INVALID'
  | 'DISABLED_HAS_FLOW'
  | 'DISABLED_REPLY_UNSUPPORTED'
  | 'ALL_BUTTONS_DISABLED'
  | 'COMMAND_INVALID'
  | 'COMMAND_DUPLICATE'
  | 'COMMAND_DESC_INVALID'
  | 'COMMAND_TARGET_MISSING'
  | 'TOO_MANY_COMMANDS'
  | 'PROFILE_TOO_LONG';

export interface HealthIssue {
  /** معرّف ثابت يصلح كمفتاح في React */
  id: string;
  severity: HealthSeverity;
  code: HealthIssueCode;
  message: string;
  /** وصف مقروء لمكان المشكلة */
  location: string;
  /** التبويب الذي يمكن فتحه لإصلاح المشكلة */
  tab?: HealthTab;
  /** الزر المعني (لفتح تدفقه مباشرة عند الحاجة) */
  buttonId?: string;
}

export interface HealthStats {
  buttons: number;
  flows: number;
  commands: number;
}

export interface HealthReport {
  issues: HealthIssue[];
  counts: Record<HealthSeverity, number>;
  /** من 0 إلى 100 */
  score: number;
  stats: HealthStats;
}

export const TELEGRAM_LIMITS = {
  messageText: 4096,
  mediaCaption: 1024,
  callbackDataBytes: 64,
  inlineButtonsPerRow: 8,
  inlineButtonsPerMessage: 100,
  copyText: 256,
  pollMinOptions: 2,
  pollMaxOptions: 10,
  commandsMax: 100,
  commandNameMax: 32,
  commandDescMax: 256,
  shortDescriptionMax: 120,
  descriptionMax: 512,
} as const;

const INVISIBLE_CHARS = /[​-‏‪-‮⁠﻿]/g;

/** إزالة محارف الاتجاه/العرض الصفري التي تجعل النص يبدو فارغاً. */
export function stripInvisible(value: string | undefined | null): string {
  return (value ?? '').replace(INVISIBLE_CHARS, '').trim();
}

export function utf8ByteLength(value: string): number {
  return new TextEncoder().encode(value).length;
}

function isAllowedUrl(raw: string, protocols: string[]): boolean {
  try {
    const parsed = new URL(raw.trim());
    return protocols.includes(parsed.protocol);
  } catch {
    return false;
  }
}

interface ButtonScope {
  key: string;
  label: string;
  tab: HealthTab;
  buttonId?: string;
  buttons: BotButton[];
  paginated: boolean;
}

function collectScopes(bot: BotConfig): ButtonScope[] {
  const scopes: ButtonScope[] = [
    {
      key: 'main-inline',
      label: 'الأزرار الرئيسية (inline)',
      tab: 'buttons',
      buttons: bot.inlineButtons || [],
      paginated: Boolean(bot.inlinePagination?.enabled),
    },
    {
      key: 'main-reply',
      label: 'الأزرار الرئيسية (reply)',
      tab: 'buttons',
      buttons: bot.replyButtons || [],
      paginated: Boolean(bot.replyPagination?.enabled),
    },
  ];

  const allButtons = new Map<string, BotButton>();
  for (const b of scopes[0].buttons) allButtons.set(b.id, b);
  for (const b of scopes[1].buttons) allButtons.set(b.id, b);
  for (const flow of Object.values(bot.buttonFlows || {})) {
    for (const b of flow.subButtons || []) allButtons.set(b.id, b);
  }

  for (const [flowId, flow] of Object.entries(bot.buttonFlows || {})) {
    const owner = allButtons.get(flow.buttonId || flowId);
    scopes.push({
      key: `flow-${flowId}`,
      label: `تدفق «${stripInvisible(owner?.text) || flowId}»`,
      tab: 'flow',
      buttonId: flow.buttonId || flowId,
      buttons: flow.subButtons || [],
      paginated: Boolean(flow.pagination?.enabled),
    });
  }

  return scopes;
}

function hasFlowContent(flow: ButtonFlow): boolean {
  const hasText = Boolean(flow.message && !flow.message.skipMessage && stripInvisible(flow.message.text));
  const hasMedia = (flow.media || []).length > 0;
  const hasActions = (flow.actions || []).some((a) => a.enabled !== false);
  const hasSubButtons = (flow.subButtons || []).length > 0;
  return hasText || hasMedia || hasActions || hasSubButtons;
}

function checkAction(
  action: FlowAction,
  flowKey: string,
  location: string,
  knownTargets: Set<string>,
  push: (issue: Omit<HealthIssue, 'id'>) => void,
  buttonId?: string
) {
  if (action.enabled === false) return;
  const cfg = action.config || {};

  if ((action.type === 'open_flow' || action.type === 'jump_to_flow') && cfg.targetFlowId) {
    if (!knownTargets.has(cfg.targetFlowId)) {
      push({
        severity: 'warning',
        code: 'ACTION_TARGET_MISSING',
        message: 'إجراء يشير إلى تدفق غير موجود (ربما حُذف الزر المرتبط به).',
        location,
        tab: 'flow',
        buttonId,
      });
    }
  }

  if (action.type === 'send_message' || action.type === 'edit_message') {
    if (cfg.text && cfg.text.length > TELEGRAM_LIMITS.messageText) {
      push({
        severity: 'error',
        code: 'TEXT_TOO_LONG',
        message: `نص الإجراء ${cfg.text.length} حرفاً، والحد الأقصى ${TELEGRAM_LIMITS.messageText}.`,
        location,
        tab: 'flow',
        buttonId,
      });
    }
  }

  if (action.type === 'send_poll') {
    const options = (cfg.pollOptions || []).map((o) => stripInvisible(o)).filter(Boolean);
    const problems: string[] = [];
    if (!stripInvisible(cfg.pollQuestion)) problems.push('سؤال الاستطلاع فارغ');
    if (
      options.length < TELEGRAM_LIMITS.pollMinOptions ||
      options.length > TELEGRAM_LIMITS.pollMaxOptions
    ) {
      problems.push(
        `عدد الخيارات ${options.length} (المسموح ${TELEGRAM_LIMITS.pollMinOptions}-${TELEGRAM_LIMITS.pollMaxOptions})`
      );
    }
    if (
      cfg.pollType === 'quiz' &&
      (cfg.pollCorrectOptionIndex === undefined ||
        cfg.pollCorrectOptionIndex < 0 ||
        cfg.pollCorrectOptionIndex >= options.length)
    ) {
      problems.push('الإجابة الصحيحة في الاختبار غير محددة أو خارج الخيارات');
    }
    if (problems.length > 0) {
      push({
        severity: 'error',
        code: 'POLL_INVALID',
        message: `استطلاع غير صالح: ${problems.join('، ')}.`,
        location,
        tab: 'flow',
        buttonId,
      });
    }
  }
}

export function analyzeBot(bot: BotConfig): HealthReport {
  const issues: HealthIssue[] = [];
  const seenIds = new Map<string, number>();

  const push = (issue: Omit<HealthIssue, 'id'>) => {
    const base = `${issue.code}:${issue.location}:${issue.buttonId ?? ''}`;
    const n = (seenIds.get(base) ?? 0) + 1;
    seenIds.set(base, n);
    issues.push({ ...issue, id: n === 1 ? base : `${base}#${n}` });
  };

  const flows = bot.buttonFlows || {};
  const scopes = collectScopes(bot);

  // --- الاتصال ---
  if (!bot.token) {
    push({
      severity: 'warning',
      code: 'NO_TOKEN',
      message: 'لم يتم ربط توكن البوت بعد، لذلك لن يعمل البوت على تيليجرام.',
      location: 'الاتصال',
      tab: 'token',
    });
  } else if (!bot.isConnected) {
    push({
      severity: 'info',
      code: 'NOT_CONNECTED',
      message: bot.connectionError
        ? `البوت غير متصل: ${bot.connectionError}`
        : 'التوكن محفوظ لكن البوت غير متصل حالياً.',
      location: 'الاتصال',
      tab: 'token',
    });
  }

  // --- رسالة البداية ---
  const start = bot.startMessage;
  const startText = stripInvisible(start?.text);
  if (!start?.skipMessage && !startText && !(start?.media || []).length) {
    push({
      severity: 'warning',
      code: 'START_EMPTY',
      message: 'رسالة البداية فارغة، سيستقبل المستخدم رداً فارغاً عند إرسال /start.',
      location: 'رسالة البداية',
      tab: 'start',
    });
  }
  if ((start?.text || '').length > TELEGRAM_LIMITS.messageText) {
    push({
      severity: 'error',
      code: 'TEXT_TOO_LONG',
      message: `نص رسالة البداية ${start.text.length} حرفاً، والحد الأقصى ${TELEGRAM_LIMITS.messageText}.`,
      location: 'رسالة البداية',
      tab: 'start',
    });
  }
  for (const m of start?.media || []) {
    if ((m.caption || '').length > TELEGRAM_LIMITS.mediaCaption) {
      push({
        severity: 'error',
        code: 'CAPTION_TOO_LONG',
        message: `تعليق الوسائط ${m.caption!.length} حرفاً، والحد الأقصى ${TELEGRAM_LIMITS.mediaCaption}.`,
        location: 'رسالة البداية',
        tab: 'start',
      });
    }
  }

  // --- الأزرار ---
  const callbackOwners = new Map<string, string[]>();
  let totalButtons = 0;

  for (const scope of scopes) {
    totalButtons += scope.buttons.length;
    const labelCounts = new Map<string, number>();
    const rowCounts = new Map<number, number>();

    for (const btn of scope.buttons) {
      const where = scope.label;
      const text = stripInvisible(btn.text);
      const shown = text || btn.name || btn.id;

      if (!text && !btn.customEmojiId) {
        push({
          severity: 'error',
          code: 'BUTTON_EMPTY_TEXT',
          message: 'يوجد زر بدون نص، وتيليجرام يرفض الأزرار الفارغة.',
          location: where,
          tab: scope.tab,
          buttonId: scope.buttonId,
        });
      }

      if (text) {
        const dupKey = `${btn.type}:${text}`;
        labelCounts.set(dupKey, (labelCounts.get(dupKey) ?? 0) + 1);
      }

      if (btn.type === 'inline') {
        rowCounts.set(btn.row, (rowCounts.get(btn.row) ?? 0) + 1);
      }

      // Bot API 10.3: `disabled` خاص بأزرار inline (InlineKeyboardButton.disabled).
      if (btn.disabled === true) {
        if (btn.type !== 'inline') {
          push({
            severity: 'warning',
            code: 'DISABLED_REPLY_UNSUPPORTED',
            message: `الزر «${shown}» مُعلَّم كمعطل لكن أزرار Reply Keyboard لا تدعم التعطيل، وسيعمل كزر عادي.`,
            location: where,
            tab: scope.tab,
            buttonId: scope.buttonId,
          });
        } else {
          const ownFlow = flows[btn.id];
          if (
            btn.actionType === 'flow' &&
            !btn.skipFlow &&
            ownFlow &&
            ownFlow.flowMode !== 'skip' &&
            hasFlowContent(ownFlow)
          ) {
            push({
              severity: 'info',
              code: 'DISABLED_HAS_FLOW',
              message: `الزر «${shown}» معطل، لذلك لن يُنفَّذ تدفقه عبر هذا الزر ما دام معطلاً.`,
              location: where,
              tab: scope.tab,
              buttonId: scope.buttonId,
            });
          }
          // الزر المعطل لا يُرسل callback_data ولا حقل إجراء، فلا معنى لفحصهما.
          continue;
        }
      }

      const cb = btn.callbackData?.trim();
      if (cb) {
        const owners = callbackOwners.get(cb) ?? [];
        owners.push(`${where} ← ${shown}`);
        callbackOwners.set(cb, owners);

        if (btn.type === 'inline' && utf8ByteLength(cb) > TELEGRAM_LIMITS.callbackDataBytes) {
          push({
            severity: 'error',
            code: 'CALLBACK_TOO_LONG',
            message: `callback_data للزر «${shown}» يتجاوز ${TELEGRAM_LIMITS.callbackDataBytes} بايت.`,
            location: where,
            tab: scope.tab,
            buttonId: scope.buttonId,
          });
        }
      }

      switch (btn.actionType) {
        case 'url': {
          if (!btn.url?.trim()) {
            push({
              severity: 'error',
              code: 'URL_MISSING',
              message: `الزر «${shown}» من نوع رابط لكنه بلا عنوان URL.`,
              location: where,
              tab: scope.tab,
              buttonId: scope.buttonId,
            });
          } else if (!isAllowedUrl(btn.url, ['http:', 'https:', 'tg:'])) {
            push({
              severity: 'error',
              code: 'URL_INVALID',
              message: `رابط الزر «${shown}» غير صالح (يجب أن يبدأ بـ http:// أو https:// أو tg://).`,
              location: where,
              tab: scope.tab,
              buttonId: scope.buttonId,
            });
          }
          break;
        }
        case 'web_app': {
          if (!btn.webAppUrl?.trim() || !isAllowedUrl(btn.webAppUrl, ['https:'])) {
            push({
              severity: 'error',
              code: 'WEBAPP_NOT_HTTPS',
              message: `تطبيق الويب للزر «${shown}» يتطلب رابط HTTPS صالحاً.`,
              location: where,
              tab: scope.tab,
              buttonId: scope.buttonId,
            });
          }
          break;
        }
        case 'copy_text': {
          const copy = btn.copyText ?? '';
          if (!copy.trim()) {
            push({
              severity: 'error',
              code: 'COPY_TEXT_EMPTY',
              message: `الزر «${shown}» من نوع نسخ نص لكن النص فارغ.`,
              location: where,
              tab: scope.tab,
              buttonId: scope.buttonId,
            });
          } else if (copy.length > TELEGRAM_LIMITS.copyText) {
            push({
              severity: 'error',
              code: 'COPY_TEXT_TOO_LONG',
              message: `نص النسخ للزر «${shown}» ${copy.length} حرفاً، والحد الأقصى ${TELEGRAM_LIMITS.copyText}.`,
              location: where,
              tab: scope.tab,
              buttonId: scope.buttonId,
            });
          }
          break;
        }
        case 'flow': {
          if (!btn.skipFlow && !flows[btn.id]) {
            push({
              severity: 'warning',
              code: 'FLOW_MISSING',
              message: `الزر «${shown}» لا يملك رداً بعد، فلن يحدث شيء عند الضغط عليه.`,
              location: where,
              tab: scope.tab,
              buttonId: scope.buttonId,
            });
          }
          break;
        }
        default:
          break;
      }
    }

    for (const [key, count] of labelCounts) {
      if (count > 1) {
        push({
          severity: 'info',
          code: 'DUPLICATE_LABEL',
          message: `النص «${key.split(':').slice(1).join(':')}» مكرر ${count} مرات في نفس القائمة.`,
          location: scope.label,
          tab: scope.tab,
          buttonId: scope.buttonId,
        });
      }
    }

    for (const [row, count] of rowCounts) {
      if (count > TELEGRAM_LIMITS.inlineButtonsPerRow) {
        push({
          severity: 'error',
          code: 'ROW_TOO_WIDE',
          message: `الصف ${row + 1} يحتوي ${count} زراً، والحد الأقصى ${TELEGRAM_LIMITS.inlineButtonsPerRow} في الصف.`,
          location: scope.label,
          tab: scope.tab,
          buttonId: scope.buttonId,
        });
      }
    }

    const inlineCount = scope.buttons.filter((b) => b.type === 'inline').length;
    const disabledInlineCount = scope.buttons.filter(
      (b) => b.type === 'inline' && b.disabled === true
    ).length;
    if (inlineCount > 0 && disabledInlineCount === inlineCount) {
      push({
        severity: 'warning',
        code: 'ALL_BUTTONS_DISABLED',
        message: `كل أزرار inline في هذه القائمة (${inlineCount}) معطلة، فلن يستطيع المستخدم الضغط على أي منها.`,
        location: scope.label,
        tab: scope.tab,
        buttonId: scope.buttonId,
      });
    }
    if (!scope.paginated && inlineCount > TELEGRAM_LIMITS.inlineButtonsPerMessage) {
      push({
        severity: 'error',
        code: 'TOO_MANY_BUTTONS',
        message: `${inlineCount} زراً inline في رسالة واحدة، والحد الأقصى ${TELEGRAM_LIMITS.inlineButtonsPerMessage}. فعّل التقسيم على صفحات.`,
        location: scope.label,
        tab: scope.tab,
        buttonId: scope.buttonId,
      });
    }
  }

  for (const [cb, owners] of callbackOwners) {
    if (owners.length > 1) {
      push({
        severity: 'error',
        code: 'DUPLICATE_CALLBACK',
        message: `callback_data «${cb}» مستخدم في ${owners.length} أزرار (${owners.join('، ')})، وسيتعذر تمييزها.`,
        location: 'الأزرار',
        tab: 'buttons',
      });
    }
  }

  // --- التدفقات ---
  const buttonIds = new Set<string>();
  for (const scope of scopes) for (const b of scope.buttons) buttonIds.add(b.id);
  const knownTargets = new Set<string>([...Object.keys(flows), ...buttonIds]);

  for (const [flowId, flow] of Object.entries(flows)) {
    const ownerId = flow.buttonId || flowId;
    const scope = scopes.find((s) => s.key === `flow-${flowId}`);
    const location = scope?.label ?? `تدفق ${flowId}`;

    if (!buttonIds.has(ownerId)) {
      push({
        severity: 'warning',
        code: 'ORPHAN_FLOW',
        message: 'تدفق يتيم: الزر المرتبط به لم يعد موجوداً، ويمكن حذف بياناته.',
        location,
        tab: 'buttons',
      });
    } else if (flow.flowMode !== 'skip' && !hasFlowContent(flow)) {
      push({
        severity: 'warning',
        code: 'FLOW_EMPTY',
        message: 'التدفق فارغ: لا نص ولا وسائط ولا أزرار فرعية ولا إجراءات.',
        location,
        tab: 'flow',
        buttonId: ownerId,
      });
    }

    if ((flow.message?.text || '').length > TELEGRAM_LIMITS.messageText) {
      push({
        severity: 'error',
        code: 'TEXT_TOO_LONG',
        message: `نص الرسالة ${flow.message!.text.length} حرفاً، والحد الأقصى ${TELEGRAM_LIMITS.messageText}.`,
        location,
        tab: 'flow',
        buttonId: ownerId,
      });
    }

    for (const m of flow.media || []) {
      if ((m.caption || '').length > TELEGRAM_LIMITS.mediaCaption) {
        push({
          severity: 'error',
          code: 'CAPTION_TOO_LONG',
          message: `تعليق الوسائط ${m.caption!.length} حرفاً، والحد الأقصى ${TELEGRAM_LIMITS.mediaCaption}.`,
          location,
          tab: 'flow',
          buttonId: ownerId,
        });
      }
    }

    for (const action of flow.actions || []) {
      checkAction(action, flowId, location, knownTargets, push, ownerId);
    }
  }

  // --- الأوامر ---
  const commands = bot.commands || [];
  if (commands.length > TELEGRAM_LIMITS.commandsMax) {
    push({
      severity: 'error',
      code: 'TOO_MANY_COMMANDS',
      message: `${commands.length} أمراً، والحد الأقصى ${TELEGRAM_LIMITS.commandsMax}.`,
      location: 'الأوامر',
      tab: 'bot_settings',
    });
  }
  const seenCommands = new Map<string, number>();
  for (const cmd of commands) {
    const name = (cmd.command || '').replace(/^\//, '').trim();
    const location = `الأمر /${name || '؟'}`;
    if (!new RegExp(`^[a-z0-9_]{1,${TELEGRAM_LIMITS.commandNameMax}}$`).test(name)) {
      push({
        severity: 'error',
        code: 'COMMAND_INVALID',
        message: `اسم الأمر يجب أن يتكون من 1-${TELEGRAM_LIMITS.commandNameMax} حرفاً إنجليزياً صغيراً أو أرقاماً أو _ فقط.`,
        location,
        tab: 'bot_settings',
      });
    }
    seenCommands.set(name, (seenCommands.get(name) ?? 0) + 1);

    const desc = (cmd.description || '').trim();
    if (!desc || desc.length > TELEGRAM_LIMITS.commandDescMax) {
      push({
        severity: 'error',
        code: 'COMMAND_DESC_INVALID',
        message: `وصف الأمر يجب أن يكون بين 1 و${TELEGRAM_LIMITS.commandDescMax} حرفاً.`,
        location,
        tab: 'bot_settings',
      });
    }

    if (cmd.targetFlowId && !knownTargets.has(cmd.targetFlowId)) {
      push({
        severity: 'warning',
        code: 'COMMAND_TARGET_MISSING',
        message: 'الأمر يشير إلى تدفق غير موجود.',
        location,
        tab: 'bot_settings',
      });
    }
  }
  for (const [name, count] of seenCommands) {
    if (count > 1) {
      push({
        severity: 'error',
        code: 'COMMAND_DUPLICATE',
        message: `الأمر /${name} معرّف ${count} مرات.`,
        location: 'الأوامر',
        tab: 'bot_settings',
      });
    }
  }

  // --- الملف التعريفي ---
  if ((bot.profile?.shortDescription || '').length > TELEGRAM_LIMITS.shortDescriptionMax) {
    push({
      severity: 'error',
      code: 'PROFILE_TOO_LONG',
      message: `الوصف المختصر ${bot.profile!.shortDescription!.length} حرفاً، والحد الأقصى ${TELEGRAM_LIMITS.shortDescriptionMax}.`,
      location: 'ملف البوت',
      tab: 'bot_settings',
    });
  }
  if ((bot.profile?.description || '').length > TELEGRAM_LIMITS.descriptionMax) {
    push({
      severity: 'error',
      code: 'PROFILE_TOO_LONG',
      message: `وصف البوت ${bot.profile!.description!.length} حرفاً، والحد الأقصى ${TELEGRAM_LIMITS.descriptionMax}.`,
      location: 'ملف البوت',
      tab: 'bot_settings',
    });
  }

  const order: Record<HealthSeverity, number> = { error: 0, warning: 1, info: 2 };
  issues.sort((a, b) => order[a.severity] - order[b.severity]);

  const counts: Record<HealthSeverity, number> = { error: 0, warning: 0, info: 0 };
  for (const i of issues) counts[i.severity]++;

  const score = Math.max(0, 100 - counts.error * 15 - counts.warning * 5 - counts.info);

  return {
    issues,
    counts,
    score,
    stats: {
      buttons: totalButtons,
      flows: Object.keys(flows).length,
      commands: commands.length,
    },
  };
}
