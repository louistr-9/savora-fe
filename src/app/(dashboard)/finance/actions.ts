'use server';

import { revalidatePath } from 'next/cache';
import { fetchAPI } from '@/lib/api';
import { getCachedUser, getCachedProfile } from '@/lib/auth';

function getVNTime(date: Date = new Date()) {
  return new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Ho_Chi_Minh' }).format(date);
}

const EMPTY_BALANCE_HUB = {
  balance: 0,
  monthlyIncome: 0,
  monthlySpent: 0,
  totalSavings: 0,
  initialBalance: 0,
  monthlyBudget: 0,
  thisMonthSaving: 0,
  lastMonthSaving: 0,
};

// ==========================================
// QUẢN LÝ GIAO DỊCH (THÔNG QUA BACKEND API)
// ==========================================

export async function getMonthlyTransactions(year: number, month: number) {
  const user = await getCachedUser();
  if (!user) return [];

  try {
    const res = await fetchAPI(`/transactions?year=${year}&month=${month}&limit=1000`);
    const transactions = res.data || [];

    // Lọc bằng múi giờ VN để tránh lệch múi giờ trên server Vercel (UTC) và tương thích ngược
    return transactions.filter((t: any) => {
      const vnDateStr = getVNTime(new Date(t.date));
      const [y, m] = vnDateStr.split('-').map(Number);
      return y === year && m === month;
    }).map((t: any) => ({
      id: t.id,
      title: t.description || t.title,
      amount: t.amount,
      category: t.category,
      type: t.type,
      date: getVNTime(new Date(t.date)),
      asset_id: t.assetId || null,
      created_at: t.created_at,
      entered_by: t.entered_by
    }));
  } catch (error) {
    console.error(error);
    return [];
  }
}

export async function addTransaction(formData: FormData) {
  const titleInput = formData.get('title') as string;
  const amountStr = formData.get('amount') as string;
  const amount = Number(amountStr.replace(/\D/g, ''));
  const categoryInput = formData.get('category') as string;
  const type = formData.get('type') as 'income' | 'expense' | 'saving';
  const dateStr = formData.get('date') as string;
  const date = new Date(dateStr);

  let category = categoryInput;
  let title = titleInput?.trim();
  const assetId = formData.get('asset_id') as string | null;

  if (!title) {
    if (type === 'income') category = 'Quà tặng & Thu nhập khác';
    else if (type === 'saving') category = 'Gửi vào mục tiêu';
    else category = 'Chi tiêu khác';
    title = category;
  }

  const user = await getCachedUser();
  if (!user) {
    return { error: 'Bạn cần đăng nhập để thực hiện giao dịch' };
  }

  if (!amount || !category || !type || !date) {
    return { error: 'Thiếu thông tin giao dịch quan trọng (Số tiền/Danh mục)' };
  }

  if (type === 'saving' && !assetId) {
    return { error: 'Vui lòng chọn mục tiêu tiết kiệm (Heo đất / Sổ tiết kiệm).' };
  }

  try {
    await fetchAPI('/transactions', {
      method: 'POST',
      body: JSON.stringify({ user_id: user.id, description: title, amount, category, type, date: date.toISOString() }),
    });

    revalidatePath('/finance');
    if (type === 'saving') {
      revalidatePath('/finance/assets');
    }
    return { success: true };
  } catch (e: any) {
    return { error: e.message || 'Lỗi hệ thống' };
  }
}

