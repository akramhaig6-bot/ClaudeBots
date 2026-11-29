import React, { useMemo, useState } from 'react';
import { AlertCircle, AlertTriangle, ArrowLeft, CheckCircle2, Info, ShieldCheck } from 'lucide-react';
import { BotConfig } from '../types/bot';
import {
  analyzeBot,
  HealthIssue,
  HealthSeverity,
} from '../utils/botHealthCheck';

interface BotHealthPanelProps {
  bot: BotConfig;
  /** يُستدعى عند الضغط على «اذهب للإصلاح» لفتح المكان المناسب في المحرر */
  onFixIssue: (issue: HealthIssue) => void;
}

type SeverityFilter = 'all' | HealthSeverity;

const SEVERITY_META: Record<
  HealthSeverity,
  { label: string; icon: React.ElementType; row: string; icon_cls: string; chip: string }
> = {
  error: {
    label: 'أخطاء',
    icon: AlertCircle,
    row: 'border-rose-200 dark:border-rose-500/25 bg-rose-50/70 dark:bg-rose-500/5',
    icon_cls: 'text-rose-600 dark:text-rose-400',
    chip: 'bg-rose-100 dark:bg-rose-500/15 text-rose-700 dark:text-rose-300',
  },
  warning: {
    label: 'تحذيرات',
    icon: AlertTriangle,
    row: 'border-amber-200 dark:border-amber-500/25 bg-amber-50/70 dark:bg-amber-500/5',
    icon_cls: 'text-amber-600 dark:text-amber-400',
    chip: 'bg-amber-100 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300',
  },
  info: {
    label: 'ملاحظات',
    icon: Info,
    row: 'border-sky-200 dark:border-slate-700/70 bg-sky-50/60 dark:bg-slate-800/40',
    icon_cls: 'text-sky-600 dark:text-sky-400',
    chip: 'bg-sky-100 dark:bg-sky-500/15 text-sky-700 dark:text-sky-300',
  },
};

function scoreTone(score: number) {
  if (score >= 90) return { stroke: 'stroke-emerald-500', text: 'text-emerald-600 dark:text-emerald-400', label: 'ممتاز' };
  if (score >= 60) return { stroke: 'stroke-amber-500', text: 'text-amber-600 dark:text-amber-400', label: 'يحتاج مراجعة' };
  return { stroke: 'stroke-rose-500', text: 'text-rose-600 dark:text-rose-400', label: 'يحتاج إصلاحاً' };
}

