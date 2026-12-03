'use client';

import React, { useState, useTransition, useRef, useEffect, useCallback, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Sparkles,
  X,
  Send,
  Loader2,
  Check,
  Wallet,
  Calendar,
  RotateCcw,
  Trash2,
  ListPlus,
} from 'lucide-react';
import {
  parseNaturalLanguage,
  executeAIAction,
  AIParseResult,
  TransactionItem,
  ChatTurn,
} from '@/app/actions/unified-ai';
import { cn } from '@/lib/utils';

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  parseResult?: AIParseResult;
  confirmed?: boolean;
  timestamp: Date;
}

const QUICK_HINTS = [
  { label: '📋 Mẫu nhập list kèm ngày', isTemplate: true },
  { label: '☕ Sáng cà phê 25k, trưa cơm 45k', isTemplate: false },
  { label: '💸 Tháng này tôi chi nhiều chưa?', isTemplate: false },
  { label: '💡 Mẹo tiết kiệm', isTemplate: false },
];

const TYPE_COLOR = {
  income: {
    label: 'Thu',
    badge: 'text-emerald-600 bg-emerald-50 dark:bg-emerald-900/30 border-emerald-200/60 dark:border-emerald-700/40',
    amount: 'text-emerald-500',
    prefix: '+',
  },
  saving: {
    label: 'Tiết',
    badge: 'text-indigo-600 bg-indigo-50 dark:bg-indigo-900/30 border-indigo-200/60 dark:border-indigo-700/40',
    amount: 'text-indigo-500',
    prefix: '-',
  },
  expense: {
    label: 'Chi',
    badge: 'text-rose-600 bg-rose-50 dark:bg-rose-900/30 border-rose-200/60 dark:border-rose-700/40',
    amount: 'text-rose-500',
    prefix: '-',
  },
} as const;

const NEXT_TYPE: Record<'expense' | 'income' | 'saving', 'expense' | 'income' | 'saving'> = {
  expense: 'income',
  income: 'saving',
  saving: 'expense',
};

function formatDisplayDate(yyyyMmDd: string): string {
  if (!yyyyMmDd || !/^\d{4}-\d{2}-\d{2}$/.test(yyyyMmDd)) return yyyyMmDd || '';
  const [y, m, d] = yyyyMmDd.split('-');
  return `${d}/${m}/${y}`;
}

function buildSampleTemplate(): string {
  const now = new Date();
  const d1 = new Date(now);
  d1.setDate(now.getDate() - 1);
  const fmt = (d: Date) =>
    `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`;
  return `${fmt(d1)}: ăn sáng 35k, đổ xăng 60k, nhận lương 15tr\n${fmt(now)}: cà phê 30k, siêu thị 280k`;
}

