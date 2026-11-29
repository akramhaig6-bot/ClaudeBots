import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  MessageSquare,
  Layers,
  Key,
  Smartphone,
  Edit2,
  Check,
  Bot,
  ExternalLink,
  ArrowRight,
  Zap,
  Cpu,
  Download,
  AlertCircle,
  ShieldCheck,
} from 'lucide-react';
import { BotButton, BotConfig } from '../types/bot';
import { api } from '../services/api';
import { downloadBotBackupFile } from '../utils/botBackupExport';
import { findButtonById } from '../utils/telegramFormatters';
import {
  buildFlowStackFor,
  resolveContentTab,
  resolveFlowStack,
} from '../utils/editorNavigation';
import { analyzeBot, HealthIssue } from '../utils/botHealthCheck';
import { StartMessageSection } from './StartMessageSection';
import { ButtonsSection } from './ButtonsSection';
import { ButtonFlowEditor } from './ButtonFlowEditor';
import { TokenSection } from './TokenSection';
import { TelegramSimulator } from './TelegramSimulator';
import { BotSettingsSection } from './BotSettingsSection';
import { BotHealthPanel } from './BotHealthPanel';

type EditorTab = 'start' | 'buttons' | 'token' | 'bot_settings' | 'flow' | 'simulator' | 'health';

interface BotEditorProps {
  bot: BotConfig;
  onUpdateBot: (updates: Partial<BotConfig>) => Promise<void>;
  onRefreshBot: () => Promise<void>;
  onBackToList: () => void;
  activeTab?: string;
  onSelectTab?: (tab: string) => void;
}

/**
 * مصدر وحيد لتبويبات المحرر. كانت هذه التبويبات مكررة في ثلاثة أماكن (شريط التنقل
 * العلوي بنسختيه الكبيرة والصغيرة + رأس المحرر)، فصارت تظهر الآن في صف واحد فقط.
 * ترتيبها يتبع رحلة العمل: المحتوى ← المعاينة ← الربط والإعدادات ← الفحص.
 */
const EDITOR_TABS: { id: Exclude<EditorTab, 'flow'>; label: string; icon: React.ElementType }[] = [
  { id: 'start', label: 'رسالة البداية', icon: MessageSquare },
  { id: 'buttons', label: 'الأزرار والتدفقات', icon: Layers },
  { id: 'simulator', label: 'المحاكي', icon: Smartphone },
  { id: 'token', label: 'التوكن والربط', icon: Key },
  { id: 'bot_settings', label: 'إعدادات API', icon: Cpu },
  { id: 'health', label: 'فحص البوت', icon: ShieldCheck },
];

