import { FinanceClient } from './FinanceClient';
import { getBalanceHubData, getMonthlyTransactions } from './actions';
import { getRecurringTransactions } from './recurringActions';
import { getCachedUser } from '@/lib/auth';
import { fetchAPI } from '@/lib/api';

export const metadata = {
  title: 'Tài chính | Savora',
  description: 'Quản trị dòng tiền hiệu quả với góc nhìn tổng quan mới.',
};

export default async function FinancePage() {
  const vnToday = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date());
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

  const [balanceHubData, monthlyTxs, recurringList, assetsRes] = await Promise.all([
    getBalanceHubData(),
    getMonthlyTransactions(year, month),
    getRecurringTransactions(),
    fetchAPI('/assets').catch((e) => {
      console.error(e);
      return { data: [] };
    }),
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