function BatchTransactionPreview({
  items,
  disabled,
  onUpdateItem,
  onRemoveItem,
}: {
  items: TransactionItem[];
  disabled: boolean;
  onUpdateItem: (index: number, patch: Partial<TransactionItem>) => void;
  onRemoveItem: (index: number) => void;
}) {
  const summary = useMemo(() => {
    let income = 0;
    let expense = 0;
    let saving = 0;
    items.forEach((t) => {
      if (t.transactionType === 'income') income += t.amount;
      else if (t.transactionType === 'saving') saving += t.amount;
      else expense += t.amount;
    });
    return { income, expense, saving };
  }, [items]);

  // Gom nhóm theo ngày (giữ index gốc để sửa/xóa chính xác)
  const groupedByDate = useMemo(() => {
    const map = new Map<string, Array<{ item: TransactionItem; originalIndex: number }>>();
    items.forEach((item, originalIndex) => {
      const key = item.date || 'Chưa rõ ngày';
      const arr = map.get(key) || [];
      arr.push({ item, originalIndex });
      map.set(key, arr);
    });
    return Array.from(map.entries()).sort(([dateA], [dateB]) => dateB.localeCompare(dateA));
  }, [items]);

  return (
    <div>
      {/* Tổng quan tách biệt Thu / Chi / Tiết kiệm */}
      <div className="flex flex-wrap items-center justify-between gap-1.5 mb-3 pb-2.5 border-b border-[var(--border)]">
        <span className="text-[11px] font-bold text-foreground/60 uppercase tracking-wider">
          {items.length} khoản giao dịch
        </span>
        <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold">
          {summary.income > 0 && (
            <span className="text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded-md">
              +{summary.income.toLocaleString('vi-VN')}đ
            </span>
          )}
          {summary.expense > 0 && (
            <span className="text-rose-600 dark:text-rose-400 bg-rose-500/10 px-2 py-0.5 rounded-md">
              -{summary.expense.toLocaleString('vi-VN')}đ
            </span>
          )}
          {summary.saving > 0 && (
            <span className="text-indigo-600 dark:text-indigo-400 bg-indigo-500/10 px-2 py-0.5 rounded-md">
              Tiết kiệm: {summary.saving.toLocaleString('vi-VN')}đ
            </span>
          )}
        </div>
      </div>

      {/* Danh sách gom nhóm theo ngày */}
      <div className="space-y-3 max-h-64 overflow-y-auto pr-1">
        {groupedByDate.map(([dateKey, entries]) => (
          <div key={dateKey} className="space-y-1.5">
            <div className="flex items-center gap-1.5 text-[11px] font-bold text-emerald-teal">
              <Calendar className="w-3 h-3 shrink-0" />
              <span>Ngày {formatDisplayDate(dateKey)}</span>
              <span className="text-foreground/35 font-normal">({entries.length})</span>
            </div>

            <div className="space-y-1.5 pl-1">
              {entries.map(({ item: t, originalIndex }) => {
                const c = TYPE_COLOR[t.transactionType];
                return (
                  <div
                    key={originalIndex}
                    className="group flex items-center gap-2 rounded-xl bg-foreground/[0.025] hover:bg-foreground/[0.05] px-2.5 py-1.5 border border-transparent hover:border-[var(--border)] transition-colors"
                  >
                    {/* Click vào nhãn Thu/Chi/Tiết để đổi nhanh loại giao dịch nếu muốn */}
                    <button
                      type="button"
                      disabled={disabled}
                      title="Bấm để đổi loại Thu / Chi / Tiết kiệm"
                      onClick={() =>
                        onUpdateItem(originalIndex, {
                          transactionType: NEXT_TYPE[t.transactionType],
                        })
                      }
                      className={cn(
                        'text-[11px] font-bold px-2 py-1 rounded-md border shrink-0 cursor-pointer transition-transform active:scale-95',
                        c.badge,
                      )}
                    >
                      {c.label}
                    </button>

                    <div className="flex-1 min-w-0">
                      <p className="text-[12px] font-semibold text-foreground truncate">{t.title}</p>
                      <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[10px] text-foreground/45">
                        <span className="truncate max-w-[110px] sm:max-w-none">{t.category}</span>
                        <span>·</span>
                        <input
                          type="date"
                          disabled={disabled}
                          value={t.date}
                          onChange={(e) => {
                            if (e.target.value) {
                              onUpdateItem(originalIndex, { date: e.target.value });
                            }
                          }}
                          className="bg-transparent text-[11px] text-foreground/60 hover:text-emerald-teal focus:text-emerald-teal outline-none cursor-pointer"
                          title="Đổi ngày giao dịch này"
                        />
                      </div>
                    </div>

                    <span className={cn('text-[12px] font-bold shrink-0', c.amount)}>
                      {c.prefix}
                      {t.amount.toLocaleString('vi-VN')}đ
                    </span>

                    <button
                      type="button"
                      disabled={disabled}
                      onClick={() => onRemoveItem(originalIndex)}
                      title="Bỏ khoản này"
                      className="p-1.5 rounded-lg text-foreground/40 hover:text-rose-500 hover:bg-rose-500/10 transition-colors shrink-0"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function AIChatbot() {
  const router = useRouter();
  const [isOpen, setIsOpen] = useState(false);
  const [input, setInput] = useState('');
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [isPending, startTransition] = useTransition();
  const [executingId, setExecutingId] = useState<string | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const isSubmittingRef = useRef(false);

  // Cho phép mở nhanh hộp nhập list AI từ bất kỳ màn hình nào (VD: trang /finance)
  useEffect(() => {
    const handleOpenEvent = (e: Event) => {
      const customEvent = e as CustomEvent<{ prefillTemplate?: boolean }>;
      setIsOpen(true);
      if (customEvent.detail?.prefillTemplate) {
        setInput((prev) => prev || buildSampleTemplate());
      }
    };
    window.addEventListener('open-savora-ai', handleOpenEvent);
    return () => window.removeEventListener('open-savora-ai', handleOpenEvent);
  }, []);

  // Auto-resize chiều cao textarea theo số dòng
  const adjustTextareaHeight = useCallback(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 132)}px`;
  }, []);

  useEffect(() => {
    adjustTextareaHeight();
  }, [input, isOpen, adjustTextareaHeight]);

  // Auto-scroll to bottom when new messages arrive
  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, isPending]);

  // Focus input (trên màn lớn) & khóa cuộn nền khi mở modal
  useEffect(() => {
    if (isOpen) {
      document.body.style.overflow = 'hidden';
      if (window.innerWidth >= 640) {
        setTimeout(() => textareaRef.current?.focus(), 250);
      }
    } else {
      document.body.style.overflow = 'unset';
    }
    return () => {
      document.body.style.overflow = 'unset';
    };
  }, [isOpen]);

  // Welcome message on first open
  useEffect(() => {
    if (isOpen && messages.length === 0) {
      setMessages([
        {
          id: 'welcome',
          role: 'assistant',
          content:
            'Xin chào! 👋 Mình là Robot Savora. Bạn có thể dán nguyên một danh sách thu chi kèm ngày (nhiều dòng hoặc viết gộp như "1/12 lương 15tr, ăn sáng 35k; 2/12 đổ xăng 60k"), mình sẽ tự tách ngày và phân loại hết cho bạn! ✨',
          timestamp: new Date(),
        },
      ]);
    }
  }, [isOpen, messages.length]);

  const handleSend = useCallback(
    async (text?: string) => {
      const messageText = (text ?? input).trim();
      if (!messageText || isPending || isSubmittingRef.current) return;
      isSubmittingRef.current = true;

      const userMsg: ChatMessage = {
        id: `user-${Date.now()}`,
        role: 'user',
        content: messageText,
        timestamp: new Date(),
      };

      setMessages((prev) => [...prev, userMsg]);
      setInput('');

      startTransition(async () => {
        try {
          const history: ChatTurn[] = messages
            .filter((m) => m.id !== 'welcome' && m.content.trim())
            .slice(-6)
            .map((m) => ({ role: m.role, content: m.content }));

          const result = await parseNaturalLanguage(messageText, history);

          const assistantMsg: ChatMessage = {
            id: `ai-${Date.now()}`,
            role: 'assistant',
            content: result.message || '',
            parseResult: result.type !== 'chat' && result.type !== 'unknown' ? result : undefined,
            timestamp: new Date(),
          };

          setMessages((prev) => [...prev, assistantMsg]);
        } catch {
          setMessages((prev) => [
            ...prev,
            {
              id: `err-${Date.now()}`,
              role: 'assistant',
              content: 'Xin lỗi, đã có lỗi xảy ra. Bạn thử lại nhé! 🔧',
              timestamp: new Date(),
            },
          ]);
        } finally {
          isSubmittingRef.current = false;
        }
      });
    },
    [input, isPending, messages],
  );

  const updateBatchItem = (msgId: string, index: number, patch: Partial<TransactionItem>) => {
    setMessages((prev) =>
      prev.map((m) => {
        if (m.id !== msgId || m.parseResult?.type !== 'batch_transaction') return m;
        const nextList = m.parseResult.data.map((item, idx) =>
          idx === index ? { ...item, ...patch } : item,
        );
        return {
          ...m,
          parseResult: { ...m.parseResult, data: nextList },
        };
      }),
    );
  };

  const removeBatchItem = (msgId: string, index: number) => {
    setMessages((prev) =>
      prev.map((m) => {
        if (m.id !== msgId || m.parseResult?.type !== 'batch_transaction') return m;
        const nextList = m.parseResult.data.filter((_, idx) => idx !== index);
        if (nextList.length === 0) {
          return { ...m, parseResult: undefined };
        }
        return {
          ...m,
          parseResult: { ...m.parseResult, data: nextList },
        };
      }),
    );
  };

  const updateSingleItemDate = (msgId: string, newDate: string) => {
    setMessages((prev) =>
      prev.map((m) => {
        if (m.id !== msgId || m.parseResult?.type !== 'transaction') return m;
        return {
          ...m,
          parseResult: {
            ...m.parseResult,
            data: { ...m.parseResult.data, date: newDate },
          },
        };
      }),
    );
  };

  const handleConfirm = async (msg: ChatMessage) => {
    if (!msg.parseResult || executingId) return;
    setExecutingId(msg.id);

    try {
      await executeAIAction(msg.parseResult);

      setMessages((prev) => prev.map((m) => (m.id === msg.id ? { ...m, confirmed: true } : m)));

      const countLabel =
        msg.parseResult.type === 'batch_transaction'
          ? `${msg.parseResult.data.length} giao dịch`
          : 'giao dịch';

      setMessages((prev) => [
        ...prev,
        {
          id: `success-${Date.now()}`,
          role: 'assistant',
          content: `✅ Đã lưu thành công ${countLabel}! Sổ thu chi của bạn đã được cập nhật.`,
          timestamp: new Date(),
        },
      ]);

      window.dispatchEvent(new CustomEvent('savora-transactions-updated'));
      router.refresh();
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          role: 'assistant',
          content: '❌ Lưu thất bại. Vui lòng thử lại.',
          timestamp: new Date(),
        },
      ]);
    } finally {
      setExecutingId(null);
    }
  };

  const handleReset = () => {
    setMessages([
      {
        id: 'welcome',
        role: 'assistant',
        content:
          'Cuộc trò chuyện mới! 🔄 Bạn có thể dán danh sách thu chi nhiều ngày (Shift+Enter để xuống dòng) hoặc hỏi bất cứ điều gì nhé!',
        timestamp: new Date(),
      },
    ]);
  };

  const formatTime = (date: Date) => {
    return date.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
  };

  return (
    <>
      {/* Floating Action Button */}
      <AnimatePresence>
        {!isOpen && (
          <motion.button
            initial={{ scale: 0, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0, opacity: 0 }}
            onClick={() => setIsOpen(true)}
            className="fixed bottom-[calc(5.25rem+env(safe-area-inset-bottom))] lg:bottom-6 right-4 lg:right-6 z-30 h-13 w-13 sm:h-14 sm:w-14 rounded-full bg-gradient-to-br from-emerald-teal to-deep-violet text-white shadow-lg shadow-emerald-teal/30 hover:scale-110 active:scale-95 transition-all flex items-center justify-center group"
          >
            <Sparkles className="h-6 w-6 group-hover:rotate-12 transition-transform" />
            <span className="absolute inset-0 rounded-full bg-emerald-teal/20 animate-ping opacity-50" />
          </motion.button>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {isOpen && (
          <div className="fixed inset-0 z-[110] flex items-end sm:items-center justify-center sm:p-4">
            {/* Backdrop */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsOpen(false)}
              className="absolute inset-0 bg-black/50 backdrop-blur-[2px]"
            />

            {/* Chat Modal */}
            <motion.div
              initial={{ opacity: 0, y: 50, scale: 0.95 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 30, scale: 0.97 }}
              transition={{ type: 'spring', damping: 25, stiffness: 300 }}
              className="relative w-full sm:max-w-xl bg-card border-t sm:border border-[var(--border)] rounded-t-[1.75rem] sm:rounded-[2rem] shadow-2xl flex flex-col max-h-[86dvh] sm:max-h-[80dvh] overflow-hidden"
            >
              {/* Header */}
              <div className="flex items-center justify-between px-6 py-4 border-b border-[var(--border)] bg-card/80 backdrop-blur-xl shrink-0">
                <div className="flex items-center gap-3">
                  <div className="h-10 w-10 rounded-xl bg-white dark:bg-slate-800 flex items-center justify-center shadow-md border border-[var(--border)] overflow-hidden">
                    <img src="/logo-savora.png" alt="Savora Logo" className="w-8 h-8 object-contain" />
                  </div>
                  <div>
                    <h2 className="text-base font-heading font-bold text-foreground">Robot Savora</h2>
                    <div className="flex items-center gap-1.5">
                      <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
                      <p className="text-[10px] text-foreground/40 font-medium">
                        Hỗ trợ nhập list thu chi kèm ngày
                      </p>
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setInput(buildSampleTemplate())}
                    className="h-9 px-2.5 rounded-full hover:bg-emerald-teal/10 text-emerald-teal flex items-center gap-1 text-[11px] font-semibold transition-colors"
                    title="Chèn mẫu nhập danh sách theo ngày"
                  >
                    <ListPlus className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">Mẫu list</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleReset}
                    className="h-9 w-9 rounded-full hover:bg-foreground/5 flex items-center justify-center transition-colors"
                    title="Cuộc trò chuyện mới"
                  >
                    <RotateCcw className="h-4 w-4 text-foreground/40" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsOpen(false)}
                    className="h-9 w-9 rounded-full hover:bg-foreground/5 flex items-center justify-center transition-colors"
                  >
                    <X className="h-4 w-4 text-foreground/40" />
                  </button>
                </div>
              </div>

              {/* Messages Area */}
              <div ref={scrollRef} className="flex-1 overflow-y-auto px-5 py-4 space-y-4 scroll-smooth">
                {messages.map((msg) => (
                  <motion.div
                    key={msg.id}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.25 }}
                    className={cn('flex gap-2.5', msg.role === 'user' ? 'justify-end' : 'justify-start')}
                  >
                    {msg.role === 'assistant' && (
                      <div className="h-7 w-7 rounded-lg bg-white dark:bg-slate-800 border border-[var(--border)] flex items-center justify-center shrink-0 mt-0.5 shadow-sm overflow-hidden">
                        <img src="/logo-savora.png" alt="Savora" className="w-5 h-5 object-contain" />
                      </div>
                    )}

                    <div
                      className={cn(
                        'max-w-[88%] space-y-2',
                        msg.role === 'user' ? 'items-end' : 'items-start',
                      )}
                    >
                      {/* Message Bubble (whitespace-pre-wrap giữ nguyên xuống dòng khi dán danh sách) */}
                      <div
                        className={cn(
                          'px-4 py-2.5 text-[13px] leading-relaxed whitespace-pre-wrap break-words',
                          msg.role === 'user'
                            ? 'bg-gradient-to-r from-emerald-teal to-emerald-teal/90 text-white rounded-2xl rounded-tr-md shadow-sm'
                            : 'bg-foreground/[0.04] text-foreground rounded-2xl rounded-tl-md border border-[var(--border)]',
                        )}
                      >
                        {msg.content}
                      </div>

                      {/* Action Card (Single Transaction, Batch List by Date, or Debt) */}
                      {msg.parseResult && !msg.confirmed && (
                        <motion.div
                          initial={{ opacity: 0, scale: 0.95 }}
                          animate={{ opacity: 1, scale: 1 }}
                          className="bg-card rounded-2xl border border-[var(--border)] shadow-sm overflow-hidden w-full sm:min-w-[340px]"
                        >
                          <div className="p-4">
                            {msg.parseResult.type === 'transaction' ? (
                              <div className="flex items-center gap-3">
                                <div
                                  className={cn(
                                    'h-10 w-10 rounded-xl flex items-center justify-center shrink-0',
                                    msg.parseResult.data.transactionType === 'income'
                                      ? 'bg-emerald-500/10'
                                      : msg.parseResult.data.transactionType === 'saving'
                                        ? 'bg-indigo-500/10'
                                        : 'bg-rose-500/10',
                                  )}
                                >
                                  <Wallet
                                    className={cn(
                                      'h-5 w-5',
                                      msg.parseResult.data.transactionType === 'income'
                                        ? 'text-emerald-500'
                                        : msg.parseResult.data.transactionType === 'saving'
                                          ? 'text-indigo-500'
                                          : 'text-rose-500',
                                    )}
                                  />
                                </div>
                                <div className="flex-1 min-w-0">
                                  <p className="text-sm font-semibold text-foreground truncate">
                                    {msg.parseResult.data.title}
                                  </p>
                                  <div className="flex items-center gap-1.5 text-[11px] text-foreground/50">
                                    <span>{msg.parseResult.data.category}</span>
                                    <span>·</span>
                                    <input
                                      type="date"
                                      disabled={executingId === msg.id}
                                      value={msg.parseResult.data.date}
                                      onChange={(e) => {
                                        if (e.target.value) updateSingleItemDate(msg.id, e.target.value);
                                      }}
                                      className="bg-transparent text-[11px] text-emerald-teal font-medium outline-none cursor-pointer"
                                    />
                                  </div>
                                </div>
                                <p
                                  className={cn(
                                    'text-base font-bold font-heading shrink-0',
                                    TYPE_COLOR[msg.parseResult.data.transactionType].amount,
                                  )}
                                >
                                  {TYPE_COLOR[msg.parseResult.data.transactionType].prefix}
                                  {msg.parseResult.data.amount.toLocaleString('vi-VN')}đ
                                </p>
                              </div>
                            ) : msg.parseResult.type === 'batch_transaction' ? (
                              <BatchTransactionPreview
                                items={msg.parseResult.data}
                                disabled={executingId === msg.id}
                                onUpdateItem={(idx, patch) => updateBatchItem(msg.id, idx, patch)}
                                onRemoveItem={(idx) => removeBatchItem(msg.id, idx)}
                              />
                            ) : msg.parseResult.type === 'debt' ? (
                              <div className="flex items-center gap-3">
                                <div
                                  className={cn(
                                    'h-10 w-10 rounded-xl flex items-center justify-center shrink-0',
                                    msg.parseResult.data.debtType === 'lent'
                                      ? 'bg-rose-500/10'
                                      : 'bg-emerald-500/10',
                                  )}
                                >
                                  <Wallet
                                    className={cn(
                                      'h-5 w-5',
                                      msg.parseResult.data.debtType === 'lent'
                                        ? 'text-rose-500'
                                        : 'text-emerald-500',
                                    )}
                                  />
                                </div>
                                <div className="flex-1 min-w-0">
                                  <p className="text-sm font-semibold text-foreground truncate">
                                    {msg.parseResult.data.title ||
                                      (msg.parseResult.data.debtType === 'lent' ? 'Cho vay' : 'Đi vay')}
                                  </p>
                                  <p className="text-[10px] text-foreground/40">
                                    {msg.parseResult.data.contact_name} ·{' '}
                                    {formatDisplayDate(msg.parseResult.data.date)}
                                  </p>
                                </div>
                                <p
                                  className={cn(
                                    'text-base font-bold font-heading shrink-0',
                                    msg.parseResult.data.debtType === 'lent'
                                      ? 'text-rose-500'
                                      : 'text-emerald-500',
                                  )}
                                >
                                  {msg.parseResult.data.debtType === 'lent' ? '-' : '+'}
                                  {msg.parseResult.data.amount.toLocaleString('vi-VN')}đ
                                </p>
                              </div>
                            ) : null}
                          </div>

                          {/* Confirm/Cancel Buttons */}
                          <div className="flex border-t border-[var(--border)]">
                            <button
                              type="button"
                              onClick={() =>
                                setMessages((prev) =>
                                  prev.map((m) =>
                                    m.id === msg.id ? { ...m, parseResult: undefined } : m,
                                  ),
                                )
                              }
                              disabled={executingId === msg.id}
                              className="flex-1 py-2.5 text-xs font-semibold text-foreground/50 hover:bg-foreground/5 transition-colors disabled:opacity-50 border-r border-[var(--border)]"
                            >
                              Bỏ qua
                            </button>
                            <button
                              type="button"
                              onClick={() => handleConfirm(msg)}
                              disabled={executingId === msg.id}
                              className="flex-[2] py-2.5 text-xs font-bold text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/5 transition-colors flex items-center justify-center gap-1.5 disabled:opacity-50"
                            >
                              {executingId === msg.id ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              ) : (
                                <>
                                  <Check className="h-3.5 w-3.5" />
                                  {msg.parseResult.type === 'batch_transaction'
                                    ? `Lưu tất cả (${msg.parseResult.data.length} khoản)`
                                    : 'Xác nhận & Lưu'}
                                </>
                              )}
                            </button>
                          </div>
                        </motion.div>
                      )}

                      {/* Confirmed badge */}
                      {msg.confirmed && (
                        <div className="flex items-center gap-1 text-[10px] text-emerald-500 font-medium">
                          <Check className="h-3 w-3" /> Đã lưu vào sổ thu chi
                        </div>
                      )}

                      {/* Timestamp */}
                      <p
                        className={cn(
                          'text-[9px] text-foreground/25 px-1',
                          msg.role === 'user' ? 'text-right' : 'text-left',
                        )}
                      >
                        {formatTime(msg.timestamp)}
                      </p>
                    </div>
                  </motion.div>
                ))}

                {/* Typing Indicator */}
                {isPending && (
                  <motion.div
                    initial={{ opacity: 0, y: 5 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="flex gap-2.5"
                  >
                    <div className="h-7 w-7 rounded-lg bg-white dark:bg-slate-800 border border-[var(--border)] flex items-center justify-center shrink-0 shadow-sm overflow-hidden">
                      <img src="/logo-savora.png" alt="Savora" className="w-5 h-5 object-contain" />
                    </div>
                    <div className="bg-foreground/[0.04] border border-[var(--border)] rounded-2xl rounded-tl-md px-4 py-3 flex items-center gap-1">
                      <span className="h-1.5 w-1.5 rounded-full bg-foreground/30 animate-bounce [animation-delay:0ms]" />
                      <span className="h-1.5 w-1.5 rounded-full bg-foreground/30 animate-bounce [animation-delay:150ms]" />
                      <span className="h-1.5 w-1.5 rounded-full bg-foreground/30 animate-bounce [animation-delay:300ms]" />
                    </div>
                  </motion.div>
                )}
              </div>

              {/* Quick Hints */}
              {messages.length <= 1 && (
                <div className="px-5 pb-2 flex flex-wrap gap-1.5 shrink-0">
                  {QUICK_HINTS.map((hint) => (
                    <button
                      key={hint.label}
                      type="button"
                      onClick={() => {
                        if (hint.isTemplate) {
                          setInput(buildSampleTemplate());
                          textareaRef.current?.focus();
                        } else {
                          handleSend(hint.label);
                        }
                      }}
                      disabled={isPending}
                      className="text-[11px] font-medium bg-foreground/[0.04] text-foreground/60 px-3 py-1.5 rounded-full hover:bg-emerald-teal/10 hover:text-emerald-teal transition-colors border border-transparent hover:border-emerald-teal/20 disabled:opacity-50"
                    >
                      {hint.label}
                    </button>
                  ))}
                </div>
              )}

              {/* Multi-line Input Area */}
              <div className="px-4 pt-3 pb-[max(0.85rem,env(safe-area-inset-bottom))] border-t border-[var(--border)] bg-card/90 backdrop-blur-xl shrink-0">
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    handleSend();
                  }}
                  className="flex items-end gap-2"
                >
                  <textarea
                    ref={textareaRef}
                    rows={1}
                    value={input}
                    onChange={(e) => setInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && !e.shiftKey) {
                        e.preventDefault();
                        handleSend();
                      }
                    }}
                    placeholder="Dán danh sách thu chi kèm ngày..."
                    disabled={isPending}
                    className="flex-1 resize-none max-h-[132px] bg-foreground/[0.04] border border-[var(--border)] rounded-xl px-3.5 py-2.5 text-base sm:text-sm leading-relaxed outline-none focus:border-emerald-teal/40 focus:ring-2 focus:ring-emerald-teal/10 transition-all placeholder:text-foreground/30 disabled:opacity-50"
                  />
                  <button
                    type="submit"
                    disabled={!input.trim() || isPending}
                    className="h-10 w-10 shrink-0 rounded-xl bg-gradient-to-r from-emerald-teal to-emerald-teal/80 text-white flex items-center justify-center disabled:opacity-40 disabled:grayscale transition-all shadow-md shadow-emerald-teal/20 hover:shadow-lg hover:scale-105 active:scale-95"
                  >
                    {isPending ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Send className="h-4 w-4 translate-x-0.5 -translate-y-0.5" />
                    )}
                  </button>
                </form>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </>
  );
}
