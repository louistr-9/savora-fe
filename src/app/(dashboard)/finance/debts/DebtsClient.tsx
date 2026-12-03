'use client';

import React, { useState, useMemo } from 'react';
import type { DebtTypeInterface } from './actions';
import { addDebt, updateDebtPayment, deleteDebt, updateDebt } from './actions';
import { useDialog } from '@/components/ui/DialogProvider';
import { 
  Plus, Search, MoreHorizontal, User, Calendar, FileText, 
  Wallet, TrendingUp, Handshake, CheckCircle2, X, Pencil, Trash2
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { AnimatePresence, motion } from 'framer-motion';
import AuthModal from '../../components/AuthModal';

interface DebtsClientProps {
  initialDebts: DebtTypeInterface[];
}

function formatCurrency(amount: number) {
  return new Intl.NumberFormat('vi-VN').format(amount) + ' đ';
}

function formatMoneyInput(value: string): string {
  const num = value.replace(/[^0-9]/g, '');
  if (!num) return '';
  return new Intl.NumberFormat('vi-VN').format(Number(num));
}

function parseMoneyInput(formatted: string): string {
  return formatted.replace(/[^0-9]/g, '');
}

function calculateProgress(paid: number, total: number) {
  if (total === 0) return 0;
  return Math.min(Math.round((paid / total) * 100), 100);
}

export default function DebtsClient({ initialDebts }: DebtsClientProps) {
  const [debts, setDebts] = useState<DebtTypeInterface[]>(initialDebts);
  const [activeTab, setActiveTab] = useState<'all' | 'lent' | 'borrowed'>('all');
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'completed'>('all');
  const { showAlert, showConfirm } = useDialog();
  
  // Modals
  const [showAddModal, setShowAddModal] = useState(false);
  const [showPaymentModal, setShowPaymentModal] = useState<DebtTypeInterface | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [showHistoryModal, setShowHistoryModal] = useState(false);

  // Form states
  const [addForm, setAddForm] = useState({
    type: 'lent' as 'lent' | 'borrowed',
    contact_name: '',
    amount: '',
    date: new Date().toISOString().split('T')[0],
    due_date: '',
    notes: '',
    group_name: 'Bạn bè',
  });
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [paymentAmount, setPaymentAmount] = useState('');
  const [paymentDate, setPaymentDate] = useState(new Date().toISOString().split('T')[0]);

  // Derived state
  const lentDebts = useMemo(() => debts.filter(d => d.type === 'lent' && d.status !== 'archived'), [debts]);
  const borrowedDebts = useMemo(() => debts.filter(d => d.type === 'borrowed' && d.status !== 'archived'), [debts]);
  const archivedDebts = useMemo(() => debts.filter(d => d.status === 'archived').sort((a, b) => new Date(b.updated_at || b.date).getTime() - new Date(a.updated_at || a.date).getTime()), [debts]);

  const totalLent = lentDebts.filter(d => d.status === 'active').reduce((acc, d) => acc + (d.amount - d.paid_amount), 0);
  const totalBorrowed = borrowedDebts.filter(d => d.status === 'active').reduce((acc, d) => acc + (d.amount - d.paid_amount), 0);
  const netPosition = totalLent - totalBorrowed;

  const activeDebtsLentCount = lentDebts.filter(d => d.status === 'active').length;
  const activeDebtsBorrowedCount = borrowedDebts.filter(d => d.status === 'active').length;

  const displayedList = useMemo(() => {
    let list = activeTab === 'all' ? debts.filter(d => d.status !== 'archived') : activeTab === 'lent' ? lentDebts : borrowedDebts;
    
    if (statusFilter !== 'all') {
      list = list.filter(d => d.status === statusFilter);
    }
    
    if (searchTerm.trim()) {
      const term = searchTerm.toLowerCase();
      list = list.filter(d => d.contact_name.toLowerCase().includes(term) || d.notes?.toLowerCase().includes(term));
    }
    
    return [...list].sort((a, b) => {
      // Đẩy completed xuống dưới cùng
      if (a.status === 'active' && b.status === 'completed') return -1;
      if (a.status === 'completed' && b.status === 'active') return 1;
      
      // Nếu cùng completed, ưu tiên mới hoàn thành lên trước
      if (a.status === 'completed' && b.status === 'completed') {
        return new Date(b.updated_at || b.date).getTime() - new Date(a.updated_at || a.date).getTime();
      }
      
      // Nếu cùng active, ưu tiên mới tạo lên trước
      return new Date(b.created_at || b.date).getTime() - new Date(a.created_at || a.date).getTime();
    });
  }, [activeTab, debts, lentDebts, borrowedDebts, statusFilter, searchTerm]);

  // Handlers
  const handleAddSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!addForm.contact_name || !addForm.amount) return;
    
    setIsSubmitting(true);
    try {
      const data = {
        ...addForm,
        amount: Number(parseMoneyInput(addForm.amount))
      };
      
      if (editingId) {
        const res = await updateDebt(editingId, data);
        if (res.success) {
          setDebts(prev => prev.map(d => d.id === editingId ? { ...d, ...data } : d));
          setShowAddModal(false);
          setEditingId(null);
          setAddForm({
            type: activeTab === 'all' ? 'lent' : activeTab,
            contact_name: '',
            amount: '',
            date: new Date().toISOString().split('T')[0],
            due_date: '',
            notes: '',
            group_name: 'Bạn bè',
          });
        } else {
          await showAlert('Lỗi: ' + (res.error || 'Unknown error'));
        }
      } else {
        const res = await addDebt(data);
        if (res.success && res.debt) {
          setDebts(prev => [res.debt as DebtTypeInterface, ...prev]);
          setShowAddModal(false);
          setAddForm({
            type: activeTab === 'all' ? 'lent' : activeTab,
            contact_name: '',
            amount: '',
            date: new Date().toISOString().split('T')[0],
            due_date: '',
            notes: '',
            group_name: 'Bạn bè',
          });
        } else {
          if (res.error?.includes('đăng nhập') || res.error?.includes('Unauthorized')) {
            setAuthModalOpen(true);
          } else {
            await showAlert('Lỗi khi thêm nợ: ' + (res.error || 'Unknown error'));
          }
        }
      }
    } catch (error: any) {
      if (error.message?.includes('Unauthorized')) setAuthModalOpen(true);
      else await showAlert('Đã xảy ra lỗi hệ thống.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleEditClick = (debt: DebtTypeInterface) => {
    setOpenMenuId(null);
    setEditingId(debt.id);
    setAddForm({
      type: debt.type,
      contact_name: debt.contact_name,
      amount: debt.amount.toString(),
      date: debt.date,
      due_date: debt.due_date || '',
      notes: debt.notes || '',
      group_name: debt.group_name || '',
    });
    setShowAddModal(true);
  };

  const handleDelete = async (id: string) => {
    setOpenMenuId(null);
    const isConfirmed = await showConfirm('Bạn có chắc chắn muốn đưa khoản này vào lịch sử (Archive)?', { destructive: true });
    if (isConfirmed) {
      const res = await updateDebt(id, { status: 'archived' });
      if (res.success) {
        setDebts(prev => prev.map(d => d.id === id ? { ...d, status: 'archived', updated_at: new Date().toISOString() } : d));
      } else {
        if (res.error?.includes('đăng nhập') || res.error?.includes('Unauthorized')) {
          setAuthModalOpen(true);
        } else {
          await showAlert('Lỗi khi lưu trữ: ' + res.error);
        }
      }
    }
  };

  const handleHardDelete = async (id: string) => {
    const isConfirmed = await showConfirm('Xóa vĩnh viễn khoản này khỏi hệ thống? Hành động này không thể hoàn tác.', { destructive: true });
    if (isConfirmed) {
      const res = await deleteDebt(id);
      if (res.success) {
        setDebts(prev => prev.filter(d => d.id !== id));
      } else {
        await showAlert('Lỗi khi xóa: ' + (res.error || 'Unknown error'));
      }
    }
  };

  const handlePaymentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!showPaymentModal || !paymentAmount) return;

    setIsSubmitting(true);
    try {
      const amt = Number(paymentAmount.replace(/[^0-9]/g, ''));
      const res = await updateDebtPayment(showPaymentModal.id, amt, paymentDate);
      
      if (res.success) {
        setDebts(prev => prev.map(d => {
          if (d.id === showPaymentModal.id) {
            const newPaid = Number(d.paid_amount) + amt;
            return {
              ...d,
              paid_amount: newPaid,
              status: newPaid >= Number(d.amount) ? 'completed' : 'active'
            };
          }
          return d;
        }));
        setShowPaymentModal(null);
        setPaymentAmount('');
      } else {
        if (res.error?.includes('đăng nhập') || res.error?.includes('Unauthorized')) {
          setShowPaymentModal(null);
          setAuthModalOpen(true);
        } else {
          await showAlert('Lỗi thanh toán: ' + res.error);
        }
      }
    } catch (error: any) {
      if (error.message?.includes('Unauthorized')) setAuthModalOpen(true);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="w-full pb-20 lg:pb-10 animate-fade-in max-w-7xl mx-auto space-y-6">
      {/* Header Info */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-end gap-4">
        <div>
          <h1 className="text-2xl lg:text-3xl font-heading font-bold text-foreground">Nợ & Cho vay</h1>
          <p className="text-sm text-foreground/60 mt-1">Quản lý các khoản nợ phải trả và khoản tiền bạn đã cho người khác vay.</p>
        </div>
        <div className="flex gap-2">
          <button 
            onClick={() => setShowHistoryModal(true)}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl border border-[var(--border)] bg-card text-sm font-medium hover:bg-slate-50 transition-colors"
          >
            <FileText className="w-4 h-4" />
            Lịch sử tất cả
          </button>
          <button 
            onClick={() => { setAddForm(prev => ({...prev, type: activeTab === 'all' ? 'lent' : activeTab})); setShowAddModal(true); }}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-blue-600 text-white text-sm font-medium hover:bg-blue-700 shadow-sm transition-colors"
          >
            <Plus className="w-4 h-4" />
            Thêm mới
          </button>
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {/* Lent */}
        <div className="bg-gradient-to-br from-indigo-500 to-purple-600 rounded-2xl p-5 text-white shadow-lg relative overflow-hidden">
          <div className="absolute top-0 right-0 p-4 opacity-20">
            <Handshake className="w-20 h-20" />
          </div>
          <p className="text-white/80 text-sm font-medium mb-1">Bạn đã cho vay</p>
          <h3 className="text-3xl font-bold font-heading">{formatCurrency(totalLent)}</h3>
          <p className="text-white/80 text-xs mt-2">{activeDebtsLentCount} khoản vay đang hoạt động</p>
        </div>

        {/* Borrowed */}
        <div className="bg-gradient-to-br from-rose-500 to-red-600 rounded-2xl p-5 text-white shadow-lg relative overflow-hidden">
          <div className="absolute top-0 right-0 p-4 opacity-20">
            <Wallet className="w-20 h-20" />
          </div>
          <p className="text-white/80 text-sm font-medium mb-1">Bạn đang nợ</p>
          <h3 className="text-3xl font-bold font-heading">{formatCurrency(totalBorrowed)}</h3>
          <p className="text-white/80 text-xs mt-2">{activeDebtsBorrowedCount} khoản nợ đang hoạt động</p>
        </div>

        {/* Net Position */}
        <div className="bg-card border border-[var(--border)] rounded-2xl p-5 shadow-sm relative overflow-hidden">
          <div className="absolute top-0 right-0 p-4 opacity-10">
            <TrendingUp className={cn("w-20 h-20", netPosition >= 0 ? 'text-emerald-500' : 'text-rose-500')} />
          </div>
          <p className="text-foreground/60 text-sm font-medium mb-1">Vị thế ròng</p>
          <h3 className={cn("text-3xl font-bold font-heading", netPosition >= 0 ? 'text-emerald-600' : 'text-rose-600')}>
            {netPosition > 0 ? '+' : ''}{formatCurrency(netPosition)}
          </h3>
          <p className="text-foreground/60 text-xs mt-2">Bạn đang ở vị thế {netPosition >= 0 ? 'có lợi' : 'bất lợi'}</p>
        </div>
      </div>

      {/* Main Content Area */}
      <div className="bg-card border border-[var(--border)] rounded-2xl p-4 md:p-6 shadow-sm">
        {/* Tabs & Filters */}
        <div className="flex flex-col md:flex-row justify-between items-stretch md:items-center gap-3 md:gap-4 mb-6">
          <div className="flex p-1 bg-slate-100 dark:bg-slate-800 rounded-xl overflow-x-auto hide-scrollbar">
            <button
              onClick={() => setActiveTab('all')}
              className={cn(
                "flex-1 sm:flex-none whitespace-nowrap shrink-0 px-3 sm:px-4 py-2 rounded-lg text-xs sm:text-sm font-medium transition-all",
                activeTab === 'all' ? "bg-white dark:bg-slate-700 text-foreground shadow-sm" : "text-foreground/60 hover:text-foreground"
              )}
            >
              Tất cả ({debts.filter(d => d.status !== 'archived').length})
            </button>
            <button
              onClick={() => setActiveTab('lent')}
              className={cn(
                "flex-1 sm:flex-none whitespace-nowrap shrink-0 px-3 sm:px-4 py-2 rounded-lg text-xs sm:text-sm font-medium transition-all",
                activeTab === 'lent' ? "bg-white dark:bg-slate-700 text-indigo-600 shadow-sm" : "text-foreground/60 hover:text-foreground"
              )}
            >
              Cho vay ({lentDebts.length})
            </button>
            <button
              onClick={() => setActiveTab('borrowed')}
              className={cn(
                "flex-1 sm:flex-none whitespace-nowrap shrink-0 px-3 sm:px-4 py-2 rounded-lg text-xs sm:text-sm font-medium transition-all",
                activeTab === 'borrowed' ? "bg-white dark:bg-slate-700 text-rose-600 shadow-sm" : "text-foreground/60 hover:text-foreground"
              )}
            >
              Tôi nợ ({borrowedDebts.length})
            </button>
          </div>

          <div className="flex flex-col sm:flex-row w-full md:w-auto gap-2">
            <div className="relative flex-1 md:w-64">
              <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-foreground/40" />
              <input 
                type="text" 
                placeholder={activeTab === 'lent' ? "Tìm kiếm người vay..." : "Tìm kiếm chủ nợ..."}
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full pl-9 pr-4 py-2 text-base sm:text-sm bg-slate-50 dark:bg-slate-800/50 border border-[var(--border)] rounded-xl outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all"
              />
            </div>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as any)}
              className="px-3 py-2 text-base sm:text-sm bg-slate-50 dark:bg-slate-800/50 border border-[var(--border)] rounded-xl outline-none focus:ring-2 focus:ring-indigo-500/20"
            >
              <option value="all">Tất cả trạng thái</option>
              <option value="active">Đang hoạt động</option>
              <option value="completed">Đã hoàn tất</option>
            </select>
          </div>
        </div>

        {/* List */}
        <div className="space-y-4">
          {displayedList.length === 0 ? (
            <div className="text-center py-12">
              <div className="w-20 h-20 bg-slate-100 dark:bg-slate-800 rounded-full flex items-center justify-center mx-auto mb-4">
                <Handshake className="w-10 h-10 text-foreground/30" />
              </div>
              <h3 className="text-lg font-semibold text-foreground mb-1">Chưa có khoản nào</h3>
              <p className="text-sm text-foreground/50 max-w-sm mx-auto mb-6">
                Bạn chưa có khoản {activeTab === 'lent' ? 'cho vay' : 'nợ'} nào. Nhấn Thêm mới để bắt đầu ghi chú.
              </p>
              <button 
                onClick={() => { setAddForm(prev => ({...prev, type: activeTab === 'all' ? 'lent' : activeTab})); setShowAddModal(true); }}
                className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-sm font-medium hover:bg-indigo-700 shadow-sm transition-colors"
              >
                + Thêm khoản đầu tiên
              </button>
            </div>
          ) : (
            displayedList.map(debt => {
              const progress = calculateProgress(debt.paid_amount, debt.amount);
              const remaining = debt.amount - debt.paid_amount;
              const isCompleted = debt.status === 'completed';

              return (
                <div key={debt.id} className={cn(
                  "flex flex-col md:flex-row gap-4 p-4 rounded-xl border border-[var(--border)] transition-colors bg-slate-50/50 dark:bg-slate-800/20",
                  !isCompleted && "hover:border-indigo-200"
                )}>
                  {/* Left info */}
                  <div className="flex items-center gap-3 md:w-1/4 shrink-0">
                    <div className="w-10 h-10 rounded-full bg-slate-200 dark:bg-slate-700 flex flex-col items-center justify-center text-xs font-bold text-slate-600 dark:text-slate-300">
                      <User className="w-5 h-5" />
                    </div>
                    <div>
                      <p className="font-semibold text-foreground">{debt.contact_name}</p>
                      <div className="flex items-center gap-2 mt-0.5">
                        <span className="text-xs text-foreground/60 truncate max-w-[120px]">{debt.notes || 'Không có ghi chú'}</span>
                        {debt.group_name && (
                          <span className="text-[10px] px-1.5 py-0.5 rounded bg-indigo-100 text-indigo-700 dark:bg-indigo-900/30 dark:text-indigo-300 font-medium whitespace-nowrap">
                            {debt.group_name}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Middle Stats */}
                  <div className="flex-1 grid grid-cols-2 lg:grid-cols-4 gap-4 items-center">
                    <div>
                      <p className="text-[11px] text-foreground/50 uppercase tracking-wider mb-1">Tổng {activeTab === 'lent' ? 'cho vay' : 'nợ'}</p>
                      <p className="font-semibold text-foreground">{formatCurrency(debt.amount)}</p>
                    </div>
                    
                    <div>
                      <p className="text-[11px] text-foreground/50 uppercase tracking-wider mb-1">Đã trả</p>
                      <div className="flex items-center gap-2">
                        <p className="font-semibold text-indigo-600 dark:text-indigo-400">{formatCurrency(debt.paid_amount)}</p>
                      </div>
                    </div>

                    <div>
                      <p className="text-[11px] text-foreground/50 uppercase tracking-wider mb-1">Còn lại</p>
                      <p className={cn("font-semibold", isCompleted ? "text-emerald-600" : "text-rose-600")}>
                        {formatCurrency(remaining)}
                      </p>
                    </div>

                    <div>
                      <p className="text-[11px] text-foreground/50 uppercase tracking-wider mb-1">Hạn trả</p>
                      {debt.due_date ? (
                        <div className="flex items-center gap-1.5">
                          <Calendar className="w-3.5 h-3.5 text-foreground/50" />
                          <p className="text-sm font-medium">{new Date(debt.due_date).toLocaleDateString('vi-VN')}</p>
                        </div>
                      ) : (
                        <p className="text-sm text-foreground/50">—</p>
                      )}
                    </div>
                  </div>

                  {/* Progress bar */}
                  <div className="md:w-32 flex flex-col justify-center shrink-0">
                     <div className="flex justify-between items-end mb-1 text-[11px] font-medium text-foreground/60">
                       <span>Tiến độ</span>
                       <span>{progress}%</span>
                     </div>
                     <div className="h-2 w-full bg-slate-200 dark:bg-slate-700 rounded-full overflow-hidden">
                       <motion.div 
                         initial={{ width: 0 }}
                         animate={{ width: `${progress}%` }}
                         className={cn("h-full rounded-full transition-all duration-1000", isCompleted ? "bg-emerald-500" : "bg-indigo-500")}
                       />
                     </div>
                  </div>

                  {/* Actions */}
                  <div className="flex items-center justify-end gap-2 shrink-0">
                    {!isCompleted ? (
                      <button 
                        onClick={() => setShowPaymentModal(debt)}
                        className="px-3 py-1.5 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 dark:bg-indigo-900/30 dark:text-indigo-300 dark:hover:bg-indigo-900/50 rounded-lg text-xs font-semibold transition-colors"
                      >
                        Ghi nhận
                      </button>
                    ) : (
                      <div className="flex items-center gap-1 text-emerald-600 bg-emerald-50 px-2 py-1.5 rounded-lg text-xs font-medium border border-emerald-100">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Đã thanh toán
                      </div>
                    )}
                    <div className="relative">
                      <button 
                        onClick={() => setOpenMenuId(openMenuId === debt.id ? null : debt.id)}
                        className="p-1.5 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg text-foreground/40 transition-colors"
                      >
                        <MoreHorizontal className="w-4 h-4" />
                      </button>
                      
                      <AnimatePresence>
                        {openMenuId === debt.id && (
                          <>
                            <div className="fixed inset-0 z-40" onClick={() => setOpenMenuId(null)} />
                            <motion.div
                              initial={{ opacity: 0, scale: 0.95 }}
                              animate={{ opacity: 1, scale: 1 }}
                              exit={{ opacity: 0, scale: 0.95 }}
                              transition={{ duration: 0.1 }}
                              className="absolute right-0 top-full mt-1 w-36 bg-card rounded-xl shadow-lg border border-[var(--border)] py-1 z-50 overflow-hidden"
                            >
                              <button 
                                onClick={() => handleEditClick(debt)}
                                className="w-full px-3 py-2 text-left text-sm flex items-center gap-2 hover:bg-slate-50 dark:hover:bg-slate-800 text-foreground/80 transition-colors"
                              >
                                <Pencil className="w-4 h-4" /> Chỉnh sửa
                              </button>
                              <button 
                                onClick={() => handleDelete(debt.id)}
                                className="w-full px-3 py-2 text-left text-sm flex items-center gap-2 hover:bg-rose-50 dark:hover:bg-rose-900/20 text-rose-600 transition-colors"
                              >
                                <Trash2 className="w-4 h-4" /> Xóa khoản
                              </button>
                            </motion.div>
                          </>
                        )}
                      </AnimatePresence>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* Add Debt Modal */}
      <AnimatePresence>
        {showAddModal && (
          <div className="fixed inset-0 z-[110] flex items-center justify-center p-3 sm:p-4">
            <motion.div 
              initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
              onClick={() => { setShowAddModal(false); setEditingId(null); }}
              className="absolute inset-0 bg-black/40 backdrop-blur-sm"
            />
            <motion.div 
              initial={{ y: 50, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 50, opacity: 0 }}
              className="relative w-full max-w-lg bg-card rounded-2xl shadow-xl overflow-hidden flex flex-col max-h-[88dvh]"
            >
              <div className="flex items-center justify-between p-4 md:p-6 border-b border-[var(--border)] shrink-0">
                <h3 className="text-lg sm:text-xl font-heading font-bold text-foreground">
                  {editingId ? 'Cập nhật khoản nợ' : 'Thêm khoản mới'}
                </h3>
                <button 
                  onClick={() => { setShowAddModal(false); setEditingId(null); }}
                  className="p-2 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-full transition-colors"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <form onSubmit={handleAddSubmit} className="p-4 sm:p-5 overflow-y-auto space-y-4">
                <div className="flex p-1 bg-slate-100 dark:bg-slate-800 rounded-xl mb-2">
                  <button type="button" onClick={() => setAddForm(prev => ({...prev, type: 'lent'}))} className={cn("flex-1 py-2 text-sm font-medium rounded-lg transition-all", addForm.type === 'lent' ? "bg-white dark:bg-slate-700 shadow text-indigo-600" : "text-foreground/60")}>Cho vay</button>
                  <button type="button" onClick={() => setAddForm(prev => ({...prev, type: 'borrowed'}))} className={cn("flex-1 py-2 text-sm font-medium rounded-lg transition-all", addForm.type === 'borrowed' ? "bg-white dark:bg-slate-700 shadow text-rose-600" : "text-foreground/60")}>Tôi nợ</button>
                </div>

                <div>
                  <label className="block text-xs font-medium text-foreground/70 mb-1">Người {addForm.type === 'lent' ? 'vay' : 'cho vay'} <span className="text-red-500">*</span></label>
                  <input required value={addForm.contact_name} onChange={e => setAddForm({...addForm, contact_name: e.target.value})} className="w-full px-3 py-2.5 bg-background border border-[var(--border)] rounded-lg text-base sm:text-sm outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500" placeholder="Ví dụ: Nam" />
                </div>
                
                <div>
                  <label className="block text-xs font-medium text-foreground/70 mb-1">Số tiền <span className="text-red-500">*</span></label>
                  <div className="relative">
                    <input required value={addForm.amount} onChange={e => setAddForm({...addForm, amount: formatMoneyInput(e.target.value)})} type="text" inputMode="numeric" className="w-full px-3 py-2.5 pr-8 bg-background border border-[var(--border)] rounded-lg text-base sm:text-sm outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500" placeholder="2.000.000" />
                    <span className="absolute right-3 top-1/2 -translate-y-1/2 text-foreground/40 font-medium">đ</span>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-foreground/70 mb-1">Ngày <span className="text-red-500">*</span></label>
                    <input required type="date" value={addForm.date} onChange={e => setAddForm({...addForm, date: e.target.value})} className="w-full px-3 py-2.5 bg-background border border-[var(--border)] rounded-lg text-base sm:text-sm outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500" />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-foreground/70 mb-1">Hạn trả</label>
                    <input type="date" value={addForm.due_date} onChange={e => setAddForm({...addForm, due_date: e.target.value})} className="w-full px-3 py-2.5 bg-background border border-[var(--border)] rounded-lg text-base sm:text-sm outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500" />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-foreground/70 mb-1">Nhóm</label>
                  <div className="flex flex-wrap gap-2">
                    {['Gia đình', 'Bạn bè', 'Đồng nghiệp', 'Khác'].map(group => (
                      <button key={group} type="button" onClick={() => setAddForm({...addForm, group_name: group})} className={cn("px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors", addForm.group_name === group ? "bg-indigo-50 border-indigo-200 text-indigo-700 dark:bg-indigo-900/30 dark:border-indigo-800 dark:text-indigo-300" : "bg-transparent border-[var(--border)] text-foreground/60 hover:bg-slate-50")}>
                        {group}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-foreground/70 mb-1">Ghi chú</label>
                  <input value={addForm.notes} onChange={e => setAddForm({...addForm, notes: e.target.value})} className="w-full px-3 py-2.5 bg-background border border-[var(--border)] rounded-lg text-base sm:text-sm outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500" placeholder="Mục đích..." />
                </div>

                <div className="flex gap-3 pt-2">
                  <button type="button" onClick={() => { setShowAddModal(false); setEditingId(null); }} className="flex-1 py-3 px-4 rounded-xl border border-[var(--border)] text-foreground font-semibold hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors">
                    Hủy bỏ
                  </button>
                  <button type="submit" disabled={isSubmitting} className="flex-1 py-3 px-4 rounded-xl bg-indigo-600 text-white font-semibold hover:bg-indigo-700 disabled:opacity-50 transition-colors">
                    {isSubmitting ? 'Đang lưu...' : (editingId ? 'Cập nhật' : 'Thêm mới')}
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Record Payment Modal */}
      <AnimatePresence>
        {showPaymentModal && (
          <div className="fixed inset-0 z-[110] flex items-center justify-center p-3 sm:p-4">
            <motion.div 
              initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
              onClick={() => setShowPaymentModal(null)}
              className="absolute inset-0 bg-black/40 backdrop-blur-sm"
            />
            <motion.div 
              initial={{ opacity: 0, scale: 0.95, y: 10 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.95, y: 10 }}
              className="relative bg-card w-full max-w-sm rounded-2xl shadow-xl overflow-hidden max-h-[88dvh] flex flex-col"
            >
              <div className="flex justify-between items-center p-4 border-b border-[var(--border)] shrink-0">
                <h3 className="font-semibold">Ghi nhận thanh toán</h3>
                <button onClick={() => setShowPaymentModal(null)} className="p-1.5 text-foreground/50 hover:text-foreground bg-slate-100 dark:bg-slate-800 rounded-full transition-colors">
                  <X className="w-4 h-4" />
                </button>
              </div>
              <form onSubmit={handlePaymentSubmit} className="p-4 sm:p-5 overflow-y-auto space-y-4">
                <div className="bg-slate-50 dark:bg-slate-800/50 p-3 rounded-lg border border-[var(--border)]">
                   <p className="text-xs text-foreground/60 mb-1">{showPaymentModal.type === 'lent' ? 'Nhận tiền từ' : 'Trả tiền cho'}</p>
                   <p className="font-semibold text-foreground">{showPaymentModal.contact_name}</p>
                   <div className="flex justify-between mt-2 pt-2 border-t border-[var(--border)]">
                      <span className="text-xs text-foreground/60">Còn lại cần thanh toán:</span>
                      <span className="text-xs font-semibold text-rose-500">{formatCurrency(showPaymentModal.amount - showPaymentModal.paid_amount)}</span>
                   </div>
                </div>
                
                <div>
                  <label className="block text-xs font-medium text-foreground/70 mb-1">Số tiền thanh toán <span className="text-red-500">*</span></label>
                  <div className="relative">
                    <input required value={paymentAmount} onChange={e => setPaymentAmount(formatMoneyInput(e.target.value))} type="text" inputMode="numeric" className="w-full px-3 py-2.5 pr-8 bg-background border border-[var(--border)] rounded-lg text-base sm:text-sm outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500" placeholder="Nhập số tiền..." />
                    <span className="absolute right-3 top-1/2 -translate-y-1/2 text-foreground/40 font-medium">đ</span>
                  </div>
                  <div className="flex gap-2 mt-2">
                     <button type="button" onClick={() => setPaymentAmount(formatMoneyInput((showPaymentModal.amount - showPaymentModal.paid_amount).toString()))} className="text-xs px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-foreground/70 hover:bg-slate-200 transition-colors">Thanh toán toàn bộ</button>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-foreground/70 mb-1">Ngày thanh toán <span className="text-red-500">*</span></label>
                  <input required type="date" value={paymentDate} onChange={e => setPaymentDate(e.target.value)} className="w-full px-3 py-2.5 bg-background border border-[var(--border)] rounded-lg text-base sm:text-sm outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500" />
                </div>

                <div className="pt-2">
                  <button disabled={isSubmitting || !paymentAmount} type="submit" className="w-full py-2.5 bg-indigo-600 text-white rounded-xl text-sm font-semibold hover:bg-indigo-700 transition-colors disabled:opacity-50">
                    {isSubmitting ? 'Đang lưu...' : 'Xác nhận thanh toán'}
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
      {/* History Modal */}
      <AnimatePresence>
        {showHistoryModal && (
          <div className="fixed inset-0 z-[110] flex items-center justify-center p-3 sm:p-4">
            <motion.div 
              initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
              onClick={() => setShowHistoryModal(false)}
              className="absolute inset-0 bg-black/40 backdrop-blur-sm"
            />
            <motion.div 
              initial={{ opacity: 0, scale: 0.95, y: 10 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.95, y: 10 }}
              className="relative bg-card w-full max-w-2xl rounded-2xl shadow-xl overflow-hidden flex flex-col max-h-[85dvh]"
            >
              <div className="flex justify-between items-center p-4 md:p-6 border-b border-[var(--border)] shrink-0">
                <h3 className="text-xl font-heading font-bold text-foreground flex items-center gap-2">
                  <FileText className="w-5 h-5 text-foreground/50" />
                  Lịch sử lưu trữ
                </h3>
                <button onClick={() => setShowHistoryModal(false)} className="p-2 text-foreground/50 hover:text-foreground hover:bg-slate-100 dark:hover:bg-slate-800 rounded-full transition-colors">
                  <X className="w-5 h-5" />
                </button>
              </div>
              <div className="p-4 overflow-y-auto space-y-3">
                {archivedDebts.length === 0 ? (
                  <div className="text-center py-12 text-foreground/50">
                    Chưa có khoản nợ nào trong lịch sử.
                  </div>
                ) : (
                  archivedDebts.map(debt => (
                    <div key={debt.id} className="flex justify-between items-center p-4 rounded-xl border border-[var(--border)] bg-slate-50 dark:bg-slate-800/30">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className={cn("text-[10px] px-2 py-0.5 rounded font-medium", debt.type === 'lent' ? 'bg-indigo-100 text-indigo-700' : 'bg-rose-100 text-rose-700')}>
                            {debt.type === 'lent' ? 'Cho vay' : 'Tôi nợ'}
                          </span>
                          <span className="font-semibold text-foreground">{debt.contact_name}</span>
                        </div>
                        <p className="text-sm font-medium mt-1">{formatCurrency(debt.amount)}</p>
                        <p className="text-xs text-foreground/50 mt-0.5">
                          {debt.status === 'archived' ? 'Đã lưu trữ vào: ' : 'Hoàn thành vào: '}
                          {new Date(debt.updated_at || debt.created_at).toLocaleDateString('vi-VN')}
                        </p>
                      </div>
                      <button
                        onClick={() => handleHardDelete(debt.id)}
                        className="p-2 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-900/20 rounded-lg transition-colors"
                        title="Xóa vĩnh viễn"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ))
                )}
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      <AuthModal isOpen={authModalOpen} onClose={() => setAuthModalOpen(false)} />
    </div>
  );
}

