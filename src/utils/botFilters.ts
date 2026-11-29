import type { BotConfig } from '../types/bot';

export type BotStatusFilter = 'all' | 'connected' | 'disconnected' | 'draft';
export type BotSort = 'updated' | 'created' | 'name' | 'buttons';

export interface BotFilterOptions {
  query: string;
  status: BotStatusFilter;
  sort: BotSort;
}

export const DEFAULT_BOT_FILTERS: BotFilterOptions = {
  query: '',
  status: 'all',
  sort: 'updated',
};

export const BOT_STATUS_LABELS: Record<BotStatusFilter, string> = {
  all: 'الكل',
  connected: 'متصل',
  disconnected: 'غير متصل',
  draft: 'مسودة (بلا توكن)',
};

export const BOT_SORT_LABELS: Record<BotSort, string> = {
  updated: 'الأحدث تعديلاً',
  created: 'الأحدث إنشاءً',
  name: 'الاسم',
  buttons: 'عدد الأزرار',
};

/**
 * توحيد النص العربي/اللاتيني للبحث: إزالة التشكيل والتطويل وتوحيد أشكال الألف
 * والياء والتاء المربوطة، وتحويل الحروف اللاتينية إلى صغيرة.
 */
export function normalizeSearchText(value: string | null | undefined): string {
  return (value ?? '')
    .normalize('NFKC')
    .replace(/[ً-ٰٟـ]/g, '')
    .replace(/[​-‏‪-‮⁠﻿]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

/** إجمالي الأزرار: الرئيسية (inline + reply) والفرعية داخل كل التدفقات. */
export function countBotButtons(bot: BotConfig): number {
  let total = (bot.inlineButtons?.length || 0) + (bot.replyButtons?.length || 0);
  for (const flow of Object.values(bot.buttonFlows || {})) {
    total += flow?.subButtons?.length || 0;
  }
  return total;
}

export function getBotStatus(bot: BotConfig): Exclude<BotStatusFilter, 'all'> {
  if (bot.isConnected) return 'connected';
  if (!bot.token) return 'draft';
  return 'disconnected';
}

function matchesQuery(bot: BotConfig, query: string): boolean {
  const tokens = normalizeSearchText(query).split(' ').filter(Boolean);
  if (tokens.length === 0) return true;
  const haystack = normalizeSearchText(
    [bot.name, bot.botUsername, bot.botFirstName].filter(Boolean).join(' ')
  );
  return tokens.every((t) => haystack.includes(t));
}

function toTime(value: string | undefined): number {
  const t = value ? Date.parse(value) : NaN;
  return Number.isNaN(t) ? 0 : t;
}

export function filterAndSortBots(
  bots: BotConfig[],
  options: BotFilterOptions = DEFAULT_BOT_FILTERS
): BotConfig[] {
  const filtered = bots.filter((bot) => {
    if (options.status !== 'all' && getBotStatus(bot) !== options.status) return false;
    return matchesQuery(bot, options.query);
  });

  const byName = (a: BotConfig, b: BotConfig) =>
    (a.name || '').localeCompare(b.name || '', 'ar');

  const sorted = [...filtered];
  switch (options.sort) {
    case 'name':
      sorted.sort(byName);
      break;
    case 'buttons':
      sorted.sort((a, b) => countBotButtons(b) - countBotButtons(a) || byName(a, b));
      break;
    case 'created':
      sorted.sort((a, b) => toTime(b.createdAt) - toTime(a.createdAt) || byName(a, b));
      break;
    case 'updated':
    default:
      sorted.sort(
        (a, b) =>
          toTime(b.updatedAt || b.createdAt) - toTime(a.updatedAt || a.createdAt) || byName(a, b)
      );
      break;
  }
  return sorted;
}

export interface BotsSummary {
  total: number;
  connected: number;
  disconnected: number;
  draft: number;
  buttons: number;
  flows: number;
}

export function summarizeBots(bots: BotConfig[]): BotsSummary {
  const summary: BotsSummary = {
    total: bots.length,
    connected: 0,
    disconnected: 0,
    draft: 0,
    buttons: 0,
    flows: 0,
  };
  for (const bot of bots) {
    summary[getBotStatus(bot)]++;
    summary.buttons += countBotButtons(bot);
    summary.flows += Object.keys(bot.buttonFlows || {}).length;
  }
  return summary;
}