export async function addTransactionsBatch(transactions: Array<{ title: string, amount: number, category: string, type: 'income' | 'expense' | 'saving', date: string }>) {
  const user = await getCachedUser();
  if (!user) return { error: 'Bạn cần đăng nhập để thực hiện giao dịch' };

  const normalized = transactions.map((t) => {
    let category = t.category;
    let title = t.title?.trim();

    if (!title) {
      if (t.type === 'income') category = 'Quà tặng & Thu nhập khác';
      else if (t.type === 'saving') category = 'Bỏ heo/Tiết kiệm tự do';
      else category = 'Chi tiêu khác';
      title = category;
    }

    const safeIso = /^\d{4}-\d{2}-\d{2}$/.test(t.date)
      ? new Date(`${t.date}T12:00:00+07:00`).toISOString()
      : new Date(t.date).toISOString();

    return {
      description: title,
      amount: t.amount,
      category,
      type: t.type,
      date: safeIso,
    };
  });

  try {
    await fetchAPI('/transactions/batch', {
      method: 'POST',
      body: JSON.stringify({ transactions: normalized }),
    });
  } catch {
    for (const item of normalized) {
      try {
        await fetchAPI('/transactions', {
          method: 'POST',
          body: JSON.stringify({ user_id: user.id, ...item }),
        });
      } catch {}
    }
  }

  revalidatePath('/finance');
  return { success: true };
}

export async function deleteTransaction(id: string) {
  const user = await getCachedUser();
  if (!user) return { error: 'Bạn cần đăng nhập để thực hiện giao dịch' };

  await fetchAPI(`/transactions/${id}`, { method: 'DELETE' });
  revalidatePath('/finance');
  return { success: true };
}

export async function deleteAllTransactions() {
  const user = await getCachedUser();
  if (!user) return { error: 'Bạn cần đăng nhập' };

  await fetchAPI('/transactions/all', { method: 'DELETE' });
  revalidatePath('/finance');
  return { success: true };
}

export async function updateTransaction(id: string, formData: FormData) {
  const user = await getCachedUser();
  if (!user) return { error: 'Bạn cần đăng nhập để thực hiện giao dịch' };

  const titleInput = formData.get('title') as string;
  const amountStr = formData.get('amount') as string;
  const amount = Number(amountStr.replace(/\D/g, ''));
  const categoryInput = formData.get('category') as string;
  const type = formData.get('type') as 'income' | 'expense' | 'saving';
  const date = new Date(formData.get('date') as string);

  let category = categoryInput;
  let title = titleInput?.trim();

  if (!title) {
    if (type === 'income') category = 'Quà tặng & Thu nhập khác';
    else if (type === 'saving') category = 'Bỏ heo/Tiết kiệm tự do';
    else category = 'Chi tiêu khác';
    title = category;
  }

  await fetchAPI(`/transactions/${id}`, {
    method: 'PUT',
    body: JSON.stringify({ title, amount, category, type, date: date.toISOString() }),
  });

  revalidatePath('/finance');
  return { success: true };
}

export async function getBalanceHubData() {
  const authUser = await getCachedUser();
  if (!authUser) return EMPTY_BALANCE_HUB;

  try {
    const fetchSummaryWithFallback = async () => {
      try {
        const summaryRes = await fetchAPI('/transactions/summary');
        if (summaryRes && typeof summaryRes.totalIncome === 'number') {
          return summaryRes;
        }
      } catch {
        // Fallback tương thích ngược nếu Backend chưa cập nhật endpoint /transactions/summary
      }

      const res = await fetchAPI('/transactions?limit=10000');
      const transactions = res.data || [];

      let totalIncome = 0;
      let totalExpense = 0;
      let totalSavings = 0;
      let monthlyIncome = 0;
      let monthlySpent = 0;
      let thisMonthSaving = 0;
      let lastMonthSaving = 0;

      const [currentYear, currentMonth] = getVNTime(new Date()).split('-').map(Number);
      const lastMonth = currentMonth === 1 ? 12 : currentMonth - 1;
      const lastMonthYear = currentMonth === 1 ? currentYear - 1 : currentYear;

      transactions.forEach((t: any) => {
        const [y, m] = getVNTime(new Date(t.date)).split('-').map(Number);
        const isThisMonth = m === currentMonth && y === currentYear;
        const isLastMonth = m === lastMonth && y === lastMonthYear;
        const amount = Number(t.amount) || 0;

        if (t.type === 'income') totalIncome += amount;
        if (t.type === 'expense') totalExpense += amount;
        if (t.type === 'saving') totalSavings += amount;

        if (isThisMonth) {
          if (t.type === 'income') monthlyIncome += amount;
          if (t.type === 'expense') monthlySpent += amount;
          if (t.type === 'saving') thisMonthSaving += amount;
        }

        if (isLastMonth && t.type === 'saving') {
          lastMonthSaving += amount;
        }
      });

      return {
        totalIncome,
        totalExpense,
        totalSavings,
        monthlyIncome,
        monthlySpent,
        thisMonthSaving,
        lastMonthSaving,
      };
    };

    const [stats, dbUser] = await Promise.all([
      fetchSummaryWithFallback(),
      getCachedProfile(),
    ]);

    const user = dbUser || {};
    const initialBalance = Number(user.initial_balance) || 0;
    const monthlyBudget = Number(user.monthly_budget) || 5000000;
    const balance = initialBalance + stats.totalIncome - stats.totalExpense - stats.totalSavings;

    return {
      balance,
      monthlyIncome: stats.monthlyIncome,
      monthlySpent: stats.monthlySpent,
      totalSavings: stats.totalSavings,
      thisMonthSaving: stats.thisMonthSaving,
      lastMonthSaving: stats.lastMonthSaving,
      initialBalance,
      monthlyBudget,
    };
  } catch (e) {
    return EMPTY_BALANCE_HUB;
  }
}

