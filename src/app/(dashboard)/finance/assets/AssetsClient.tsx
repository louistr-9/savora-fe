'use client';

import React, { useState, useMemo, useEffect } from 'react';
import { io } from 'socket.io-client';
import type { AssetType } from './actions';
import { addAsset, deleteAsset } from './actions';
import { createRecurringTransaction } from '../recurringActions';
import { useDialog } from '@/components/ui/DialogProvider';
import { 
  Plus, Search, MoreHorizontal, Building2, Coins, CircleDollarSign, 
  Briefcase, Wallet, TrendingUp, TrendingDown, X, Trash2, Lightbulb, Bitcoin, RefreshCcw, PiggyBank,
  ChevronRight, ArrowLeft, Landmark
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { AnimatePresence, motion } from 'framer-motion';
import dynamic from 'next/dynamic';

const AssetPieChart = dynamic(() => import('./AssetPieChart'), { 
  ssr: false, 
  loading: () => <div className="w-full h-full rounded-full border-8 border-slate-100 dark:border-slate-800 animate-pulse" /> 
});
const AssetLineChart = dynamic(() => import('./AssetLineChart'), { 
  ssr: false, 
  loading: () => <div className="w-full h-full bg-slate-100/50 dark:bg-slate-800/50 animate-pulse rounded" /> 
});



const ASSET_TYPES = {
  real_estate: { label: 'Bất động sản', icon: Building2, color: '#F59E0B', bg: 'bg-amber-500/10 text-amber-600 dark:bg-amber-500/20 dark:text-amber-400' },
  cash: { label: 'Tiền mặt', icon: Coins, color: '#3B82F6', bg: 'bg-blue-500/10 text-blue-600 dark:bg-blue-500/20 dark:text-blue-400' },
  gold: { label: 'Vàng', icon: CircleDollarSign, color: '#EAB308', bg: 'bg-yellow-500/10 text-yellow-600 dark:bg-yellow-500/20 dark:text-yellow-400' },
  stock: { label: 'Chứng khoán', icon: Briefcase, color: '#8B5CF6', bg: 'bg-violet-500/10 text-violet-600 dark:bg-violet-500/20 dark:text-violet-400' },
  crypto: { label: 'Tiền ảo', icon: Bitcoin, color: '#10B981', bg: 'bg-emerald-500/10 text-emerald-600 dark:bg-emerald-500/20 dark:text-emerald-400' },
  saving: { label: 'Tiết kiệm / Bỏ heo', icon: PiggyBank, color: '#6366F1', bg: 'bg-indigo-500/10 text-indigo-600 dark:bg-indigo-500/20 dark:text-indigo-400' },
};

function formatCurrency(amount: number) {
  return new Intl.NumberFormat('vi-VN').format(Math.round(amount)) + ' đ';
}

// Format input value with thousand separators (1000000 -> 1.000.000)
function formatMoneyInput(value: string): string {
  const num = value.replace(/[^0-9]/g, '');
  if (!num) return '';
  return new Intl.NumberFormat('vi-VN').format(Number(num));
}

// Parse formatted money back to raw number string
function parseMoneyInput(formatted: string): string {
  return formatted.replace(/[^0-9]/g, '');
}

// Generate dummy data for mini charts to make it look like the design
function generateDummyChartData() {
  const data = [];
  let current = 100;
  for (let i = 0; i < 20; i++) {
    current = current + (Math.random() - 0.4) * 10;
    data.push({ value: current });
  }
  return data;
}

// Safe date formatter
function formatDate(dateStr: string | undefined | null): string {
  if (!dateStr) return 'N/A';
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return 'N/A';
  return d.toLocaleDateString('vi-VN');
}

export default function AssetsClient({ initialAssets, cashBalance }: { initialAssets: AssetType[], cashBalance: number }) {
  const [assets, setAssets] = useState<AssetType[]>(initialAssets);
  const [filterType, setFilterType] = useState<string>('all');
  const { showAlert, showConfirm } = useDialog();
  const [showAddModal, setShowAddModal] = useState(false);

  const [marketData, setMarketData] = useState<Record<string, { price: number, change24h: number, sparkline7d: number[] }>>({});
  const [savingHistory, setSavingHistory] = useState<Record<string, { totalCount: number, history: any[], totalAmount: number }>>({});

  useEffect(() => {
    const fetchSavingData = async () => {
      const savingAssets = initialAssets.filter(a => a.type === 'saving');
      for (const asset of savingAssets) {
        try {
          const res = await fetch(`/api/assets/saving-history?name=${encodeURIComponent(asset.name)}`);
          const data = await res.json();
          if (data && data.history) {
            setSavingHistory(prev => ({
              ...prev,
              [asset.id]: data
            }));
          }
        } catch (e) {
          console.error('Failed to fetch saving history for', asset.name);
        }
      }
    };
    fetchSavingData();
  }, [initialAssets]);

  useEffect(() => {
    const fetchMarketData = async () => {
      const dynamicAssets = initialAssets.filter(a => (a.type === 'stock' || a.type === 'crypto' || a.type === 'gold') && a.symbol);
      const uniqueSymbols = Array.from(new Set(dynamicAssets.map(a => `${a.type}:${a.symbol}`)));
      
      for (const key of uniqueSymbols) {
        const [type, symbol] = key.split(':');
        try {
          const res = await fetch(`/api/assets/live-price?type=${type}&symbol=${symbol}`);
          const data = await res.json();
          if (data.price) {
            setMarketData(prev => ({
              ...prev,
              [key]: {
                price: data.price,
                change24h: data.change24h || 0,
                sparkline7d: data.sparkline7d || []
              }
            }));
            
            // Also sync the live value silently without triggering a reload
            setAssets(prevAssets => prevAssets.map(a => {
              if (a.type === type && a.symbol === symbol && a.quantity) {
                return { ...a, value: data.price * a.quantity };
              }
              return a;
            }));
          }
        } catch (e) {
          console.error('Failed to fetch market data for', symbol);
        }
      }
    };
    fetchMarketData();
  }, [initialAssets]);
  useEffect(() => {
    const socket = io(process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5005'); // Connect to Backend

    socket.on('connect', () => {
      console.log('Connected to Market WebSocket');
    });

    socket.on('market_update', (payload) => {
      if (payload.source === 'crypto' && payload.data) {
        const prices = payload.data;
        const USD_TO_VND = 25400; // Same constant as backend
        
        setAssets(prevAssets => {
          let hasChanges = false;
          const updated = prevAssets.map(asset => {
            if (asset.type === 'crypto' && asset.symbol && asset.quantity) {
              let searchSymbol = asset.symbol.toUpperCase();
              if (!searchSymbol.endsWith('USDT')) searchSymbol += 'USDT';
              
              if (prices[searchSymbol]) {
                const newValue = asset.quantity * prices[searchSymbol] * USD_TO_VND;
                if (asset.value !== newValue) {
                  hasChanges = true;
                  return { ...asset, value: newValue };
                }
              }
            }
            return asset;
          });
          
          return hasChanges ? updated : prevAssets;
        });
      }
    });

    return () => {
      socket.disconnect();
    };
  }, []);
  
  // Form states
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [syncCashFlow, setSyncCashFlow] = useState(true);
  const [step, setStep] = useState(1);
  const [autoSave, setAutoSave] = useState(false);
  const [goldUnit, setGoldUnit] = useState<'lượng' | 'chỉ' | 'phân'>('chỉ');
  
  const [addForm, setAddForm] = useState({
    name: '',
    type: 'cash' as AssetType['type'],
    symbol: '',
    value: '',
    purchase_price: '',
    quantity: '',
    description: '',
    target_amount: '',
    target_date: '',
    autoSaveAmount: '',
    autoSaveFrequency: 'monthly' as 'daily' | 'weekly' | 'monthly',
    autoSaveDay: '1',
  });

  const [editAsset, setEditAsset] = useState<AssetType | null>(null);
  const [isEditing, setIsEditing] = useState(false);

  useEffect(() => {
    if (showAddModal || editAsset) {
      document.body.style.overflow = 'hidden';
      return () => {
        document.body.style.overflow = '';
      };
    }
  }, [showAddModal, editAsset]);
  const [editForm, setEditForm] = useState({
    name: '',
    symbol: '',
    quantity: '',
    purchase_price: '',
    value: ''
  });

  const openEditModal = (asset: AssetType) => {
    setEditAsset(asset);
    setEditForm({
      name: asset.name,
      symbol: asset.symbol || '',
      quantity: asset.quantity ? asset.quantity.toString() : '',
      purchase_price: asset.purchase_price ? asset.purchase_price.toString() : '',
      value: asset.value ? asset.value.toString() : ''
    });
  };

  const handleEditSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editAsset) return;
    setIsEditing(true);
    try {
      const { updateAsset } = await import('./actions');
      const updateData: any = {
        name: editForm.name,
        symbol: editForm.symbol,
        purchase_price: editForm.purchase_price ? Number(parseMoneyInput(editForm.purchase_price)) : 0,
      };
      if (editAsset.type === 'crypto' || editAsset.type === 'stock' || editAsset.type === 'gold') {
        updateData.quantity = editForm.quantity ? Number(parseMoneyInput(editForm.quantity)) : 0;
      } else {
        updateData.value = editForm.value ? Number(parseMoneyInput(editForm.value)) : 0;
      }

      const res = await updateAsset(editAsset.id, updateData);
      if (res.success) {
        setAssets(prev => prev.map(a => a.id === editAsset.id ? { ...a, ...updateData } : a));
        setEditAsset(null);
      } else {
        showAlert('Có lỗi xảy ra: ' + res.error);
      }
    } catch (err: any) {
      showAlert('Có lỗi xảy ra: ' + err.message);
    } finally {
      setIsEditing(false);
    }
  };

  const isSaving = addForm.type === 'saving';

  const isDynamicAsset = addForm.type === 'stock' || addForm.type === 'crypto' || addForm.type === 'gold';
  const isCash = addForm.type === 'cash';

  // Calculate totals
  const totalValue = useMemo(() => assets.reduce((sum, asset) => sum + Number(asset.value), 0), [assets]);
  const totalPurchasePrice = useMemo(() => assets.reduce((sum, asset) => sum + Number(asset.purchase_price), 0), [assets]);
  const totalProfit = totalValue - totalPurchasePrice;
  const totalProfitPercent = totalPurchasePrice > 0 ? (totalProfit / totalPurchasePrice) * 100 : 0;

  // Pie chart data
  const pieData = useMemo(() => {
    const grouped = assets.reduce((acc, asset) => {
      acc[asset.type] = (acc[asset.type] || 0) + Number(asset.value);
      return acc;
    }, {} as Record<string, number>);

    return Object.entries(grouped)
      .map(([type, value]) => ({
        name: ASSET_TYPES[type as AssetType['type']].label,
        value,
        color: ASSET_TYPES[type as AssetType['type']].color,
      }))
      .filter(item => item.value > 0)
      .sort((a, b) => b.value - a.value);
  }, [assets]);

  const displayedAssets = useMemo(() => {
    if (filterType === 'all') return assets;
    return assets.filter(a => a.type === filterType);
  }, [assets, filterType]);

  const handleAddSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!addForm.name) return;

    setIsSubmitting(true);
    try {
      let finalValue = Number(parseMoneyInput(addForm.value) || 0);

      // Cash: auto-use balance from Dòng tiền (if synced)
      if (isCash && syncCashFlow) {
        finalValue = cashBalance;
      }
      let finalQuantity = isCash ? undefined : (addForm.quantity ? Number(addForm.quantity) : undefined);
      
      // Fetch live price if it's dynamic (stock, crypto, gold)
      if (isDynamicAsset) {
        const sym = addForm.type === 'gold' ? 'SJC' : addForm.symbol;
        if (!sym && addForm.type !== 'gold') {
          await showAlert('Vui lòng nhập mã tài sản (Symbol).');
          setIsSubmitting(false);
          return;
        }

        // Convert gold unit to Lượng before saving
        if (addForm.type === 'gold' && finalQuantity) {
          if (goldUnit === 'chỉ') finalQuantity = finalQuantity / 10;
          if (goldUnit === 'phân') finalQuantity = finalQuantity / 100;
        }

        const res = await fetch(`/api/assets/live-price?type=${addForm.type}&symbol=${sym || 'SJC'}`);
        const data = await res.json();
        if (data.price) {
          finalValue = data.price * (finalQuantity || 1);
        } else {
          await showAlert('Không thể lấy giá trị từ API, vui lòng thử lại.');
          setIsSubmitting(false);
          return;
        }
      }

      const res = await addAsset({
        name: addForm.name,
        type: addForm.type,
        symbol: addForm.type === 'gold' ? 'SJC' : (addForm.symbol || undefined),
        value: finalValue,
        purchase_price: isCash ? 0 : Number(parseMoneyInput(addForm.purchase_price) || '0'),
        quantity: finalQuantity,
        description: isCash ? (syncCashFlow ? 'sync:cashflow' : 'manual') : addForm.description,
        target_amount: addForm.target_amount ? Number(parseMoneyInput(addForm.target_amount)) : undefined,
        target_date: addForm.target_date || undefined,
      });

      if (res.success && res.asset) {
        // Handle Auto-Save for Saving type
        if (isSaving && autoSave && addForm.autoSaveAmount) {
          try {
            await createRecurringTransaction({
              title: `Gửi tự động: ${addForm.name}`,
              amount: Number(parseMoneyInput(addForm.autoSaveAmount)),
              category: 'Tiết kiệm / Bỏ heo',
              type: 'saving',
              frequency: addForm.autoSaveFrequency,
              day_of_month: addForm.autoSaveFrequency === 'monthly' ? Number(addForm.autoSaveDay) : undefined,
              day_of_week: addForm.autoSaveFrequency === 'weekly' ? Number(addForm.autoSaveDay) : undefined,
              asset_id: res.asset.id,
            });
          } catch (e) {
            console.error('Failed to create recurring transaction', e);
          }
        }

        setAssets(prev => [res.asset!, ...prev]);
        setShowAddModal(false);
        setStep(1);
        setAutoSave(false);
        setAddForm({
          name: '',
          type: 'cash',
          symbol: '',
          value: '',
          purchase_price: '',
          quantity: '',
          description: '',
          target_amount: '',
          target_date: '',
          autoSaveAmount: '',
          autoSaveFrequency: 'monthly',
          autoSaveDay: '1',
        });
      } else {
        await showAlert('Lỗi khi thêm tài sản: ' + (res.error || 'Unknown error'));
      }
    } catch (error) {
      console.error(error);
      await showAlert('Đã xảy ra lỗi hệ thống.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const refreshPrices = async () => {
    setIsRefreshing(true);
    try {
      const updatedAssets = await Promise.all(assets.map(async (asset) => {
        // Auto-update synced cash assets with latest balance
        if (asset.type === 'cash' && asset.description === 'sync:cashflow') {
          return { ...asset, value: cashBalance };
        }
        if ((asset.type === 'stock' || asset.type === 'crypto' || asset.type === 'gold') && asset.symbol) {
          try {
            const res = await fetch(`/api/assets/live-price?type=${asset.type}&symbol=${asset.symbol}`);
            const data = await res.json();
            if (data.price) {
              return { ...asset, value: data.price * (asset.quantity || 1) };
            }
          } catch (e) {
            console.error('Failed to fetch price for', asset.symbol);
          }
        }
        return asset;
      }));
      setAssets(updatedAssets);
    } finally {
      setIsRefreshing(false);
    }
  };

  const handleDelete = async (id: string) => {
    const isConfirmed = await showConfirm('Bạn có chắc chắn muốn xóa tài sản này? Dữ liệu không thể khôi phục.', { destructive: true });
    if (!isConfirmed) return;
    try {
      const res = await deleteAsset(id);
      if (res.success) {
        setAssets(prev => prev.filter(a => a.id !== id));
      }
    } catch (error) {
      console.error(error);
    }
  };

  // Logic for asset allocation suggestion
  const getSuggestion = () => {
    if (assets.length === 0) return null;
    const sorted = [...pieData].sort((a, b) => b.value - a.value);
    const topAsset = sorted[0];
    const topPercentage = (topAsset.value / totalValue) * 100;
    
    if (topPercentage > 50) {
      return `Bạn đang tập trung quá nhiều vào ${topAsset.name} (${topPercentage.toFixed(0)}%). Cân nhắc đa dạng hóa sang các loại hình khác để giảm thiểu rủi ro.`;
    }
    return `Danh mục tài sản của bạn đang được phân bổ khá tốt. Tiếp tục duy trì kỷ luật tích lũy nhé.`;
  };

  return (
    <div className="w-full pb-20 lg:pb-10 animate-fade-in max-w-7xl mx-auto space-y-6">
      {/* Header Info */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-end gap-4">
        <div>
          <h1 className="text-2xl lg:text-3xl font-heading font-bold text-foreground">Tài sản</h1>
          <p className="text-sm text-foreground/60 mt-1">Quản lý và theo dõi các tài sản bạn đang sở hữu.</p>
        </div>
        <div className="flex gap-2">
          <button 
            onClick={refreshPrices}
            disabled={isRefreshing}
            className="flex items-center justify-center p-2.5 rounded-xl border border-[var(--border)] bg-card text-foreground/60 hover:text-foreground hover:bg-slate-50 transition-colors disabled:opacity-50"
            title="Làm mới giá trị"
          >
            <RefreshCcw className={cn("w-4 h-4", isRefreshing && "animate-spin text-indigo-600")} />
          </button>
          <button className="flex items-center justify-center p-2.5 rounded-xl border border-[var(--border)] bg-card text-foreground/60 hover:text-foreground hover:bg-slate-50 transition-colors">
            <MoreHorizontal className="w-4 h-4" />
          </button>
          <button 
            onClick={() => setShowAddModal(true)}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-600 text-white text-sm font-medium hover:bg-indigo-700 shadow-sm transition-colors"
          >
            <Plus className="w-4 h-4" />
            Thêm tài sản
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Total Assets Overview Card */}
        <div className="lg:col-span-1 bg-card border border-[var(--border)] rounded-2xl p-6 shadow-sm relative overflow-hidden flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-2">
              <p className="text-foreground/60 text-sm font-medium flex items-center gap-2">
                Tổng giá trị tài sản
              </p>
            </div>
            <h3 className={cn("text-3xl lg:text-4xl font-bold font-heading", totalValue === 0 && "text-foreground/30")}>
              {formatCurrency(totalValue)}
            </h3>
            {totalPurchasePrice > 0 && (
              <div className="flex items-center gap-2 mt-3">
                <div className={cn("flex items-center gap-1 text-xs font-medium px-2 py-1 rounded-full", totalProfit >= 0 ? "bg-emerald-500/10 text-emerald-600" : "bg-rose-500/10 text-rose-600")}>
                  {totalProfit >= 0 ? <TrendingUp className="w-3 h-3" /> : <TrendingDown className="w-3 h-3" />}
                  {totalProfit >= 0 ? '+' : ''}{totalProfitPercent.toFixed(2)}%
                </div>
                <span className="text-xs text-foreground/50">so với giá gốc ({formatCurrency(totalPurchasePrice)})</span>
              </div>
            )}
          </div>
          
          <div className="mt-8 flex items-center gap-6">
            <div className="w-28 h-28 shrink-0 relative">
              <AssetPieChart pieData={pieData} formatCurrency={formatCurrency} />
            </div>
            <div className="flex-1 min-w-0 space-y-2">
              {pieData.map((item, index) => (
                <div key={index} className="flex items-center justify-between gap-2 text-xs min-w-0">
                  <div className="flex items-center gap-2 min-w-0">
                    <div className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: item.color }} />
                    <span className="text-foreground/70 truncate min-w-0">{item.name}</span>
                  </div>
                  <span className="font-semibold shrink-0">
                    {((item.value / totalValue) * 100) < 1 ? '<1%' : `${((item.value / totalValue) * 100).toFixed(0)}%`}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Suggestion Card */}
        {pieData.length > 0 && (
          <div className="bg-indigo-900/40 border border-indigo-500/20 rounded-2xl p-5 relative overflow-hidden text-indigo-50">
            <div className="absolute top-0 right-0 p-4 opacity-10">
              <Lightbulb className="w-24 h-24" />
            </div>
            <div className="flex items-center gap-2 text-indigo-200 mb-2">
              <Lightbulb className="w-4 h-4 text-amber-400" />
              <h4 className="text-sm font-semibold">Gợi ý phân bổ tài sản</h4>
            </div>
            <p className="text-xs text-indigo-100/80 leading-relaxed mb-4 relative z-10">
              {getSuggestion()}
            </p>
            <button className="text-xs font-medium text-indigo-300 hover:text-white transition-colors relative z-10">
              Xem chi tiết
            </button>
          </div>
        )}

      {/* Assets List */}
      <div className="lg:col-span-2 space-y-4">
          {/* Filters */}
          <div className="flex gap-2 overflow-x-auto pb-2 scrollbar-hide">
            <button
              onClick={() => setFilterType('all')}
              className={cn("px-4 py-1.5 rounded-full text-xs font-medium whitespace-nowrap transition-colors", filterType === 'all' ? "bg-indigo-600 text-white" : "bg-card border border-[var(--border)] text-foreground/70 hover:bg-slate-50")}
            >
              Tất cả
            </button>
            {Object.entries(ASSET_TYPES).map(([key, config]) => (
              <button
                key={key}
                onClick={() => setFilterType(key)}
                className={cn("px-4 py-1.5 rounded-full text-xs font-medium whitespace-nowrap transition-colors", filterType === key ? "bg-indigo-600 text-white" : "bg-card border border-[var(--border)] text-foreground/70 hover:bg-slate-50")}
              >
                {config.label}
              </button>
            ))}
          </div>

          {/* Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {displayedAssets.length === 0 ? (
              <div className="col-span-full py-16 px-4 text-center bg-gradient-to-b from-card to-slate-50/50 dark:to-slate-900/50 border border-[var(--border)] rounded-3xl border-dashed relative overflow-hidden">
                <div className="absolute top-0 left-1/2 -translate-x-1/2 w-3/4 h-32 bg-indigo-500/10 dark:bg-indigo-500/5 blur-[80px] rounded-full pointer-events-none" />
                <div className="w-20 h-20 bg-indigo-50 dark:bg-indigo-900/30 rounded-2xl flex items-center justify-center mx-auto mb-5 rotate-3 shadow-sm border border-indigo-100 dark:border-indigo-500/20">
                  <div className="w-10 h-10 bg-indigo-100 dark:bg-indigo-800/50 rounded-xl flex items-center justify-center -rotate-6">
                    <Briefcase className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
                  </div>
                </div>
                <h3 className="text-xl font-bold text-foreground mb-2">Chưa có tài sản nào</h3>
                <p className="text-sm text-foreground/50 max-w-sm mx-auto mb-6 leading-relaxed">
                  Bắt đầu hành trình xây dựng sự giàu có của bạn bằng cách thêm tài sản đầu tiên (Tiền mặt, Bất động sản, Vàng...).
                </p>
                <button 
                  onClick={() => setShowAddModal(true)}
                  className="group relative inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-indigo-600 text-white text-sm font-semibold hover:bg-indigo-700 shadow-lg shadow-indigo-600/20 transition-all hover:-translate-y-0.5 focus:outline-none focus:ring-2 focus:ring-indigo-500/50 focus:ring-offset-2 dark:focus:ring-offset-slate-900"
                >
                  <Plus className="w-4 h-4 transition-transform group-hover:rotate-90" />
                  Thêm tài sản ngay
                  <div className="absolute inset-0 rounded-xl bg-white/20 mix-blend-overlay opacity-0 group-hover:opacity-100 transition-opacity" />
                </button>
              </div>
            ) : (
              displayedAssets.map(asset => {
                const config = ASSET_TYPES[asset.type];
                const Icon = config.icon;
                const profit = asset.value - asset.purchase_price;
                const profitPercent = asset.purchase_price > 0 ? (profit / asset.purchase_price) * 100 : 0;
                const isProfitable = profit >= 0;
                
                const mData = marketData[`${asset.type}:${asset.symbol}`];
                const isMarketLoaded = !!mData;
                const chartData = mData?.sparkline7d?.length > 0 
                  ? mData.sparkline7d.map(val => ({ value: val }))
                  : null;
                const change24h = mData?.change24h || 0;

                let displayQty = asset.quantity || 0;
                let unitLabel = asset.type === 'gold' ? 'lượng' : asset.type === 'stock' ? 'CP' : asset.type === 'crypto' ? asset.symbol || 'coin' : '';
                
                if (asset.type === 'gold' && displayQty > 0) {
                  // Round to avoid floating point precision issues like 0.09999999999999999
                  const displayQtyRound = Math.round(displayQty * 10000) / 10000;
                  if (displayQtyRound < 0.1) {
                    displayQty = displayQtyRound * 100;
                    unitLabel = 'phân';
                  } else if (displayQtyRound < 1 && (displayQtyRound * 10) % 1 === 0) {
                    displayQty = displayQtyRound * 10;
                    unitLabel = 'chỉ';
                  }
                }

                // Compute unit price for display
                const unitPrice = displayQty > 0 ? asset.value / displayQty : asset.value;
                const isDynamic = (asset.type === 'stock' || asset.type === 'crypto' || asset.type === 'gold') && asset.symbol;

                return (
                  <div key={asset.id} className="bg-card border border-[var(--border)] rounded-2xl p-5 hover:border-indigo-200 transition-all group flex flex-col">
                    {/* Header: Icon + Name + Symbol + Delete */}
                    <div className="flex justify-between items-start mb-3">
                      <div className="flex items-center gap-3">
                        <div className={cn("w-10 h-10 rounded-xl flex items-center justify-center", config.bg)}>
                          <Icon className="w-5 h-5" />
                        </div>
                        <div>
                          <div className="flex items-center gap-2">
                            <h4 className="font-semibold text-foreground truncate max-w-[130px]">{asset.name}</h4>
                            {asset.symbol && (
                              <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-md bg-indigo-50 text-indigo-600 dark:bg-indigo-900/30 dark:text-indigo-400">
                                {asset.symbol}
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-foreground/50">{config.label}</p>
                        </div>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button 
                          onClick={() => openEditModal(asset)}
                          className="p-1.5 hover:bg-slate-100 text-foreground/40 hover:text-foreground dark:hover:bg-slate-800 rounded-lg transition-colors opacity-100 lg:opacity-0 lg:group-hover:opacity-100"
                          title="Chỉnh sửa tài sản"
                        >
                          <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M17 3a2.828 2.828 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5L17 3z"></path></svg>
                        </button>
                        <button 
                          onClick={() => handleDelete(asset.id)}
                          className="p-1.5 hover:bg-rose-100 text-foreground/40 hover:text-rose-600 dark:hover:bg-rose-900/30 rounded-lg transition-colors opacity-100 lg:opacity-0 lg:group-hover:opacity-100"
                          title="Xóa tài sản"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    {/* Total Value */}
                    <div className="mb-3">
                      <h3 className="text-xl font-bold font-heading mb-1">{formatCurrency(asset.value)}</h3>
                      {asset.purchase_price > 0 && isDynamic && (
                        <div className="flex items-center gap-1.5 text-[11px] text-foreground/50">
                          <span>Tổng vốn: {formatCurrency(asset.purchase_price)}</span>
                        </div>
                      )}
                    </div>

                    {/* Purchase Price & Profit — only meaningful for investment types */}
                    {isDynamic && (
                      asset.purchase_price > 0 ? (
                        <div className="flex flex-wrap items-center gap-2 text-xs font-medium mb-3">
                          <div className={cn("flex items-center gap-1 px-1.5 py-0.5 rounded", isProfitable ? "bg-emerald-500/10 text-emerald-600" : "bg-rose-500/10 text-rose-600")}>
                            {isProfitable ? <TrendingUp className="w-3 h-3" /> : <TrendingDown className="w-3 h-3" />}
                            <span>{isProfitable ? '+' : ''}{profitPercent.toFixed(2)}%</span>
                          </div>
                          <span className={cn("text-xs", isProfitable ? "text-emerald-600" : "text-rose-600")}>
                            {isProfitable ? '+' : ''}{formatCurrency(profit)}
                          </span>
                        </div>
                      ) : (
                        <div className="flex items-center justify-between gap-2 text-[11px] mb-3 py-1.5 px-2 bg-amber-500/10 text-amber-600 rounded-lg border border-amber-500/20">
                          <span>Giá vốn: Chưa cập nhật</span>
                          <button onClick={() => openEditModal(asset)} className="font-semibold underline hover:text-amber-700">Thêm</button>
                        </div>
                      )
                    )}

                    {/* Detail Stats Grid */}
                    <div className="grid grid-cols-2 gap-x-4 gap-y-1.5 mb-3 py-2.5 px-3 bg-slate-50 dark:bg-slate-800/30 rounded-xl text-[11px]">
                      {isDynamic && (
                        <>
                          <div className="flex justify-between col-span-2">
                            <span className="text-foreground/50">Giá thị trường</span>
                            <span className="font-semibold text-foreground">{formatCurrency(unitPrice)}/{unitLabel}</span>
                          </div>
                        </>
                      )}

                      {asset.quantity && asset.quantity > 0 && (
                        <div className="flex justify-between col-span-2">
                          <span className="text-foreground/50">Số lượng</span>
                          <span className="font-medium text-foreground/80">{displayQty} {unitLabel}</span>
                        </div>
                      )}
                    </div>

                    {/* Mini Line Chart or Saving History */}
                    {asset.type === 'saving' ? (() => {
                      const sData = savingHistory[asset.id];
                      if (!sData) {
                        return <div className="mt-auto h-16 w-full bg-slate-100 dark:bg-slate-800 animate-pulse rounded-xl opacity-60" />;
                      }
                      return (
                        <div className="mt-auto bg-slate-50 dark:bg-slate-800/30 rounded-xl p-3">
                          {asset.target_amount ? (
                            <div className="space-y-2">
                              <div className="flex justify-between text-[11px] font-medium">
                                <span>{formatCurrency(asset.value)} / {formatCurrency(asset.target_amount)}</span>
                                <span className="text-emerald-600">{Math.min(100, Math.round((asset.value / asset.target_amount) * 100))}%</span>
                              </div>
                              <div className="h-2 w-full bg-slate-200 dark:bg-slate-700 rounded-full overflow-hidden">
                                <div className="h-full bg-emerald-500 rounded-full" style={{ width: `${Math.min(100, (asset.value / asset.target_amount) * 100)}%` }} />
                              </div>
                            </div>
                          ) : (
                            <div>
                              <div className="flex justify-between text-xs font-semibold mb-2 text-slate-700 dark:text-slate-300">
                                <span>🔥 Đã bỏ {sData.totalCount} lần</span>
                                <span>Tổng: {formatCurrency(asset.value)}</span>
                              </div>
                              <div className="space-y-1.5 border-t border-slate-200 dark:border-slate-700 pt-2">
                                {sData.history.length === 0 ? (
                                  <p className="text-[10px] text-center text-slate-400 py-1">Chưa có giao dịch nạp thêm</p>
                                ) : sData.history.map((tx: any, idx: number) => (
                                  <div key={idx} className="flex justify-between text-[10px]">
                                    <span className="text-emerald-600 font-medium">+{formatCurrency(tx.amount)}</span>
                                    <span className="text-slate-500">{formatDate(tx.date)}</span>
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })() : (
                      <div className="mt-auto h-12 w-full">
                        {isDynamic && !isMarketLoaded ? (
                          <div className="w-full h-full bg-gradient-to-r from-slate-100 to-slate-200 dark:from-slate-800 dark:to-slate-700 animate-pulse rounded opacity-60" />
                        ) : chartData ? (
                          <div className="opacity-60 group-hover:opacity-100 transition-opacity h-full">
                            <AssetLineChart chartData={chartData} isProfitable={chartData.length > 1 ? chartData[chartData.length - 1].value >= chartData[0].value : isProfitable} />
                          </div>
                        ) : null}
                      </div>
                    )}

                    <div className="mt-2 pt-2 border-t border-[var(--border)] flex justify-between items-center text-[10px] text-foreground/40">
                      <span>Cập nhật: {formatDate(asset.updated_at)}</span>
                      {isDynamic && (
                        <div className="flex items-center gap-2">
                          {change24h !== 0 && (
                            <span className={cn("font-medium", change24h > 0 ? "text-emerald-500" : "text-rose-500")}>
                              {change24h > 0 ? '+' : ''}{change24h.toFixed(2)}%
                            </span>
                          )}
                          <span className="flex items-center gap-1">
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" /> Live
                          </span>
                        </div>
                      )}
                      {asset.type === 'cash' && asset.description === 'sync:cashflow' && (
                        <span className="flex items-center gap-1 text-blue-500"><span className="w-1.5 h-1.5 rounded-full bg-blue-500 animate-pulse" /> Đồng bộ Dòng tiền</span>
                      )}
                      {asset.type === 'cash' && asset.description === 'manual' && (
                        <span className="flex items-center gap-1 text-amber-500">Thủ công</span>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>

      {/* Add Asset Modal */}
      <AnimatePresence>
        {showAddModal && (
          <div className="fixed inset-0 z-[90] flex items-center justify-center p-3 sm:p-4">
            <motion.div 
              initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
              onClick={() => setShowAddModal(false)}
              className="absolute inset-0 bg-black/40 backdrop-blur-sm"
            />
            <motion.div 
              initial={{ opacity: 0, scale: 0.95, y: 10 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.95, y: 10 }}
              className="relative bg-card w-full max-w-md max-h-[88dvh] flex flex-col rounded-2xl shadow-xl overflow-hidden"
            >
              <div className="flex justify-between items-center p-4 border-b border-[var(--border)] shrink-0">
                <h3 className="font-semibold">Thêm tài sản mới</h3>
                <button onClick={() => setShowAddModal(false)} className="p-1 text-foreground/50 hover:text-foreground bg-slate-100 dark:bg-slate-800 rounded-full transition-colors">
                  <X className="w-4 h-4" />
                </button>
              </div>
              <form onSubmit={handleAddSubmit} className="p-4 sm:p-5 space-y-4 overflow-y-auto flex-1">
                
                {step === 1 && (
                  <div className="space-y-4 animate-fade-in">
                    <div>
                      <label className="block text-xs font-medium text-foreground/70 mb-1">Loại tài sản <span className="text-red-500">*</span></label>
                      <div className="grid grid-cols-3 gap-2">
                        {Object.entries(ASSET_TYPES).map(([key, config]) => {
                          const Icon = config.icon;
                          return (
                            <button
                              key={key}
                              type="button"
                              onClick={() => setAddForm({...addForm, type: key as AssetType['type']})}
                              className={cn(
                                "flex flex-col items-center justify-center p-2 rounded-xl border text-[10px] transition-all",
                                addForm.type === key ? "bg-indigo-50 border-indigo-200 text-indigo-700 dark:bg-indigo-900/30 dark:border-indigo-800 dark:text-indigo-300" : "bg-transparent border-[var(--border)] text-foreground/60 hover:bg-slate-50"
                              )}
                            >
                              <Icon className="w-4 h-4 mb-1" />
                              {config.label}
                            </button>
                          )
                        })}
                      </div>
                    </div>

                    {!isSaving && (
                      <div className="space-y-4">
                        {/* === CASH MODE: Simplified form with sync toggle === */}
                        {isCash ? (
                          <>
                            <div>
                              <label className="block text-xs font-medium text-foreground/70 mb-1">Tên tài sản <span className="text-red-500">*</span></label>
                              <input required value={addForm.name} onChange={e => setAddForm({...addForm, name: e.target.value})} className="w-full px-3 py-2.5 bg-background border border-[var(--border)] rounded-lg text-base sm:text-sm outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500" placeholder={syncCashFlow ? 'VD: Tiền mặt trong ví, Số dư chính...' : 'VD: Quỹ dự phòng, Tiết kiệm riêng...'} />
                            </div>

                            {/* Sync Toggle */}
                            <div className="flex items-center justify-between p-3 bg-slate-50 dark:bg-slate-800/30 rounded-xl">
                              <div className="flex items-center gap-2.5">
                                <div className={cn("w-8 h-8 rounded-lg flex items-center justify-center", syncCashFlow ? "bg-blue-100 dark:bg-blue-900/40" : "bg-slate-200 dark:bg-slate-700")}>
                                  <RefreshCcw className={cn("w-4 h-4", syncCashFlow ? "text-blue-600 dark:text-blue-400" : "text-slate-500")} />
                                </div>
                                <div>
                                  <p className="text-xs font-medium text-foreground">Đồng bộ với Dòng tiền</p>
                                  <p className="text-[10px] text-foreground/50">{syncCashFlow ? 'Tự động cập nhật từ thu/chi' : 'Nhập giá trị thủ công'}</p>
                                </div>
                              </div>
                              <button
                                type="button"
                                onClick={() => setSyncCashFlow(!syncCashFlow)}
                                className={cn(
                                  "relative w-10 h-[22px] shrink-0 rounded-full transition-colors duration-200",
                                  syncCashFlow ? "bg-blue-600" : "bg-slate-300 dark:bg-slate-600"
                                )}
                              >
                                <span className={cn(
                                  "absolute top-0.5 left-0 w-[18px] h-[18px] rounded-full bg-white shadow-sm transition-transform duration-200",
                                  syncCashFlow ? "translate-x-[20px]" : "translate-x-[2px]"
                                )} />
                              </button>
                            </div>

                            {/* Value display: synced or manual */}
                            {syncCashFlow ? (
                              <>
                                <div>
                                  <label className="block text-xs font-medium text-foreground/70 mb-1">Giá trị hiện tại</label>
                                  <input disabled value={formatCurrency(cashBalance)} className="w-full px-3 py-2.5 bg-slate-50 dark:bg-slate-800/50 border border-[var(--border)] rounded-lg text-base sm:text-sm text-foreground/60 cursor-not-allowed" />
                                </div>
                                <div className="p-3 bg-blue-50 dark:bg-blue-900/20 rounded-xl border border-blue-100 dark:border-blue-500/20">
                                  <p className="text-xs text-blue-700 dark:text-blue-300">
                                    💡 Giá trị được <strong>tính tự động</strong> từ số dư Dòng tiền (Tổng Thu nhập − Tổng Chi tiêu). Số liệu luôn chính xác theo từng giao dịch.
                                  </p>
                                </div>
                              </>
                            ) : (
                              <>
                                <div>
                                  <label className="block text-xs font-medium text-foreground/70 mb-1">Giá trị <span className="text-red-500">*</span></label>
                                  <input type="text" inputMode="numeric" required value={addForm.value} onChange={e => setAddForm({...addForm, value: formatMoneyInput(e.target.value)})} className="w-full px-3 py-2.5 bg-background border border-[var(--border)] rounded-lg text-base sm:text-sm outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500" placeholder="0 đ" />
                                </div>
                                <div className="p-3 bg-amber-50 dark:bg-amber-900/20 rounded-xl border border-amber-100 dark:border-amber-500/20">
                                  <p className="text-xs text-amber-700 dark:text-amber-300">
                                    ⚠️ Giá trị này <strong>không đồng bộ</strong> với Dòng tiền. Bạn cần cập nhật thủ công khi có thay đổi.
                                  </p>
                                </div>
                              </>
                            )}
                          </>
                        ) : (
                          <>
                            {/* === DYNAMIC ASSETS (Stock, Crypto, Gold, Other) === */}
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                              <div>
                                <label className="block text-xs font-medium text-foreground/70 mb-1">Tên tài sản <span className="text-red-500">*</span></label>
                                <input required value={addForm.name} onChange={e => setAddForm({...addForm, name: e.target.value})} className="w-full px-3 py-2.5 bg-background border border-[var(--border)] rounded-lg text-base sm:text-sm outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500" placeholder="VD: Căn hộ Vinhomes, Vàng SJC..." />
                              </div>
                              {isDynamicAsset ? (
                                <div>
                                  <label className="block text-xs font-medium text-foreground/70 mb-1">Mã (Symbol) {addForm.type !== 'gold' && <span className="text-red-500">*</span>}</label>
                                  <input 
                                    value={addForm.type === 'gold' ? 'SJC' : addForm.symbol} 
                                    readOnly={addForm.type === 'gold'} 
                                    required={addForm.type !== 'gold'} 
                                    onChange={e => setAddForm({...addForm, symbol: e.target.value.toUpperCase()})} 
                                    className="w-full px-3 py-2.5 bg-background border border-[var(--border)] rounded-lg text-base sm:text-sm outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500" 
                                    placeholder={addForm.type === 'gold' ? 'SJC (tự động)' : 'VD: HPG, BTC...'} 
                                    list={addForm.type === 'stock' ? 'stock-symbols' : addForm.type === 'crypto' ? 'crypto-symbols' : undefined}
                                  />
                                  {addForm.type === 'stock' && (
                                    <datalist id="stock-symbols">
                                      <option value="VCB">Vietcombank</option>
                                      <option value="FPT">FPT</option>
                                      <option value="HPG">Hòa Phát</option>
                                      <option value="VHM">Vinhomes</option>
                                      <option value="VIC">Vingroup</option>
                                      <option value="TCB">Techcombank</option>
                                      <option value="MBB">MBBank</option>
                                      <option value="VPB">VPBank</option>
                                      <option value="MWG">Thế giới di động</option>
                                      <option value="PNJ">PNJ</option>
                                    </datalist>
                                  )}
                                  {addForm.type === 'crypto' && (
                                    <datalist id="crypto-symbols">
                                      <option value="BTC">Bitcoin</option>
                                      <option value="ETH">Ethereum</option>
                                      <option value="BNB">Binance</option>
                                      <option value="SOL">Solana</option>
                                      <option value="USDT">Tether</option>
                                      <option value="XRP">XRP</option>
                                      <option value="ADA">Cardano</option>
                                      <option value="DOGE">Dogecoin</option>
                                    </datalist>
                                  )}
                                </div>
                              ) : (
                                <div>
                                  <label className="block text-xs font-medium text-foreground/70 mb-1">Giá trị hiện tại <span className="text-red-500">*</span></label>
                                  <input type="text" inputMode="numeric" required value={addForm.value} onChange={e => setAddForm({...addForm, value: formatMoneyInput(e.target.value)})} className="w-full px-3 py-2.5 bg-background border border-[var(--border)] rounded-lg text-base sm:text-sm outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500" placeholder="0 đ" />
                                </div>
                              )}
                            </div>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mt-4">
                              <div>
                                <label className="block text-xs font-medium text-foreground/70 mb-1">
                                  Số lượng {isDynamicAsset && <span className="text-red-500">*</span>}
                                </label>
                                <div className="flex gap-2">
                                  <input required={isDynamicAsset} value={addForm.quantity} onChange={e => setAddForm({...addForm, quantity: e.target.value})} type="number" step="0.0001" className="w-full px-3 py-2.5 bg-background border border-[var(--border)] rounded-lg text-base sm:text-sm outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500" placeholder={isDynamicAsset ? 'Nhập số lượng' : 'Tùy chọn'} />
                                  {addForm.type === 'gold' && (
                                    <select 
                                      value={goldUnit} 
                                      onChange={(e) => setGoldUnit(e.target.value as any)}
                                      className="px-3 py-2.5 bg-slate-50 dark:bg-slate-800 border border-[var(--border)] rounded-lg text-base sm:text-sm font-medium outline-none"
                                    >
                                      <option value="lượng">Lượng</option>
                                      <option value="chỉ">Chỉ</option>
                                      <option value="phân">Phân</option>
                                    </select>
                                  )}
                                </div>
                              </div>
                              <div>
                                <label className="block text-xs font-medium text-foreground/70 mb-1">Giá mua (Vốn / Giá gốc)</label>
                                <input type="text" inputMode="numeric" value={addForm.purchase_price} onChange={e => setAddForm({...addForm, purchase_price: formatMoneyInput(e.target.value)})} className="w-full px-3 py-2.5 bg-background border border-[var(--border)] rounded-lg text-base sm:text-sm outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500" placeholder="0 đ" />
                              </div>
                            </div>

                            {isDynamicAsset && (
                              <div className="p-3 bg-indigo-50 dark:bg-indigo-900/20 rounded-xl border border-indigo-100 dark:border-indigo-500/20">
                                <p className="text-xs text-indigo-700 dark:text-indigo-300">
                                  💡 Giá trị hiện tại sẽ được hệ thống tự động tải từ Internet (Dữ liệu Live) dựa trên Mã Symbol và Số lượng.
                                </p>
                              </div>
                            )}
                          </>
                        )}
                        
                        <div className="pt-2">
                          <button disabled={isSubmitting} type="submit" className="w-full py-2.5 bg-indigo-600 text-white rounded-xl text-sm font-semibold hover:bg-indigo-700 transition-colors disabled:opacity-50">
                            {isSubmitting ? 'Đang lưu...' : 'Lưu tài sản'}
                          </button>
                        </div>
                      </div>
                    )}

                    {isSaving && (
                      <div className="pt-2">
                        <button type="button" onClick={() => setStep(2)} className="w-full py-2.5 bg-indigo-600 text-white rounded-xl text-sm font-semibold hover:bg-indigo-700 transition-colors flex justify-center items-center gap-2">
                          Tiếp tục thiết lập Hũ
                          <ChevronRight className="w-4 h-4" />
                        </button>
                      </div>
                    )}
                  </div>
                )}

                {step === 2 && isSaving && (
                  <div className="space-y-4 animate-fade-in">
                    <div className="flex items-center gap-3 mb-4">
                      <button type="button" onClick={() => setStep(1)} className="p-1 text-foreground/50 hover:text-foreground bg-slate-100 dark:bg-slate-800 rounded-full transition-colors">
                        <ArrowLeft className="w-4 h-4" />
                      </button>
                      <h4 className="font-semibold text-sm">Bước 2: Thiết lập thông tin</h4>
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-foreground/70 mb-1.5">Hình thức tiết kiệm</label>
                      <div className="flex gap-2 mb-4">
                        <button 
                          type="button" 
                          onClick={() => setAddForm({...addForm, symbol: 'FLEX'})} 
                          className={cn(
                            "flex-1 py-2.5 rounded-xl text-xs font-bold transition-all flex flex-col items-center gap-1 border", 
                            (!addForm.symbol || addForm.symbol === 'FLEX') 
                              ? "bg-indigo-50 border-indigo-200 text-indigo-700 dark:bg-indigo-900/30 dark:border-indigo-800 dark:text-indigo-300" 
                              : "bg-transparent border-[var(--border)] text-foreground/60 hover:bg-slate-50 dark:hover:bg-slate-800"
                          )}
                        >
                          <PiggyBank className="w-4 h-4" />
                          <span>Linh hoạt (Bỏ heo)</span>
                        </button>
                        <button 
                          type="button" 
                          onClick={() => setAddForm({...addForm, symbol: 'TERM'})} 
                          className={cn(
                            "flex-1 py-2.5 rounded-xl text-xs font-bold transition-all flex flex-col items-center gap-1 border", 
                            addForm.symbol === 'TERM' 
                              ? "bg-indigo-50 border-indigo-200 text-indigo-700 dark:bg-indigo-900/30 dark:border-indigo-800 dark:text-indigo-300" 
                              : "bg-transparent border-[var(--border)] text-foreground/60 hover:bg-slate-50 dark:hover:bg-slate-800"
                          )}
                        >
                          <Landmark className="w-4 h-4" />
                          <span>Có kỳ hạn (Gửi NH)</span>
                        </button>
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-foreground/70 mb-1">Tên mục tiêu / hũ <span className="text-red-500">*</span></label>
                      <input required value={addForm.name} onChange={e => setAddForm({...addForm, name: e.target.value})} className="w-full px-3 py-2.5 bg-background border border-[var(--border)] rounded-lg text-base sm:text-sm outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500" placeholder={addForm.symbol === 'TERM' ? "VD: Sổ tiết kiệm Techcombank..." : "VD: Quỹ du lịch Phú Quốc..."} />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-medium text-foreground/70 mb-1">
                          {addForm.symbol === 'TERM' ? 'Số tiền gửi (Gốc)' : 'Số dư ban đầu'}
                        </label>
                        <input type="text" inputMode="numeric" value={addForm.value} onChange={e => setAddForm({...addForm, value: formatMoneyInput(e.target.value)})} className="w-full px-3 py-2.5 bg-background border border-[var(--border)] rounded-lg text-base sm:text-sm outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500" placeholder="0 đ" />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-foreground/70 mb-1">
                          {addForm.symbol === 'TERM' ? 'Lãi suất (%/năm) ' : 'Số tiền mục tiêu '}
                          <span className="text-foreground/40 font-normal">(Tuỳ chọn)</span>
                        </label>
                        {addForm.symbol === 'TERM' ? (
                          <input value={addForm.quantity} onChange={e => setAddForm({...addForm, quantity: e.target.value})} type="number" step="0.1" className="w-full px-3 py-2.5 bg-background border border-[var(--border)] rounded-lg text-base sm:text-sm outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500" placeholder="VD: 6.5" />
                        ) : (
                          <input type="text" inputMode="numeric" value={addForm.target_amount} onChange={e => setAddForm({...addForm, target_amount: formatMoneyInput(e.target.value)})} className="w-full px-3 py-2.5 bg-background border border-[var(--border)] rounded-lg text-base sm:text-sm outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500" placeholder="0 đ" />
                        )}
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-foreground/70 mb-1">
                        {addForm.symbol === 'TERM' ? 'Ngày đáo hạn ' : 'Ngày dự kiến hoàn thành '}
                        <span className="text-foreground/40 font-normal">(Tuỳ chọn)</span>
                      </label>
                      <input type="date" value={addForm.target_date} onChange={e => setAddForm({...addForm, target_date: e.target.value})} className="w-full px-3 py-2.5 bg-background border border-[var(--border)] rounded-lg text-base sm:text-sm outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 text-foreground/80" />
                    </div>

                    <div className="pt-2">
                      <button type="button" onClick={() => setStep(3)} disabled={!addForm.name} className="w-full py-2.5 bg-indigo-600 text-white rounded-xl text-sm font-semibold hover:bg-indigo-700 transition-colors disabled:opacity-50 flex justify-center items-center gap-2">
                        Tiếp tục cấu hình tự động
                        <ChevronRight className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                )}

                {step === 3 && isSaving && (
                  <div className="space-y-4 animate-fade-in">
                    <div className="flex items-center gap-3 mb-4">
                      <button type="button" onClick={() => setStep(2)} className="p-1 text-foreground/50 hover:text-foreground bg-slate-100 dark:bg-slate-800 rounded-full transition-colors">
                        <ArrowLeft className="w-4 h-4" />
                      </button>
                      <h4 className="font-semibold text-sm">Bước 3: Cấu hình tự động</h4>
                    </div>

                    <div className="flex items-center justify-between p-4 bg-indigo-50 dark:bg-indigo-900/20 rounded-xl border border-indigo-100 dark:border-indigo-500/20">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-xl bg-indigo-100 dark:bg-indigo-800/50 flex items-center justify-center shrink-0">
                          <PiggyBank className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
                        </div>
                        <div>
                          <p className="text-sm font-semibold text-indigo-900 dark:text-indigo-100">Tự động trích tiền vào hũ</p>
                          <p className="text-[11px] text-indigo-700/70 dark:text-indigo-300/70">Hệ thống sẽ tự động trừ vào Dòng tiền</p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setAutoSave(!autoSave)}
                        className={cn(
                          "relative w-10 h-[22px] shrink-0 rounded-full transition-colors duration-200",
                          autoSave ? "bg-indigo-600" : "bg-slate-300 dark:bg-slate-600"
                        )}
                      >
                        <span className={cn(
                          "absolute top-0.5 left-0 w-[18px] h-[18px] rounded-full bg-white shadow-sm transition-transform duration-200",
                          autoSave ? "translate-x-[20px]" : "translate-x-[2px]"
                        )} />
                      </button>
                    </div>

                    {autoSave && (
                      <div className="space-y-4 p-4 border border-[var(--border)] rounded-xl bg-slate-50 dark:bg-slate-800/30">
                        <div>
                          <label className="block text-xs font-medium text-foreground/70 mb-1">Số tiền mỗi kỳ <span className="text-red-500">*</span></label>
                          <input type="text" inputMode="numeric" required value={addForm.autoSaveAmount} onChange={e => setAddForm({...addForm, autoSaveAmount: formatMoneyInput(e.target.value)})} className="w-full px-3 py-2.5 bg-background border border-[var(--border)] rounded-lg text-base sm:text-sm outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500" placeholder="0 đ" />
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                          <div>
                            <label className="block text-xs font-medium text-foreground/70 mb-1">Chu kỳ</label>
                            <select value={addForm.autoSaveFrequency} onChange={e => setAddForm({...addForm, autoSaveFrequency: e.target.value as 'daily'|'weekly'|'monthly'})} className="w-full px-3 py-2.5 bg-background border border-[var(--border)] rounded-lg text-base sm:text-sm outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500">
                              <option value="daily">Hàng ngày</option>
                              <option value="weekly">Hàng tuần</option>
                              <option value="monthly">Hàng tháng</option>
                            </select>
                          </div>
                          {addForm.autoSaveFrequency !== 'daily' && (
                            <div>
                              <label className="block text-xs font-medium text-foreground/70 mb-1">
                                {addForm.autoSaveFrequency === 'weekly' ? 'Vào thứ' : 'Vào ngày'}
                              </label>
                              <select value={addForm.autoSaveDay} onChange={e => setAddForm({...addForm, autoSaveDay: e.target.value})} className="w-full px-3 py-2.5 bg-background border border-[var(--border)] rounded-lg text-base sm:text-sm outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500">
                                {addForm.autoSaveFrequency === 'weekly' ? (
                                  <>
                                    <option value="1">Thứ 2</option>
                                    <option value="2">Thứ 3</option>
                                    <option value="3">Thứ 4</option>
                                    <option value="4">Thứ 5</option>
                                    <option value="5">Thứ 6</option>
                                    <option value="6">Thứ 7</option>
                                    <option value="0">Chủ nhật</option>
                                  </>
                                ) : (
                                  Array.from({ length: 31 }, (_, i) => i + 1).map(d => (
                                    <option key={d} value={d}>Ngày {d}</option>
                                  ))
                                )}
                              </select>
                            </div>
                          )}
                        </div>
                      </div>
                    )}

                    <div className="pt-2">
                      <button disabled={isSubmitting || (autoSave && !addForm.autoSaveAmount)} type="submit" className="w-full py-2.5 bg-indigo-600 text-white rounded-xl text-sm font-semibold hover:bg-indigo-700 transition-colors disabled:opacity-50 flex justify-center items-center gap-2">
                        {isSubmitting ? 'Đang xử lý...' : 'Hoàn tất & Lưu'}
                      </button>
                    </div>
                  </div>
                )}
              </form>
            </motion.div>
          </div>
        )}
        {editAsset && (
          <div className="fixed inset-0 z-[90] flex items-center justify-center p-3 sm:p-4">
            <motion.div 
              initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
              onClick={() => setEditAsset(null)}
              className="absolute inset-0 bg-black/40 backdrop-blur-sm"
            />
            <motion.div 
              initial={{ opacity: 0, scale: 0.95, y: 10 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.95, y: 10 }}
              className="relative bg-card w-full max-w-md max-h-[88dvh] flex flex-col rounded-2xl shadow-xl overflow-hidden"
            >
              <div className="flex justify-between items-center p-4 border-b border-[var(--border)] shrink-0">
                <h3 className="font-semibold">Chỉnh sửa tài sản</h3>
                <button onClick={() => setEditAsset(null)} className="p-1 text-foreground/50 hover:text-foreground bg-slate-100 dark:bg-slate-800 rounded-full transition-colors">
                  <X className="w-4 h-4" />
                </button>
              </div>
              <form onSubmit={handleEditSubmit} className="p-4 sm:p-5 space-y-4 overflow-y-auto flex-1">
                <div>
                  <label className="block text-xs font-medium text-foreground/70 mb-1">Tên tài sản</label>
                  <input
                    type="text"
                    required
                    value={editForm.name}
                    onChange={(e) => setEditForm(prev => ({ ...prev, name: e.target.value }))}
                    className="w-full bg-slate-50 dark:bg-slate-900 border border-[var(--border)] rounded-xl px-4 py-2.5 text-base sm:text-sm outline-none focus:ring-2 focus:ring-indigo-500/50"
                  />
                </div>
                {(editAsset.type === 'crypto' || editAsset.type === 'stock') && (
                  <div>
                    <label className="block text-xs font-medium text-foreground/70 mb-1">Mã (Symbol)</label>
                    <input
                      type="text"
                      required
                      value={editForm.symbol}
                      onChange={(e) => setEditForm(prev => ({ ...prev, symbol: e.target.value.toUpperCase() }))}
                      className="w-full bg-slate-50 dark:bg-slate-900 border border-[var(--border)] rounded-xl px-4 py-2.5 text-base sm:text-sm outline-none focus:ring-2 focus:ring-indigo-500/50 uppercase"
                    />
                  </div>
                )}
                {editAsset.type !== 'crypto' && editAsset.type !== 'stock' && editAsset.type !== 'gold' ? (
                  <div>
                    <label className="block text-xs font-medium text-foreground/70 mb-1">Giá trị hiện tại</label>
                    <input
                      type="text"
                      inputMode="numeric"
                      required
                      value={editForm.value ? Number(editForm.value).toLocaleString('vi-VN') : ''}
                      onChange={(e) => setEditForm(prev => ({ ...prev, value: parseMoneyInput(e.target.value) }))}
                      className="w-full bg-slate-50 dark:bg-slate-900 border border-[var(--border)] rounded-xl px-4 py-2.5 text-base sm:text-sm outline-none focus:ring-2 focus:ring-indigo-500/50 font-heading"
                    />
                  </div>
                ) : (
                  <div>
                    <label className="block text-xs font-medium text-foreground/70 mb-1">Số lượng</label>
                    <input
                      type="text"
                      inputMode="numeric"
                      required
                      value={editForm.quantity}
                      onChange={(e) => setEditForm(prev => ({ ...prev, quantity: e.target.value.replace(/[^0-9.]/g, '') }))}
                      className="w-full bg-slate-50 dark:bg-slate-900 border border-[var(--border)] rounded-xl px-4 py-2.5 text-base sm:text-sm outline-none focus:ring-2 focus:ring-indigo-500/50 font-heading"
                    />
                  </div>
                )}
                <div>
                  <label className="block text-xs font-medium text-foreground/70 mb-1">Giá vốn (Purchase Price)</label>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={editForm.purchase_price ? Number(editForm.purchase_price).toLocaleString('vi-VN') : ''}
                    onChange={(e) => setEditForm(prev => ({ ...prev, purchase_price: parseMoneyInput(e.target.value) }))}
                    placeholder="Không bắt buộc"
                    className="w-full bg-slate-50 dark:bg-slate-900 border border-[var(--border)] rounded-xl px-4 py-2.5 text-base sm:text-sm outline-none focus:ring-2 focus:ring-indigo-500/50 font-heading"
                  />
                </div>
                <div className="pt-2">
                  <button
                    type="submit"
                    disabled={isEditing}
                    className="w-full py-3 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-medium transition-colors disabled:opacity-50"
                  >
                    {isEditing ? 'Đang lưu...' : 'Lưu thay đổi'}
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}

