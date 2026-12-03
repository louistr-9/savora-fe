'use client';

import { motion } from 'framer-motion';
import { ArrowRight } from 'lucide-react';
import Link from 'next/link';

interface PyramidLevel {
  level: string;
  description: string;
  value: number;
  percentage: number;
  color: string;
}

interface NetWorthPyramidProps {
  data: PyramidLevel[];
  total: number;
}

const formatMoney = (amount: number) => {
  if (amount === 0) return '0 đ';
  return new Intl.NumberFormat('vi-VN').format(amount) + ' đ';
};

const TIER_COLORS = ['#FDBA74', '#A78BFA', '#60A5FA', '#6EE7B7', '#FCD34D'];

export default function NetWorthPyramid({ data, total }: NetWorthPyramidProps) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 15 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: 0.4 }}
      className="bg-white dark:bg-slate-900 rounded-3xl p-5 sm:p-6 border border-slate-100 dark:border-white/5 shadow-sm h-full flex flex-col overflow-hidden"
    >
      <div className="mb-2">
        <h2 className="text-lg font-bold text-slate-900 dark:text-white mb-4">Tháp Net Worth</h2>
        <div className="hidden md:flex justify-between text-[11px] font-bold text-slate-500 uppercase tracking-wider pb-2 border-b border-slate-100 dark:border-white/5">
          <span className="w-[30%]">TÀI SẢN</span>
          <div className="flex justify-end gap-4 xl:gap-6 min-w-max">
            <span className="text-right whitespace-nowrap">GIÁ TRỊ</span>
            <span className="text-right whitespace-nowrap">TỶ TRỌNG</span>
          </div>
        </div>
      </div>

      {/* Giao diện Mobile (< md): Danh sách tầng trực quan không tràn ngang */}
      <div className="flex md:hidden flex-col gap-2.5 py-2 flex-1">
        {data.map((item, idx) => {
          const bgColor = TIER_COLORS[idx] || '#cbd5e1';
          const tierWidthPct = 44 + idx * 14; // Mở rộng dần từ đỉnh tháp xuống đáy
          return (
            <div
              key={`m-tier-${idx}`}
              className="rounded-2xl border border-slate-100 dark:border-white/5 bg-slate-50/60 dark:bg-slate-800/40 p-3 space-y-1.5"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: bgColor }}
                    />
                    <span className="font-bold text-slate-900 dark:text-white text-[13px] truncate">
                      {item.level}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500 truncate pl-4.5">{item.description}</p>
                </div>
                <div className="text-right shrink-0">
                  <p className="font-bold text-slate-900 dark:text-white text-[13px]">
                    {formatMoney(item.value).replace(' đ', '')}{' '}
                    <span className="text-[10px] text-slate-500">đ</span>
                  </p>
                  <p className="text-[11px] font-bold text-slate-500">{item.percentage}%</p>
                </div>
              </div>
              <div className="w-full flex justify-center pt-0.5">
                <div
                  className="h-2 rounded-full opacity-90 transition-all"
                  style={{ width: `${Math.min(100, tierWidthPct)}%`, backgroundColor: bgColor }}
                />
              </div>
            </div>
          );
        })}
      </div>

      {/* Giao diện Desktop (>= md): Tháp 3 cột */}
      <div className="hidden md:grid md:grid-cols-[minmax(0,1fr)_160px_minmax(0,1fr)] relative flex-1 min-h-[280px] gap-2 pt-4 pb-2">
        {/* Cột 1: Tên & Mô tả */}
        <div className="flex flex-col justify-between min-w-0">
          {data.map((item, idx) => (
            <div
              key={`left-${idx}`}
              className="flex-1 flex flex-col justify-center border-b border-slate-100 dark:border-white/5 border-dashed last:border-0 pr-2 min-w-0"
            >
              <span className="font-bold text-slate-900 dark:text-white truncate text-[13px]">
                {item.level}
              </span>
              <span className="text-[11px] text-slate-500 truncate">{item.description}</span>
            </div>
          ))}
        </div>

        {/* Cột 2: Hình Tháp */}
        <div
          className="w-full h-full flex flex-col bg-transparent"
          style={{
            clipPath: 'polygon(50% 0%, 100% 100%, 0% 100%)',
            WebkitClipPath: 'polygon(50% 0%, 100% 100%, 0% 100%)',
          }}
        >
          {data.map((_, idx) => {
            const bgColor = TIER_COLORS[idx] || '#cbd5e1';
            return (
              <div
                key={`pyramid-${idx}`}
                className="flex-1 border-b-2 border-white dark:border-slate-900 last:border-0 opacity-90"
                style={{ backgroundColor: bgColor }}
              />
            );
          })}
        </div>

        {/* Cột 3: Giá trị & Tỷ trọng */}
        <div className="flex flex-col justify-between min-w-0">
          {data.map((item, idx) => (
            <div
              key={`right-${idx}`}
              className="flex-1 flex items-center justify-end gap-2 border-b border-slate-100 dark:border-white/5 border-dashed last:border-0 pl-2 min-w-0"
            >
              <span className="font-semibold text-slate-900 dark:text-white text-[13px] text-right truncate">
                {formatMoney(item.value).replace(' đ', '')}{' '}
                <span className="text-[10px] text-slate-500">đ</span>
              </span>
              <span className="font-bold text-slate-600 dark:text-slate-400 text-xs text-right w-10 shrink-0 whitespace-nowrap">
                {item.percentage}%
              </span>
            </div>
          ))}
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 text-sm py-4 mt-2 border-t-2 border-slate-100 dark:border-white/10">
        <span className="font-bold text-slate-900 dark:text-white">Tổng tài sản</span>
        <div className="flex items-center justify-end gap-3 sm:gap-4 ml-auto">
          <span className="font-black text-slate-900 dark:text-white text-right text-sm sm:text-base">
            {formatMoney(total).replace(' đ', '')}{' '}
            <span className="text-xs text-slate-500">đ</span>
          </span>
          <span className="font-black text-slate-900 dark:text-white text-right w-10 whitespace-nowrap">
            100%
          </span>
        </div>
      </div>

      <div className="mt-1 pt-2 flex justify-center">
        <Link
          href="/finance/assets"
          className="text-sm font-semibold text-emerald-600 hover:text-emerald-700 flex items-center gap-1"
        >
          Tìm hiểu thêm về tháp tài sản <ArrowRight className="w-4 h-4" />
        </Link>
      </div>
    </motion.div>
  );
}