export async function getDashboardRecentTransactions(limit = 5) {
  try {
    const res = await fetchAPI(`/transactions?limit=${limit}`);
    return (res.data || []).map((t: any) => ({
      id: t.id,
      title: t.title,
      amount: t.amount,
      category: t.category,
      type: t.type,
      date: getVNTime(new Date(t.date)),
      entered_by: t.entered_by
    }));
  } catch (e) { return []; }
}

export async function getDashboardCategorySplit() {
  try {
    const res = await fetchAPI('/transactions?limit=1000');
    const transactions = res.data || [];

    const today = new Date();
    const currentMonth = today.getMonth();
    const currentYear = today.getFullYear();

    const categoryMap: Record<string, number> = {};

    transactions.forEach((t: any) => {
      const d = new Date(t.date);
      if (t.type === 'expense' && d.getMonth() === currentMonth && d.getFullYear() === currentYear) {
        categoryMap[t.category] = (categoryMap[t.category] || 0) + t.amount;
      }
    });

    return Object.keys(categoryMap).map(k => ({
      category: k,
      amount: categoryMap[k]
    })).sort((a, b) => b.amount - a.amount);
  } catch (e) { return []; }
}

export async function getWeeklyOverview() {
  try {
    const res = await fetchAPI('/transactions?limit=1000');
    const transactions = res.data || [];

    const today = new Date();
    today.setHours(23, 59, 59, 999);
    const sevenDaysAgo = new Date();
    sevenDaysAgo.setDate(today.getDate() - 6);
    sevenDaysAgo.setHours(0, 0, 0, 0);

    const txMap = new Map<string, { spend: number, income: number, saving: number }>();

    transactions.forEach((t: any) => {
      const d = new Date(t.date);
      if (d >= sevenDaysAgo && d <= today) {
        const dStr = getVNTime(d).substring(0, 10);
        const stats = txMap.get(dStr) || { spend: 0, income: 0, saving: 0 };
        if (t.type === 'income') stats.income += t.amount;
        if (t.type === 'expense') stats.spend += t.amount;
        if (t.type === 'saving') stats.saving += t.amount;
        txMap.set(dStr, stats);
      }
    });

    const dayNames = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
    const chartData = [];

    for (let i = 0; i < 7; i++) {
      const d = new Date();
      d.setDate(d.getDate() - (6 - i));
      const dStr = getVNTime(d).substring(0, 10);
      const dayName = dayNames[d.getDay()];
      const stats = txMap.get(dStr) || { spend: 0, income: 0, saving: 0 };
      chartData.push({
        name: dayName,
        fullDate: dStr,
        spend: stats.spend,
        income: stats.income,
        saving: stats.saving
      });
    }

    return chartData;
  } catch (e) { return []; }
}

export async function aiCategorize(title: string) {
  return { title, amount: 0, type: 'expense', category: 'Chi tiêu khác' };
}