export const BotEditor: React.FC<BotEditorProps> = ({
  bot,
  onUpdateBot,
  onRefreshBot,
  onBackToList,
  activeTab = 'start',
  onSelectTab,
}) => {
  // Navigation & Sub-views with Breadcrumb Stack for infinite sub-flows
  const [internalTab, setInternalTab] = useState<EditorTab>('start');
  const [flowStack, setFlowStack] = useState<BotButton[]>([]);

  // Bot Name Editing
  const [isEditingName, setIsEditingName] = useState(false);
  const [botNameInput, setBotNameInput] = useState(bot.name);

  useEffect(() => {
    setBotNameInput(bot.name);
  }, [bot.id, bot.name]);

  // Reset flowStack when switching bots
  useEffect(() => {
    setFlowStack([]);
  }, [bot.id]);

  // Sync & Export state
  const [isSyncing, setIsSyncing] = useState(false);
  const [syncSuccess, setSyncSuccess] = useState(false);
  const [exportSuccess, setExportSuccess] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const simulatorContainerRef = useRef<HTMLDivElement | null>(null);

  const currentTab = (onSelectTab ? activeTab : internalTab) as EditorTab;
  const setTab = (tab: EditorTab) => {
    if (onSelectTab) onSelectTab(tab);
    setInternalTab(tab);
  };

  useEffect(() => {
    if (currentTab === 'simulator' && simulatorContainerRef.current) {
      simulatorContainerRef.current.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  }, [currentTab]);

  // ملخص الفحص للشارة الصغيرة على تبويب «فحص البوت»
  const health = useMemo(() => analyzeBot(bot), [bot]);
  const healthBadge =
    health.counts.error > 0
      ? { value: health.counts.error, className: 'bg-rose-500 text-white' }
      : health.counts.warning > 0
        ? { value: health.counts.warning, className: 'bg-amber-500 text-white' }
        : null;

  const handleOpenFlow = (btn: BotButton) => {
    // نبني مسار الأجداد كي يعمل مسار التنقل وزر الرجوع عند فتح زر فرعي من المحاكي
    setFlowStack(buildFlowStackFor(bot, btn));
    setTab('flow');
  };

  const handleNavigateSubFlow = (subBtn: BotButton) => {
    setFlowStack((prev) => [...prev, subBtn]);
    setTab('flow');
  };

  const handleBackFromFlow = () => {
    if (flowStack.length > 1) {
      setFlowStack((prev) => prev.slice(0, prev.length - 1));
    } else {
      setFlowStack([]);
      setTab('buttons');
    }
  };

  const handleSelectStackIndex = (index: number) => {
    setFlowStack((prev) => prev.slice(0, index + 1));
  };

  const handleSelectTab = (tab: Exclude<EditorTab, 'flow'>) => {
    // المحاكي يُعرض بجانب المحرر فلا نُغلق التدفق المفتوح عند فتحه
    if (tab !== 'simulator') setFlowStack([]);
    setTab(tab);
  };

  const handleFixIssue = (issue: HealthIssue) => {
    if (issue.tab === 'flow' && issue.buttonId) {
      const found = findButtonById(bot, issue.buttonId);
      if (found) {
        handleOpenFlow(found.button);
        return;
      }
    }
    setFlowStack([]);
    setTab(!issue.tab || issue.tab === 'flow' ? 'buttons' : issue.tab);
  };

  const handleSaveBotName = async () => {
    const trimmed = botNameInput.trim();
    if (!trimmed) {
      setBotNameInput(bot.name);
      setIsEditingName(false);
      return;
    }
    if (trimmed !== bot.name) {
      try {
        setActionError(null);
        await onUpdateBot({ name: trimmed });
      } catch (err: any) {
        setActionError(err?.message || 'تعذر حفظ اسم البوت الجديد.');
        setBotNameInput(bot.name);
      }
    }
    setIsEditingName(false);
  };

  const handleSync = async () => {
    try {
      setIsSyncing(true);
      setSyncSuccess(false);
      setActionError(null);
      await api.syncBot(bot.id);
      await onRefreshBot();
      setSyncSuccess(true);
      setTimeout(() => setSyncSuccess(false), 3000);
    } catch (err: any) {
      setActionError(err?.message || 'تعذر مزامنة البوت مع تيليجرام، تأكد من التوكن والاتصال.');
    } finally {
      setIsSyncing(false);
    }
  };

  // نُسقط الأزرار المحذوفة بدل الاحتفاظ بنسخة قديمة منها (كانت تُنشئ تدفقاً يتيماً عند الحفظ)
  const resolvedFlowStack = useMemo(() => resolveFlowStack(bot, flowStack), [bot, flowStack]);

  const currentFlowButton =
    resolvedFlowStack.length > 0
      ? resolvedFlowStack[resolvedFlowStack.length - 1]
      : null;

  // المحاكي بجانب المحرر وليس بديلاً عنه: نتذكر آخر محتوى حتى لا يظهر «رسالة البداية» بالخطأ
  const [lastContentTab, setLastContentTab] = useState<EditorTab>('start');
  useEffect(() => {
    if (currentTab !== 'simulator') setLastContentTab(currentTab);
  }, [currentTab]);

  const contentTab = resolveContentTab(currentTab, lastContentTab, currentFlowButton !== null);

  // مزامنة الحالة مع ما حُلّ: اقتطاع المكدس عند حذف زر، والخروج من تبويب تدفق لم يعد له زر،
  // وتفريغ المكدس عند الانتقال لقسم آخر بطريقة لا تمر عبر handleSelectTab (مثل لوحة الأوامر).
  useEffect(() => {
    if (resolvedFlowStack.length !== flowStack.length) {
      setFlowStack(resolvedFlowStack);
    }
    if (currentTab === 'flow' && resolvedFlowStack.length === 0) {
      setTab('buttons');
    } else if (currentTab !== 'flow' && currentTab !== 'simulator' && flowStack.length > 0) {
      setFlowStack([]);
    }
    // setTab يعتمد على props ثابتة الدلالة هنا
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resolvedFlowStack, flowStack.length, currentTab]);

  return (
    <div className="w-full max-w-7xl mx-auto px-4 py-6" dir="rtl">
      {/* Bot Editor Sub-Header: الهوية والحالة والإجراءات فقط */}
      <div className="bg-white dark:bg-slate-900/70 border border-sky-200/80 dark:border-slate-800 rounded-2xl p-4 md:p-5 mb-4 flex flex-col md:flex-row md:items-center justify-between gap-4 shadow-[0_2px_14px_-4px_rgba(14,116,144,0.08)] dark:shadow-sm overflow-hidden">
        <div className="flex items-center gap-3 min-w-0 flex-1">
          <button
            type="button"
            onClick={onBackToList}
            className="p-2 shrink-0 rounded-xl bg-sky-50 dark:bg-slate-800/80 hover:bg-sky-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 hover:text-sky-700 dark:hover:text-white transition-colors cursor-pointer border border-sky-200 dark:border-slate-700/60"
            title="الرجوع إلى صفحة إدارة البوتات"
            aria-label="الرجوع إلى صفحة إدارة البوتات"
          >
            <ArrowRight className="w-4 h-4" />
          </button>

          <div className="w-10 h-10 shrink-0 rounded-xl bg-sky-50 dark:bg-sky-500/10 border border-sky-200 dark:border-sky-500/20 flex items-center justify-center text-sky-600 dark:text-sky-400 font-bold text-lg">
            <Bot className="w-5 h-5" />
          </div>

          <div className="min-w-0 flex-1">
            {isEditingName ? (
              <div className="flex items-center gap-2 min-w-0 w-full">
                <input
                  type="text"
                  aria-label="اسم البوت"
                  value={botNameInput}
                  onChange={(e) => setBotNameInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      void handleSaveBotName();
                    } else if (e.key === 'Escape') {
                      setBotNameInput(bot.name);
                      setIsEditingName(false);
                    }
                  }}
                  className="min-w-0 flex-1 w-full bg-white dark:bg-slate-950 border border-sky-300 dark:border-slate-700 rounded-lg px-2.5 py-1 text-sm font-bold text-slate-900 dark:text-slate-100 focus:outline-hidden focus:border-sky-500"
                  autoFocus
                />
                <button
                  type="button"
                  aria-label="حفظ اسم البوت"
                  onClick={handleSaveBotName}
                  className="p-1.5 shrink-0 rounded-lg bg-sky-600 text-white hover:bg-sky-500 cursor-pointer"
                >
                  <Check className="w-4 h-4" />
                </button>
              </div>
            ) : (
              <div className="flex items-center gap-2 min-w-0">
                <h1 className="text-lg font-bold text-slate-900 dark:text-slate-100 truncate min-w-0" title={bot.name}>
                  {bot.name}
                </h1>
                <button
                  type="button"
                  onClick={() => setIsEditingName(true)}
                  title="تعديل اسم البوت"
                  aria-label="تعديل اسم البوت"
                  className="p-1 shrink-0 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                >
                  <Edit2 className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2 mt-1 text-xs">
              {bot.isConnected && bot.botUsername ? (
                <>
                  <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-500/20">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 dark:bg-emerald-400 animate-pulse" />
                    متصل ومباشر مع تيليجرام
                  </span>
                  <a
                    href={`https://t.me/${bot.botUsername}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg text-xs font-medium text-sky-700 dark:text-sky-400 bg-sky-50 dark:bg-sky-500/10 hover:bg-sky-100 dark:hover:bg-sky-500/20 border border-sky-200 dark:border-sky-500/30 transition-all font-mono direction-ltr"
                    title="فتح البوت مباشرة في تطبيق تيليجرام لتجربته حياً"
                  >
                    <span>@{bot.botUsername}</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                </>
              ) : bot.botUsername ? (
                <>
                  <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-rose-50 dark:bg-rose-500/10 text-rose-700 dark:text-rose-400 border border-rose-200 dark:border-rose-500/20">
                    <span className="w-1.5 h-1.5 rounded-full bg-rose-500 dark:bg-rose-400" />
                    غير متصل
                  </span>
                  <a
                    href={`https://t.me/${bot.botUsername}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-400 bg-slate-100 dark:bg-slate-800/60 hover:bg-slate-200 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700/60 transition-all font-mono direction-ltr"
                    title="فتح البوت في تيليجرام"
                  >
                    <span>@{bot.botUsername}</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                </>
              ) : (
                <span className="text-slate-500 dark:text-slate-400">لم يتم ربط التوكن بعد</span>
              )}
            </div>
          </div>
        </div>

        {/* Sync & Direct Actions */}
        <div className="flex flex-wrap items-center gap-2 self-start md:self-auto max-w-full">
          {bot.isConnected && (
            <button
              type="button"
              onClick={handleSync}
              disabled={isSyncing}
              className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-xl border transition-all cursor-pointer ${
                syncSuccess
                  ? 'bg-emerald-50 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-500/40'
                  : 'bg-sky-50 dark:bg-slate-800/80 hover:bg-sky-100 dark:hover:bg-slate-800 text-sky-700 dark:text-sky-400 hover:text-sky-800 dark:hover:text-sky-300 border-sky-200 dark:border-slate-700/80 hover:border-sky-300 dark:hover:border-sky-500/40'
              }`}
              title="مزامنة فورية وتحديث الأزرار والقوائم في تيليجرام"
            >
              <Zap className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
              <span>{syncSuccess ? 'تمت المزامنة ✓' : isSyncing ? 'جاري المزامنة...' : 'مزامنة تيليجرام'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              downloadBotBackupFile(bot);
              setExportSuccess(true);
              setTimeout(() => setExportSuccess(false), 2500);
            }}
            aria-label="تصدير إعدادات البوت إلى ملف JSON"
            title="تصدير نسخة احتياطية JSON"
            className={`p-2 rounded-xl border transition-all cursor-pointer ${
              exportSuccess
                ? 'bg-emerald-50 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-500/40'
                : 'bg-white dark:bg-slate-800/80 hover:bg-sky-50 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 hover:text-sky-700 dark:hover:text-sky-300 border-sky-200 dark:border-slate-700/80'
            }`}
          >
            {exportSuccess ? <Check className="w-4 h-4" /> : <Download className="w-4 h-4" />}
          </button>

          {bot.botUsername && (
            <a
              href={`https://t.me/${bot.botUsername}`}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-sky-600 hover:bg-sky-500 rounded-xl transition-all shadow-sm cursor-pointer"
            >
              <span>جرّب في تيليجرام</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          )}
        </div>
      </div>

      {/* Section Navigation Tabs: صف مستقل يتمرر أفقياً على الشاشات الصغيرة */}
      <div
        role="tablist"
        aria-label="أقسام البوت"
        className="flex items-center gap-1 p-1 mb-6 overflow-x-auto bg-white dark:bg-slate-900/70 border border-sky-200/80 dark:border-slate-800 rounded-xl shadow-[0_2px_14px_-4px_rgba(14,116,144,0.06)] dark:shadow-none"
      >
        {EDITOR_TABS.map((tab) => {
          const Icon = tab.icon;
          const isActive = currentTab === tab.id || (tab.id === 'buttons' && currentTab === 'flow');
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => handleSelectTab(tab.id)}
              className={`flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold whitespace-nowrap transition-all cursor-pointer ${
                isActive
                  ? 'bg-sky-600 text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 hover:bg-sky-50 dark:hover:bg-slate-800/70'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{tab.label}</span>
              {tab.id === 'health' && healthBadge && (
                <span
                  className={`min-w-4 h-4 px-1 rounded-full text-[10px] leading-4 text-center font-bold tabular-nums ${healthBadge.className}`}
                  aria-label={`${healthBadge.value} من المشاكل`}
                >
                  {healthBadge.value}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Action Error Alert */}
      {actionError && (
        <div className="mb-5 p-3.5 rounded-xl bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/30 text-rose-700 dark:text-rose-300 text-xs flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{actionError}</span>
          </div>
          <button
            type="button"
            onClick={() => setActionError(null)}
            className="underline cursor-pointer shrink-0"
          >
            إغلاق
          </button>
        </div>
      )}

      {/* Main 2-Column Responsive Workspace: Editor on Left, Simulator on Right */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Editor Workspace Column (7 cols on lg) */}
        <div
          className={`lg:col-span-7 min-w-0 space-y-6 ${
            currentTab === 'simulator' ? 'hidden lg:block' : ''
          }`}
        >
          {contentTab === 'flow' && currentFlowButton ? (
            <ButtonFlowEditor
              key={currentFlowButton.id}
              bot={bot}
              targetButton={currentFlowButton}
              flowStack={resolvedFlowStack}
              onBack={handleBackFromFlow}
              onUpdateBot={onUpdateBot}
              onNavigateSubFlow={handleNavigateSubFlow}
              onSelectStackIndex={handleSelectStackIndex}
            />
          ) : contentTab === 'start' ? (
            <StartMessageSection bot={bot} onUpdateBot={onUpdateBot} />
          ) : contentTab === 'buttons' ? (
            <ButtonsSection
              bot={bot}
              onUpdateBot={onUpdateBot}
              onOpenFlow={handleOpenFlow}
            />
          ) : contentTab === 'token' ? (
            <TokenSection
              bot={bot}
              onUpdateBot={onUpdateBot}
              onRefreshBot={onRefreshBot}
            />
          ) : contentTab === 'bot_settings' ? (
            <BotSettingsSection
              bot={bot}
              onUpdateBot={onUpdateBot}
              onRefreshBot={onRefreshBot}
            />
          ) : contentTab === 'health' ? (
            <BotHealthPanel bot={bot} onFixIssue={handleFixIssue} />
          ) : (
            <StartMessageSection bot={bot} onUpdateBot={onUpdateBot} />
          )}
        </div>

        {/* Telegram Simulator Column (5 cols on lg, sticky on desktop) */}
        <div
          ref={simulatorContainerRef}
          className={`lg:col-span-5 min-w-0 lg:sticky lg:top-20 rounded-2xl transition-all ${
            currentTab === 'simulator'
              ? 'ring-2 ring-sky-500/40 ring-offset-2 ring-offset-transparent'
              : ''
          }`}
        >
          <TelegramSimulator
            bot={bot}
            onSelectButtonToEdit={(btn) => handleOpenFlow(btn)}
            onUpdateBot={onUpdateBot}
          />
        </div>
      </div>
    </div>
  );
};
