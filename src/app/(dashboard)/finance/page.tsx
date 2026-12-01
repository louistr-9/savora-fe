import { FinanceClient } from './FinanceClient';
import { getBalanceHubData, getMonthlyTransactions } from './actions';
import { getRecurringTransactions, type RecurringTransactionType } from './recurringActions';
import { getCachedUser } from '@/lib/auth';
import { fetchAPI } from '@/lib/api';

export const metadata = {
  title: 'Tài chính | Savora',
  description: 'Quản trị dòng tiền hiệu quả với góc nhìn tổng quan mới.',
};

function getVNTime(date: Date = new Date()) {
  return new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Ho_Chi_Minh' }).format(date);
}

export default async function FinancePage() {
  const vnToday = getVNTime(new Date());
  const [year, month] = vnToday.split('-').map(Number);

  const user = await getCachedUser();

  if (!user) {
    return (
      <FinanceClient
        initialBalanceInfo={{
          balance: 0,
          monthlyIncome: 0,
          monthlySpent: 0,
          totalSavings: 0,
          initialBalance: 0,
          monthlyBudget: 0,
        }}
        initialTransactions={[]}
        initialYear={year}
        initialMonth={month}
        initialRecurring={[]}
        savingAssets={[]}
      />
    );
  }

  // Ưu tiên gọi 1 API gộp duy nhất (/dashboard/finance-init) để giảm tối đa độ trễ mạng
  try {
    const initData = await fetchAPI(`/dashboard/finance-init?year=${year}&month=${month}`);
    if (initData && initData.balanceHub) {
      const monthlyTxs = (initData.transactions || []).map((t: any) => ({
        id: t.id,
        title: t.description || t.title,
        amount: Number(t.amount) || 0,
        category: t.category,
        type: t.type,
        date: getVNTime(new Date(t.date)),
        asset_id: t.assetId || null,
        created_at: t.created_at,
        entered_by: t.entered_by,
      }));

      const recurringList: RecurringTransactionType[] = (initData.recurrings || []).map((r: any) => ({
        ...r,
        id: r.id,
        user_id: r.user_id || r.userId,
        day_of_month: r.day_of_month || r.dayOfMonth || null,
        day_of_week: r.day_of_week ?? r.dayOfWeek ?? null,
        is_active: r.is_active !== undefined ? r.is_active : r.isActive,
        last_applied_date: r.last_processed || r.lastAppliedDate || null,
        asset_id: r.asset_id || r.assetId || null,
        created_at: r.created_at || r.createdAt,
      }));

      return (
        <FinanceClient
          initialBalanceInfo={initData.balanceHub}
          initialTransactions={monthlyTxs}
          initialYear={year}
          initialMonth={month}
          initialRecurring={recurringList}
          savingAssets={initData.savingAssets || []}
        />
      );
    }
  } catch {
    // Fallback nếu Backend đang trong quá trình deploy chưa có /dashboard/finance-init
  }

  const [balanceHubData, monthlyTxs, recurringList, assetsRes] = await Promise.all([
    getBalanceHubData(),
    getMonthlyTransactions(year, month),
    getRecurringTransactions(),
    fetchAPI('/assets').catch(() => ({ data: [] })),
  ]);

  const assets = assetsRes?.data || [];
  const savingAssets = assets
    .filter((a: any) => a.type === 'saving')
    .map((a: any) => ({
      id: a.id,
      name: a.name,
      value: a.value,
    }));

  return (
    <FinanceClient
      initialBalanceInfo={balanceHubData}
      initialTransactions={monthlyTxs}
      initialYear={year}
      initialMonth={month}
      initialRecurring={recurringList}
      savingAssets={savingAssets}
    />
  );
}

