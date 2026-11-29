import React, { useEffect, useMemo, useRef, useState } from 'react';
import { CornerDownLeft, Search } from 'lucide-react';
import { normalizeSearchText } from '../utils/botFilters';

export interface PaletteCommand {
  id: string;
  label: string;
  /** وصف قصير يظهر تحت العنوان */
  hint?: string;
  /** تصنيف العرض: يُجمّع عليه ويُستخدم في البحث */
  group: string;
  icon?: React.ReactNode;
  /** كلمات إضافية للبحث (مرادفات) */
  keywords?: string;
  run: () => void;
}

interface CommandPaletteProps {
  isOpen: boolean;
  onClose: () => void;
  commands: PaletteCommand[];
}

/**
 * لوحة أوامر سريعة (Ctrl/⌘ + K): بحث موحد للتنقل بين البوتات والأقسام وتنفيذ الإجراءات
 * الشائعة بلوحة المفاتيح فقط.
 */
export const CommandPalette: React.FC<CommandPaletteProps> = ({ isOpen, onClose, commands }) => {
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const listRef = useRef<HTMLUListElement | null>(null);

  useEffect(() => {
    if (isOpen) {
      setQuery('');
      setActiveIndex(0);
      // ننتظر عرض الحوار ثم نركّز على حقل البحث
      const t = window.setTimeout(() => inputRef.current?.focus(), 0);
      return () => window.clearTimeout(t);
    }
  }, [isOpen]);

  const results = useMemo(() => {
    const tokens = normalizeSearchText(query).split(' ').filter(Boolean);
    if (tokens.length === 0) return commands;
    return commands.filter((c) => {
      const haystack = normalizeSearchText(`${c.label} ${c.hint ?? ''} ${c.group} ${c.keywords ?? ''}`);
      return tokens.every((t) => haystack.includes(t));
    });
  }, [commands, query]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  useEffect(() => {
    const el = listRef.current?.querySelector<HTMLElement>(`[data-index="${activeIndex}"]`);
    el?.scrollIntoView({ block: 'nearest' });
  }, [activeIndex]);

  if (!isOpen) return null;

  const runCommand = (command: PaletteCommand | undefined) => {
    if (!command) return;
    onClose();
    command.run();
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((i) => (results.length === 0 ? 0 : (i + 1) % results.length));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((i) => (results.length === 0 ? 0 : (i - 1 + results.length) % results.length));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      runCommand(results[activeIndex]);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      onClose();
    }
  };

  let lastGroup = '';

  return (
    <div
      className="fixed inset-0 z-[100] flex items-start justify-center px-4 pt-[12vh] bg-slate-900/50 backdrop-blur-xs"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      dir="rtl"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="لوحة الأوامر السريعة"
        className="w-full max-w-xl bg-white dark:bg-slate-900 border border-sky-200 dark:border-slate-700 rounded-2xl shadow-2xl overflow-hidden"
        onKeyDown={handleKeyDown}
      >
        <div className="flex items-center gap-2.5 px-4 border-b border-sky-100 dark:border-slate-800">
          <Search className="w-4 h-4 text-slate-400 shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="ابحث عن بوت أو قسم أو إجراء..."
            aria-label="بحث في الأوامر"
            className="w-full bg-transparent py-3.5 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-hidden"
          />
          <kbd className="hidden sm:inline text-[10px] font-mono text-slate-400 border border-slate-200 dark:border-slate-700 rounded px-1.5 py-0.5">
            Esc
          </kbd>
        </div>

        {results.length === 0 ? (
          <p className="px-4 py-8 text-center text-xs text-slate-500 dark:text-slate-400">
            لا توجد نتائج مطابقة لـ «{query}»
          </p>
        ) : (
          <ul ref={listRef} className="max-h-[50vh] overflow-y-auto py-1.5" role="listbox">
            {results.map((command, index) => {
              const showGroup = command.group !== lastGroup;
              lastGroup = command.group;
              const isActive = index === activeIndex;
              return (
                <React.Fragment key={command.id}>
                  {showGroup && (
                    <li
                      role="presentation"
                      className="px-4 pt-2.5 pb-1 text-[10px] font-bold tracking-wide text-slate-400 dark:text-slate-500"
                    >
                      {command.group}
                    </li>
                  )}
                  <li role="option" aria-selected={isActive} data-index={index}>
                    <button
                      type="button"
                      onMouseEnter={() => setActiveIndex(index)}
                      onClick={() => runCommand(command)}
                      className={`w-full flex items-center gap-3 px-4 py-2 text-right transition-colors cursor-pointer ${
                        isActive ? 'bg-sky-50 dark:bg-slate-800' : ''
                      }`}
                    >
                      <span className="w-6 h-6 shrink-0 flex items-center justify-center text-sky-600 dark:text-sky-400">
                        {command.icon}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-xs font-semibold text-slate-800 dark:text-slate-100 truncate">
                          {command.label}
                        </span>
                        {command.hint && (
                          <span className="block text-[11px] text-slate-500 dark:text-slate-400 truncate">
                            {command.hint}
                          </span>
                        )}
                      </span>
                      {isActive && <CornerDownLeft className="w-3.5 h-3.5 text-slate-400 shrink-0" />}
                    </button>
                  </li>
                </React.Fragment>
              );
            })}
          </ul>
        )}

        <div className="flex items-center justify-between gap-3 px-4 py-2 border-t border-sky-100 dark:border-slate-800 text-[10px] text-slate-400">
          <span>↑ ↓ للتنقل · Enter للتنفيذ</span>
          <span className="font-mono">Ctrl/⌘ + K</span>
        </div>
      </div>
    </div>
  );
};
