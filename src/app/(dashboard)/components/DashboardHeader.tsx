import Link from 'next/link';

import LiveClock from './LiveClock';
import { NotificationBell } from '@/components/NotificationBell';

interface Props {
  displayName: string;
  avatarUrl: string | null;
  email: string;
}

export default function DashboardHeader({ displayName, avatarUrl, email }: Props) {
  const getGreeting = () => {
    const hour = (new Date().getUTCHours() + 7) % 24;
    if (hour < 12) return { text: 'Chào buổi sáng', emoji: '☀️' };
    if (hour < 18) return { text: 'Chào buổi chiều', emoji: '👋' };
    return { text: 'Chào buổi tối', emoji: '🌙' };
  };

  const greeting = getGreeting();
  const now = new Date();
  const monthYear = now.toLocaleDateString('vi-VN', { month: 'long', year: 'numeric' });
  const monthNum = now.getMonth() + 1;
  const year = now.getFullYear();

  return (
    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4">
      {/* Top row on mobile: greeting + avatar on left, NotificationBell anchored top-right */}
      <div className="flex items-center justify-between gap-3 min-w-0">
        <div className="flex items-center gap-3 sm:gap-4 min-w-0">
          {avatarUrl ? (
            <img src={avatarUrl} alt={displayName} className="w-12 h-12 sm:w-14 sm:h-14 rounded-2xl object-cover shadow-sm border border-slate-200 dark:border-white/10 shrink-0" />
          ) : (
            <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-2xl bg-indigo-500/10 text-indigo-500 flex items-center justify-center font-bold text-lg sm:text-xl shadow-sm border border-slate-200 dark:border-white/10 shrink-0">
              {displayName.charAt(0).toUpperCase()}
            </div>
          )}
          <div className="min-w-0">
            <p className="text-xs sm:text-sm text-slate-500 font-medium flex items-center gap-1.5 mb-0.5">
              {greeting.text} {greeting.emoji}
            </p>
            <h1 className="text-xl sm:text-3xl font-black text-slate-900 dark:text-white tracking-tight leading-tight truncate">
              {displayName}
            </h1>
            <p className="text-xs sm:text-sm text-slate-400 mt-0.5 truncate">Dòng tiền tháng {monthNum} đang ổn định</p>
          </div>
        </div>

        {/* Mobile Notification Bell anchored at far right so dropdown never clips left */}
        <div className="sm:hidden shrink-0">
          <NotificationBell />
        </div>
      </div>

      {/* Clock + Desktop Notification Bell */}
      <div className="flex items-center gap-3 min-w-0 sm:shrink-0">
        <LiveClock />
        <div className="hidden sm:block">
          <NotificationBell />
        </div>
      </div>
    </div>
  );
}