export const BotHealthPanel: React.FC<BotHealthPanelProps> = ({ bot, onFixIssue }) => {
  const report = useMemo(() => analyzeBot(bot), [bot]);
  const [filter, setFilter] = useState<SeverityFilter>('all');

  const visible = filter === 'all' ? report.issues : report.issues.filter((i) => i.severity === filter);
  const tone = scoreTone(report.score);

  const radius = 34;
  const circumference = 2 * Math.PI * radius;
  const dash = (report.score / 100) * circumference;

  const filters: { id: SeverityFilter; label: string; count: number }[] = [
    { id: 'all', label: 'الكل', count: report.issues.length },
    { id: 'error', label: SEVERITY_META.error.label, count: report.counts.error },
    { id: 'warning', label: SEVERITY_META.warning.label, count: report.counts.warning },
    { id: 'info', label: SEVERITY_META.info.label, count: report.counts.info },
  ];

  return (
    <section
      className="bg-white dark:bg-slate-900/70 border border-sky-200/80 dark:border-slate-800 rounded-2xl p-5 shadow-[0_2px_14px_-4px_rgba(14,116,144,0.08)] dark:shadow-sm"
      dir="rtl"
      aria-label="فحص صحة البوت"
    >
      <div className="flex flex-col sm:flex-row sm:items-center gap-5 pb-5 border-b border-sky-100 dark:border-slate-800">
        <div className="relative w-[88px] h-[88px] shrink-0" role="img" aria-label={`درجة صحة البوت ${report.score} من 100`}>
          <svg viewBox="0 0 88 88" className="w-full h-full -rotate-90">
            <circle cx="44" cy="44" r={radius} fill="none" strokeWidth="8" className="stroke-slate-200 dark:stroke-slate-800" />
            <circle
              cx="44"
              cy="44"
              r={radius}
              fill="none"
              strokeWidth="8"
              strokeLinecap="round"
              strokeDasharray={`${dash} ${circumference}`}
              className={`${tone.stroke} transition-all duration-500`}
            />
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center">
            <span className={`text-xl font-bold tabular-nums ${tone.text}`}>{report.score}</span>
            <span className="text-[10px] text-slate-500 dark:text-slate-400">من 100</span>
          </div>
        </div>

        <div className="min-w-0 flex-1">
          <h2 className="flex items-center gap-2 text-base font-bold text-slate-900 dark:text-slate-100">
            <ShieldCheck className={`w-4.5 h-4.5 ${tone.text}`} />
            <span>فحص صحة البوت</span>
            <span className={`text-xs font-semibold ${tone.text}`}>· {tone.label}</span>
          </h2>
          <p className="text-xs text-slate-600 dark:text-slate-400 mt-1 leading-relaxed">
            يراجع البوت وفق حدود Telegram Bot API (أطوال النصوص، callback_data، الروابط، الأوامر، الاستطلاعات...) ويكشف
            ما قد يفشل عند الإرسال قبل أن يراه المستخدمون. الفحص محلي ولا يتصل بتيليجرام.
          </p>
          <p className="text-[11px] text-slate-500 dark:text-slate-500 mt-2 tabular-nums">
            {report.stats.buttons} زراً · {report.stats.flows} تدفقاً · {report.stats.commands} أمراً
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-1.5 py-4" role="tablist" aria-label="تصفية المشاكل">
        {filters.map((f) => (
          <button
            key={f.id}
            type="button"
            role="tab"
            aria-selected={filter === f.id}
            onClick={() => setFilter(f.id)}
            className={`px-3 py-1 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
              filter === f.id
                ? 'bg-sky-600 text-white'
                : 'bg-sky-50 dark:bg-slate-800/70 text-slate-600 dark:text-slate-300 hover:bg-sky-100 dark:hover:bg-slate-800'
            }`}
          >
            {f.label} <span className="tabular-nums opacity-80">({f.count})</span>
          </button>
        ))}
      </div>

      {visible.length === 0 ? (
        <div className="flex flex-col items-center justify-center text-center py-10 gap-2">
          <CheckCircle2 className="w-9 h-9 text-emerald-500" />
          <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">
            {report.issues.length === 0 ? 'لا توجد أي مشاكل، البوت جاهز للعمل' : 'لا توجد عناصر في هذا التصنيف'}
          </p>
        </div>
      ) : (
        <ul className="space-y-2.5">
          {visible.map((issue) => {
            const meta = SEVERITY_META[issue.severity];
            const Icon = meta.icon;
            return (
              <li
                key={issue.id}
                className={`flex items-start gap-3 rounded-xl border p-3 ${meta.row}`}
              >
                <Icon className={`w-4 h-4 mt-0.5 shrink-0 ${meta.icon_cls}`} />
                <div className="min-w-0 flex-1">
                  <p className="text-xs leading-relaxed text-slate-800 dark:text-slate-200">{issue.message}</p>
                  <span
                    className={`inline-block mt-1.5 px-2 py-0.5 rounded-md text-[10px] font-semibold ${meta.chip}`}
                  >
                    {issue.location}
                  </span>
                </div>
                {issue.tab && (
                  <button
                    type="button"
                    onClick={() => onFixIssue(issue)}
                    className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold text-sky-700 dark:text-sky-300 bg-white dark:bg-slate-800 border border-sky-200 dark:border-slate-700 hover:bg-sky-50 dark:hover:bg-slate-700 transition-colors cursor-pointer"
                  >
                    <span>اذهب للإصلاح</span>
                    <ArrowLeft className="w-3 h-3" />
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
};
