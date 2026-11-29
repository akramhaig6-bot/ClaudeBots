import React, { useState, useEffect, useMemo, useRef } from 'react';
import { BotConfig } from './types/bot';
import { api } from './services/api';
import { Navbar } from './components/Navbar';
import { BotList } from './components/BotList';
import { BotEditor } from './components/BotEditor';
import { JsonQuickDeploySection } from './components/JsonQuickDeploySection';
import { ScanTelegramSection } from './components/ScanTelegramSection';
import { CommandPalette, PaletteCommand } from './components/CommandPalette';
import { buildCloneBlueprint } from './utils/botClone';
import {
  AlertCircle,
  Bot,
  Cpu,
  FileJson,
  Home,
  Key,
  Layers,
  MessageSquare,
  Moon,
  Plus,
  Radar,
  ShieldCheck,
  Smartphone,
  Sun,
} from 'lucide-react';

export default function App() {
  const [bots, setBots] = useState<BotConfig[]>([]);
  const [currentBotId, setCurrentBotId] = useState<string | null>(null);
  const [isJsonSectionOpen, setIsJsonSectionOpen] = useState(false);
  const [isScanSectionOpen, setIsScanSectionOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [globalError, setGlobalError] = useState<string | null>(null);
  const [isPaletteOpen, setIsPaletteOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<string>('start');
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    try {
      return localStorage.getItem('telecraft_theme') === 'dark' ? 'dark' : 'light';
    } catch {
      return 'light';
    }
  });
  const updateSeqRef = useRef<Record<string, number>>({});

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      localStorage.setItem('telecraft_theme', theme);
    } catch {
      // ignore storage errors
    }
  }, [theme]);

  // اختصار Ctrl/⌘ + K لفتح البحث السريع
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setIsPaletteOpen((open) => !open);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // Load bots on mount. `silent` يتجنب وميض شاشة التحميل الكاملة عند تحديث القائمة بعد العودة إليها.
  const loadBots = async (silent: boolean = false) => {
    try {
      if (!silent) setIsLoading(true);
      setGlobalError(null);
      const data = await api.getBots();
      setBots(data);

      // إن لم يعد البوت المحدد موجوداً (حُذف من جهاز/جلسة أخرى) نخرج من محرره.
      // كان الشرط السابق يتجاهل الحالة التي تصبح فيها القائمة فارغة تماماً فيبقى المحرر معلقاً.
      setCurrentBotId((id) => (id && data.some((b) => b.id === id) ? id : null));
    } catch (err: any) {
      setGlobalError(err.message || 'حدث خطأ أثناء تحميل البوتات');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    void loadBots();
  }, []);

  // Poll connection status for selected bot
  useEffect(() => {
    if (!currentBotId) return;

    const interval = setInterval(async () => {
      try {
        const status = await api.getBotStatus(currentBotId);
        setBots((prev) =>
          prev.map((b) => {
            if (b.id === currentBotId) {
              return {
                ...b,
                isConnected: status.isConnected,
                connectionError: status.isConnected
                  ? null
                  : status.lastError || b.connectionError || null,
                botUsername: status.botUsername || b.botUsername,
              };
            }
            return b;
          })
        );
      } catch (e) {
        // quiet background poll
      }
    }, 8000);

    return () => clearInterval(interval);
  }, [currentBotId]);

  const handleCreateNewBot = async () => {
    try {
      setIsLoading(true);
      const newBot = await api.createBot();
      setBots((prev) => [...prev, newBot]);
      setIsJsonSectionOpen(false);
      setIsScanSectionOpen(false);
      setCurrentBotId(newBot.id);
      setActiveTab('start');
    } catch (err: any) {
      setGlobalError(err.message || 'فشل إنشاء بوت جديد');
    } finally {
      setIsLoading(false);
    }
  };

  const handleSelectBot = (bot: BotConfig) => {
    setIsJsonSectionOpen(false);
    setIsScanSectionOpen(false);
    setCurrentBotId(bot.id);
    setActiveTab('start');
  };

  const handleBackToList = () => {
    setCurrentBotId(null);
    setIsJsonSectionOpen(false);
    setIsScanSectionOpen(false);
    void loadBots(true);
  };

  const handleOpenJsonSection = () => {
    setCurrentBotId(null);
    setIsScanSectionOpen(false);
    setIsJsonSectionOpen(true);
  };

  const handleOpenScanSection = () => {
    setCurrentBotId(null);
    setIsJsonSectionOpen(false);
    setIsScanSectionOpen(true);
  };

  const handleJsonBotCreated = (createdBot: BotConfig, openInEditor: boolean = false) => {
    setBots((prev) => {
      const exists = prev.some((b) => b.id === createdBot.id);
      return exists
        ? prev.map((b) => (b.id === createdBot.id ? createdBot : b))
        : [...prev, createdBot];
    });
    if (openInEditor) {
      setIsJsonSectionOpen(false);
      setIsScanSectionOpen(false);
      setCurrentBotId(createdBot.id);
      setActiveTab('start');
    }
  };

  const handleDeleteBot = async (botId: string) => {
    await api.deleteBot(botId);
    delete updateSeqRef.current[botId];
    setBots((prev) => prev.filter((b) => b.id !== botId));
    if (currentBotId === botId) {
      setCurrentBotId(null);
    }
  };

  // نسخ بوت: يحتفظ بالتصميم كاملاً ويستبعد التوكن وحالة الاتصال (راجع utils/botClone.ts)
  const handleDuplicateBot = async (source: BotConfig) => {
    const blueprint = buildCloneBlueprint(
      source,
      bots.map((b) => b.name)
    );
    const created = await api.createBotFromBlueprint(blueprint);
    setBots((prev) => [...prev, created]);
  };

  const handleUpdateBot = async (updates: Partial<BotConfig>) => {
    if (!currentBotId) return;
    const targetId = currentBotId;
    const seq = (updateSeqRef.current[targetId] || 0) + 1;
    updateSeqRef.current[targetId] = seq;

    const previousBot = bots.find((b) => b.id === targetId);
    setBots((prev) =>
      prev.map((b) => (b.id === targetId ? { ...b, ...updates } : b))
    );
    try {
      const updated = await api.updateBot(targetId, updates);
      if (updateSeqRef.current[targetId] === seq) {
        setBots((prev) => prev.map((b) => (b.id === targetId ? updated : b)));
      }
    } catch (err) {
      if (previousBot && updateSeqRef.current[targetId] === seq) {
        setBots((prev) =>
          prev.map((b) => (b.id === targetId ? previousBot : b))
        );
      }
      throw err;
    }
  };

  const handleRefreshBot = async () => {
    if (!currentBotId) return;
    const refreshed = await api.getBot(currentBotId);
    setBots((prev) => prev.map((b) => (b.id === currentBotId ? refreshed : b)));
  };

  const currentBot = bots.find((b) => b.id === currentBotId) || null;

  // أوامر البحث السريع. يجب أن تبقى المجموعات متجاورة لأن اللوحة تعرض عنوان المجموعة عند تغيّرها.
  const paletteCommands = useMemo<PaletteCommand[]>(() => {
    const iconCls = 'w-4 h-4';
    const commands: PaletteCommand[] = [
      {
        id: 'action-create',
        group: 'إجراءات',
        label: 'إنشاء بوت جديد',
        icon: <Plus className={iconCls} />,
        keywords: 'new create add جديد اضافة',
        run: handleCreateNewBot,
      },
      {
        id: 'action-json',
        group: 'إجراءات',
        label: 'التفعيل بكود JSON',
        icon: <FileJson className={iconCls} />,
        keywords: 'json import استيراد',
        run: handleOpenJsonSection,
      },
      {
        id: 'action-scan',
        group: 'إجراءات',
        label: 'scan Telegram',
        icon: <Radar className={iconCls} />,
        keywords: 'scan mtproto مسح فحص',
        run: handleOpenScanSection,
      },
      {
        id: 'action-theme',
        group: 'إجراءات',
        label: theme === 'dark' ? 'التبديل إلى الوضع النهاري' : 'التبديل إلى الوضع الليلي',
        icon: theme === 'dark' ? <Sun className={iconCls} /> : <Moon className={iconCls} />,
        keywords: 'theme dark light مظهر ثيم',
        run: () => setTheme((t) => (t === 'dark' ? 'light' : 'dark')),
      },
    ];

    if (currentBot) {
      commands.push({
        id: 'action-home',
        group: 'إجراءات',
        label: 'العودة إلى قائمة البوتات',
        icon: <Home className={iconCls} />,
        keywords: 'home list الرئيسية',
        run: handleBackToList,
      });
      const sections: { id: string; label: string; icon: React.ReactNode }[] = [
        { id: 'start', label: 'رسالة البداية', icon: <MessageSquare className={iconCls} /> },
        { id: 'buttons', label: 'الأزرار والتدفقات', icon: <Layers className={iconCls} /> },
        { id: 'simulator', label: 'المحاكي', icon: <Smartphone className={iconCls} /> },
        { id: 'token', label: 'التوكن والربط', icon: <Key className={iconCls} /> },
        { id: 'bot_settings', label: 'إعدادات API', icon: <Cpu className={iconCls} /> },
        { id: 'health', label: 'فحص البوت', icon: <ShieldCheck className={iconCls} /> },
      ];
      for (const section of sections) {
        commands.push({
          id: `section-${section.id}`,
          group: `أقسام «${currentBot.name}»`,
          label: section.label,
          icon: section.icon,
          run: () => setActiveTab(section.id),
        });
      }
    }

    for (const b of bots) {
      commands.push({
        id: `bot-${b.id}`,
        group: 'البوتات',
        label: b.name,
        hint: b.botUsername ? `@${b.botUsername}` : b.isConnected ? 'متصل' : 'غير متصل',
        icon: <Bot className={iconCls} />,
        keywords: `${b.botUsername ?? ''} ${b.botFirstName ?? ''}`,
        run: () => handleSelectBot(b),
      });
    }
    return commands;
    // الدوال المساعدة هنا تعتمد على حالة التطبيق الحالية، فنعيد البناء عند تغيّرها
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bots, currentBot, theme]);

  return (
    <div className="min-h-screen bg-[#F2F7FC] dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col antialiased selection:bg-sky-600 selection:text-white transition-colors duration-200" dir="rtl">
      {/* Universal Top Bar */}
      <Navbar
        currentBot={currentBot}
        bots={bots}
        onSelectBot={handleSelectBot}
        onBackToList={handleBackToList}
        onCreateNewBot={handleCreateNewBot}
        activeTab={activeTab}
        onSelectTab={(tab) => setActiveTab(tab)}
        isJsonSectionOpen={isJsonSectionOpen}
        onOpenJsonSection={handleOpenJsonSection}
        isScanSectionOpen={isScanSectionOpen}
        onOpenScanSection={handleOpenScanSection}
        theme={theme}
        onChangeTheme={setTheme}
        onOpenCommandPalette={() => setIsPaletteOpen(true)}
      />

      <CommandPalette
        isOpen={isPaletteOpen}
        onClose={() => setIsPaletteOpen(false)}
        commands={paletteCommands}
      />

      {/* Global Error Banner */}
      {globalError && (
        <div className="w-full max-w-7xl mx-auto px-4 mt-4">
          <div className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/20 text-rose-700 dark:text-rose-300 text-xs flex items-center justify-between">
            <div className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 text-rose-500 dark:text-rose-400" />
              <span>{globalError}</span>
            </div>
            <button
              onClick={() => setGlobalError(null)}
              className="text-xs text-rose-600 dark:text-rose-400 hover:text-rose-800 dark:hover:text-rose-200 cursor-pointer"
            >
              إغلاق
            </button>
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <main className="flex-1 pb-16">
        {currentBot ? (
          <BotEditor
            key={currentBot.id}
            bot={currentBot}
            onUpdateBot={handleUpdateBot}
            onRefreshBot={handleRefreshBot}
            onBackToList={handleBackToList}
            activeTab={activeTab}
            onSelectTab={(tab) => setActiveTab(tab)}
          />
        ) : isScanSectionOpen ? (
          <ScanTelegramSection
            onBackToList={handleBackToList}
            onBotCreated={handleJsonBotCreated}
          />
        ) : isJsonSectionOpen ? (
          <JsonQuickDeploySection
            existingBots={bots}
            onBackToList={handleBackToList}
            onBotCreated={handleJsonBotCreated}
          />
        ) : (
          <BotList
            bots={bots}
            isLoading={isLoading}
            onSelectBot={handleSelectBot}
            onCreateBot={handleCreateNewBot}
            onDeleteBot={handleDeleteBot}
            onDuplicateBot={handleDuplicateBot}
            onOpenJsonSection={handleOpenJsonSection}
            onOpenScanSection={handleOpenScanSection}
          />
        )}
      </main>
    </div>
  );
}
