'use client';

import { motion } from 'framer-motion';
import { Eye, ArrowUp, Wallet, CreditCard, ShieldCheck, ArrowRight } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';

interface NetWorthStatsProps {
  summary: {
    netWorth: number;
    netWorthChange: number;
    totalAssets: number;
    totalDebt: number;
    debtToAssetRatio: number;
  };
}

const formatMoney = (amount: number) => {
  return new Intl.NumberFormat('vi-VN').format(amount) + ' đ';
};

export default function NetWorthStats({ summary }: NetWorthStatsProps) {
  const [showValue, setShowValue] = useState(true);

  return (
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
      {/* Tài sản ròng */}
      <motion.div
        initial={{ opacity: 0, y: 15 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.1 }}
        className="bg-white dark:bg-slate-900 rounded-3xl p-4 sm:p-5 border border-slate-100 dark:border-white/5 shadow-sm col-span-2 lg:col-span-1"
      >
        <div className="flex items-center gap-2 mb-2">
          <p className="text-xs sm:text-sm font-bold text-slate-500 uppercase tracking-wider">TÀI SẢN RÒNG</p>
          <button
            type="button"
            onClick={() => setShowValue(!showValue)}
            className="p-1 text-slate-400 hover:text-slate-600"
          >
            <Eye className="w-4 h-4" />
          </button>
        </div>
        <p className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white mb-2 break-words">
          {showValue ? formatMoney(summary.netWorth) : '****** đ'}
        </p>
        <div className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-xs">
          <span className="flex items-center font-bold text-emerald-500">
            <ArrowUp className="w-3.5 h-3.5 mr-0.5" />
            {summary.netWorthChange}%
          </span>
          <span className="font-bold text-emerald-500">
            +{formatMoney(Math.round((summary.netWorth * summary.netWorthChange) / 100))}
          </span>
          <span className="text-slate-400">so với tháng trước</span>
        </div>
      </motion.div>

      {/* Tổng tài sản */}
      <motion.div
        initial={{ opacity: 0, y: 15 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.2 }}
        className="bg-white dark:bg-slate-900 rounded-3xl p-4 sm:p-5 border border-slate-100 dark:border-white/5 shadow-sm flex items-start sm:items-center justify-between gap-2"
      >
        <div className="min-w-0 flex-1">
          <p className="text-xs sm:text-sm font-bold text-slate-500 uppercase tracking-wider mb-1.5 sm:mb-2 truncate">
            TỔNG TÀI SẢN
          </p>
          <p className="text-base sm:text-xl font-bold text-slate-900 dark:text-white mb-1 break-words">
            {showValue ? formatMoney(summary.totalAssets) : '****** đ'}
          </p>
          <Link
            href="/finance/assets"
            className="text-xs font-semibold text-emerald-600 hover:text-emerald-700 inline-flex items-center gap-1"
          >
            Xem chi tiết <ArrowRight className="w-3 h-3 shrink-0" />
          </Link>
        </div>
        <div className="w-9 h-9 sm:w-12 sm:h-12 shrink-0 rounded-xl sm:rounded-2xl bg-emerald-50 dark:bg-emerald-500/10 text-emerald-500 flex items-center justify-center">
          <Wallet className="w-4 h-4 sm:w-6 sm:h-6" />
        </div>
      </motion.div>

      {/* Tổng nợ */}
      <motion.div
        initial={{ opacity: 0, y: 15 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.3 }}
        className="bg-white dark:bg-slate-900 rounded-3xl p-4 sm:p-5 border border-slate-100 dark:border-white/5 shadow-sm flex items-start sm:items-center justify-between gap-2"
      >
        <div className="min-w-0 flex-1">
          <p className="text-xs sm:text-sm font-bold text-slate-500 uppercase tracking-wider mb-1.5 sm:mb-2 truncate">
            TỔNG NỢ
          </p>
          <p className="text-base sm:text-xl font-bold text-slate-900 dark:text-white mb-1 break-words">
            {showValue ? formatMoney(summary.totalDebt) : '****** đ'}
          </p>
          <Link
            href="/finance/debts"
            className="text-xs font-semibold text-emerald-600 hover:text-emerald-700 inline-flex items-center gap-1"
          >
            Xem chi tiết <ArrowRight className="w-3 h-3 shrink-0" />
          </Link>
        </div>
        <div className="w-9 h-9 sm:w-12 sm:h-12 shrink-0 rounded-xl sm:rounded-2xl bg-rose-50 dark:bg-rose-500/10 text-rose-500 flex items-center justify-center">
          <CreditCard className="w-4 h-4 sm:w-6 sm:h-6" />
        </div>
      </motion.div>

      {/* Tỷ lệ nợ / tài sản */}
      <motion.div
        initial={{ opacity: 0, y: 15 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.4 }}
        className="bg-white dark:bg-slate-900 rounded-3xl p-4 sm:p-5 border border-slate-100 dark:border-white/5 shadow-sm flex items-start sm:items-center justify-between gap-2 col-span-2 sm:col-span-1"
      >
        <div className="min-w-0 flex-1">
          <p className="text-xs sm:text-sm font-bold text-slate-500 uppercase tracking-wider mb-1.5 sm:mb-2 truncate">
            TỶ LỆ NỢ / TÀI SẢN
          </p>
          <p className="text-lg sm:text-xl font-bold text-slate-900 dark:text-white mb-1">
            {summary.debtToAssetRatio}%
          </p>
          <span className="text-xs font-bold text-emerald-500">An toàn</span>
        </div>
        <div className="w-9 h-9 sm:w-12 sm:h-12 shrink-0 rounded-xl sm:rounded-2xl bg-teal-50 dark:bg-teal-500/10 text-teal-500 flex items-center justify-center">
          <ShieldCheck className="w-4 h-4 sm:w-6 sm:h-6" />
        </div>
      </motion.div>
    </div>
  );
}
