'use server';

import { GoogleGenAI, Type } from '@google/genai';
import { revalidatePath } from 'next/cache';
import { fetchAPI } from '@/lib/api';
import { getCachedProfile } from '@/lib/auth';

function getVNDate(date: Date = new Date()): string {
  return new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Ho_Chi_Minh' }).format(date);
}

function toSafeVNDateISO(dateStr?: string): string {
  const fallback = getVNDate();
  const clean = (dateStr || fallback).trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(clean)) {
    return new Date(`${clean}T12:00:00+07:00`).toISOString();
  }
  const parsed = new Date(clean);
  return Number.isNaN(parsed.getTime())
    ? new Date(`${fallback}T12:00:00+07:00`).toISOString()
    : parsed.toISOString();
}

function normalizeDateString(rawDate: string | undefined, todayVN: string): string {
  if (!rawDate) return todayVN;
  const trimmed = rawDate.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;

  const [currentYear, currentMonth] = todayVN.split('-').map(Number);

  // Hỗ trợ DD/MM/YYYY hoặc DD-MM-YYYY
  const dmyMatch = trimmed.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{2,4})$/);
  if (dmyMatch) {
    const day = String(Number(dmyMatch[1])).padStart(2, '0');
    const month = String(Number(dmyMatch[2])).padStart(2, '0');
    const yearRaw = Number(dmyMatch[3]);
    const year = yearRaw < 100 ? 2000 + yearRaw : yearRaw;
    return `${year}-${month}-${day}`;
  }

  // Hỗ trợ DD/MM hoặc DD-MM
  const dmMatch = trimmed.match(/^(\d{1,2})[\/\-](\d{1,2})$/);
  if (dmMatch) {
    const day = String(Number(dmMatch[1])).padStart(2, '0');
    const month = String(Number(dmMatch[2])).padStart(2, '0');
    return `${currentYear}-${month}-${day}`;
  }

  // Fallback
  const parsed = new Date(trimmed);
  if (!Number.isNaN(parsed.getTime())) {
    return getVNDate(parsed);
  }
  return `${currentYear}-${String(currentMonth).padStart(2, '0')}-${todayVN.split('-')[2]}`;
}

function buildVNCalendarReference(): { todayStr: string; calendarText: string } {
  const now = new Date();
  const todayStr = getVNDate(now);
  const [year, month, day] = todayStr.split('-').map(Number);
  const dayNames = ['Chủ Nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy'];

  const lines: string[] = [];
  for (let offset = 0; offset <= 7; offset++) {
    const d = new Date(Date.UTC(year, month - 1, day - offset, 5, 0, 0)); // 12:00 UTC+7
    const dStr = getVNDate(d);
    const weekday = dayNames[d.getUTCDay()];
    const label =
      offset === 0
        ? 'Hôm nay'
        : offset === 1
          ? 'Hôm qua'
          : offset === 2
            ? 'Hôm kia'
            : `${offset} ngày trước`;
    lines.push(`- ${label} (${weekday}): ${dStr}`);
  }

  return {
    todayStr,
    calendarText: `Năm hiện tại: ${year}, Tháng hiện tại: ${month}\n` + lines.join('\n'),
  };
}

export interface TransactionItem {
  title: string;
  amount: number;
  category: string;
  transactionType: 'expense' | 'income' | 'saving';
  date: string;
}

export type AIParseResult =
  | { type: 'transaction'; data: TransactionItem; message: string }
  | { type: 'batch_transaction'; data: TransactionItem[]; message: string }
  | {
    type: 'debt';
    data: {
      title: string;
      amount: number;
      debtType: 'lent' | 'borrowed';
      contact_name: string;
      date: string;
    };
    message: string;
  }
  | { type: 'chat'; message: string }
  | { type: 'unknown'; message: string };

export interface ChatTurn {
  role: 'user' | 'assistant';
  content: string;
}

const PARSE_RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    intent: {
      type: Type.STRING,
      enum: ['transaction', 'batch_transaction', 'debt', 'chat', 'unknown'],
      description: 'Phân loại ý định của tin nhắn',
    },
    message: {
      type: Type.STRING,
      description: 'Câu trả lời tiếng Việt tự nhiên, thân thiện cho người dùng',
    },
    transactions: {
      type: Type.ARRAY,
      description:
        'Danh sách các khoản thu/chi/tiết kiệm trích xuất được (1 phần tử nếu đơn lẻ, nhiều phần tử nếu nhập theo list)',
      items: {
        type: Type.OBJECT,
        properties: {
          title: {
            type: Type.STRING,
            description: 'Mô tả ngắn gọn nội dung khoản thu/chi (không kèm ngày tháng dư thừa)',
          },
          amount: {
            type: Type.NUMBER,
            description: 'Số tiền VNĐ dương (VD: 35k -> 35000, 1tr5 -> 1500000, 2 củ -> 2000000)',
          },
          category: {
            type: Type.STRING,
            description: 'Danh mục chuẩn trong hệ thống',
          },
          transactionType: {
            type: Type.STRING,
            enum: ['expense', 'income', 'saving'],
          },
          date: {
            type: Type.STRING,
            description: 'Ngày của khoản giao dịch theo định dạng YYYY-MM-DD',
          },
        },
        required: ['title', 'amount', 'category', 'transactionType', 'date'],
      },
    },
    debt: {
      type: Type.OBJECT,
      description: 'Thông tin vay/cho vay nếu intent là debt',
      properties: {
        title: { type: Type.STRING },
        amount: { type: Type.NUMBER },
        debtType: { type: Type.STRING, enum: ['lent', 'borrowed'] },
        contact_name: { type: Type.STRING },
        date: { type: Type.STRING, description: 'YYYY-MM-DD' },
      },
    },
  },
  required: ['intent', 'message'],
};

async function getUserFinancialContext(): Promise<string> {
  try {
    const today = getVNDate();
    const [year, month] = today.split('-').map(Number);

    const summary = await fetchAPI('/transactions/summary').catch(() => null);
    if (summary && typeof summary.monthlyIncome === 'number') {
      return `Tháng ${month}/${year} — Thu: ${(summary.monthlyIncome / 1_000_000).toFixed(2)}tr | Chi: ${(summary.monthlySpent / 1_000_000).toFixed(2)}tr | Tiết kiệm tháng này: ${(summary.thisMonthSaving / 1_000_000).toFixed(2)}tr.`;
    }

    return '(Chưa có dữ liệu tóm tắt tháng này)';
  } catch {
    return '(Không có dữ liệu tài chính)';
  }
}

export async function parseNaturalLanguage(
  input: string,
  chatHistory: ChatTurn[] = [],
): Promise<AIParseResult> {
  const [financialContext, profileRes] = await Promise.all([
    getUserFinancialContext(),
    getCachedProfile().catch(() => null),
  ]);

  const apiKey =
    profileRes?.gemini_api_key ||
    profileRes?.data?.gemini_api_key ||
    process.env.GEMINI_API_KEY ||
    '';

  if (!apiKey) {
    return {
      type: 'unknown',
      message:
        'Vui lòng cấu hình Gemini API Key trong phần Cài đặt trước khi sử dụng tính năng này nhé! 🔑',
    };
  }

  const ai = new GoogleGenAI({ apiKey });
  const { todayStr, calendarText } = buildVNCalendarReference();

  const recentHistory = chatHistory.slice(-6);
  const historyStr =
    recentHistory.length > 0
      ? '\n\nLỊCH SỬ HỘI THOẠI GẦN ĐÂY:\n' +
      recentHistory.map((t) => `[${t.role === 'user' ? 'User' : 'Bot'}]: ${t.content}`).join('\n')
      : '';

  const prompt = `Bạn là "Robot Savora" – trợ lý AI quản lý tài chính thông minh, thân thiện trong ứng dụng Savora.

BẢNG THAM CHIẾU LỊCH VIỆT NAM HIỆN TẠI:
${calendarText}

DỮ LIỆU TÀI CHÍNH THỰC CỦA NGƯỜI DÙNG:
${financialContext}${historyStr}

NHIỆM VỤ CHÍNH:
Phân tích tin nhắn người dùng thành một trong các intent:
1. "batch_transaction": Khi người dùng nhập danh sách từ 2 khoản thu/chi/tiết kiệm trở lên (có thể viết trên nhiều dòng, gạch đầu dòng, phẩy, chấm phẩy, copy từ ghi chú/Excel, hoặc gom nhóm theo từng mốc ngày).
2. "transaction": Khi chỉ có đúng 1 khoản thu/chi/tiết kiệm đơn lẻ.
3. "debt": Khi là 1 khoản cho vay / cho mượn ("lent") hoặc đi vay / mượn nợ ("borrowed").
4. "chat": Khi người dùng hỏi thăm tình hình tài chính, xin lời khuyên, tâm sự hoặc trò chuyện.
5. "unknown": Khi nội dung vô nghĩa không thể hiểu.

QUY TẮC TÁCH DANH SÁCH & NGÀY THÁNG (CỰC KỲ QUAN TRỌNG):
- Luôn xuất trường "date" chuẩn định dạng "YYYY-MM-DD" cho TỪNG khoản giao dịch.
- Hỗ trợ mọi cách ghi ngày tiếng Việt:
  + Nhóm theo tiêu đề ngày (Date Header): Ví dụ:
    "01/12: sáng phở 40k, nhận lương 15tr
     02/12:
     - Đổ xăng 70k
     - Siêu thị 350k"
    → Mọi khoản nằm sau/dưới một mốc ngày sẽ kế thừa mốc ngày đó cho đến khi gặp mốc ngày mới!
  + Ngày gắn riêng trên từng khoản: "1/12 ăn sáng 35k, 3/12 tiền điện 450k, hôm qua mua áo 250k, ngày 28/11 thưởng 2tr".
  + Nếu chỉ ghi ngày "ngày 5", "mùng 5": dùng tháng & năm hiện tại.
  + Nếu chỉ ghi "DD/MM" hoặc "DD-MM" (VD: "25/11", "01/12"): dùng năm phù hợp nhất theo bảng lịch hiện tại (mặc định năm hiện tại).
  + Các từ tương đối ("hôm nay", "hôm qua", "hôm kia", "thứ 2", "chủ nhật"...): đối chiếu chính xác từ BẢNG THAM CHIẾU LỊCH ở trên.
  + Nếu một khoản KHÔNG có ngày riêng và cũng KHÔNG nằm dưới tiêu đề ngày nào → dùng ngày hôm nay (${todayStr}).
- Quy đổi đơn vị tiền tệ chuẩn xác sang số nguyên VNĐ dương:
  + k / nghìn / ngàn = x1.000 (VD: 35k = 35000, 120 ngàn = 120000)
  + tr / triệu / củ / chai / m = x1.000.000 (VD: 1.5tr = 1500000, 1tr5 = 1500000, 3tr250 = 3250000, 2 củ = 2000000)
  + cành / lít: 1 cành = 1000 (VD: 50 cành = 50000), 1 lít = 100000 (VD: 2 lít = 200000)
- Phân loại đúng "transactionType" ngay cả khi danh sách trộn lẫn cả Thu + Chi + Tiết kiệm:
  + "income": lương, thưởng, freelance, bán đồ, được cho/tặng, lãi, cổ tức, hoàn tiền, hoặc có dấu "+" đứng trước số tiền (VD: "+15tr lương").
  + "saving": gửi tiết kiệm, bỏ heo, tích lũy, nạp quỹ dự phòng, đầu tư.
  + "expense": ăn uống, mua sắm, hóa đơn, xăng xe, tiền nhà, giải trí... hoặc dấu "-" trước số tiền.
- "title": Viết gọn gàng, sạch đẹp, viết hoa chữ cái đầu (VD: "Ăn sáng phở", "Lương tháng 12", "Đổ xăng"), KHÔNG lặp lại chuỗi ngày tháng trong title. ĐẶC BIỆT: Nếu người dùng chỉ ghi ngày và số tiền mà không có nội dung (VD: "T6 (20/11): 32k", "CN (22/11): 80k"), tự động hiểu là khoản chi tiêu (transactionType = "expense"), category = "Chi tiêu khác", title = "Chi tiêu ngày DD/MM" (VD: "Chi tiêu ngày 20/11").

DANH MỤC HỆ THỐNG BẮT BUỘC CHỌN ĐÚNG:
- Nếu transactionType = "expense": 'Ăn uống' | 'Di chuyển' | 'Nhà cửa & Hóa đơn' | 'Mua sắm' | 'Sức khỏe' | 'Giải trí & Quan hệ' | 'Học tập & Phát triển' | 'Chi tiêu khác'
- Nếu transactionType = "income": 'Lương & Thưởng' | 'Làm thêm (Freelance)' | 'Quà tặng & Thu nhập khác' | 'Lãi & Cổ tức'
- Nếu transactionType = "saving": 'Quỹ dự phòng' | 'Tích lũy dài hạn' | 'Đầu tư' | 'Bỏ heo/Tiết kiệm tự do'

TIN NHẮN CỦA NGƯỜI DÙNG:
"""
${input}
"""`;

  try {
    const response = await ai.models.generateContent({
      model: 'gemini-3.5-flash-lite',
      contents: prompt,
      config: {
        responseMimeType: 'application/json',
        responseJsonSchema: PARSE_RESPONSE_SCHEMA,
      },
    });

    const text = (response.text || '').trim();
    if (!text) throw new Error('Empty AI response');

    const parsed = JSON.parse(text);
    const message: string = parsed.message || 'Mình đã phân tích xong cho bạn rồi đây! ✨';

    if (Array.isArray(parsed.transactions) && parsed.transactions.length > 0) {
      const cleanedItems: TransactionItem[] = parsed.transactions
        .filter((t: any) => Number(t.amount) > 0)
        .map((t: any) => ({
          title: (t.title || t.category || 'Giao dịch').trim(),
          amount: Math.round(Math.abs(Number(t.amount))),
          category: t.category || (t.transactionType === 'income' ? 'Quà tặng & Thu nhập khác' : 'Chi tiêu khác'),
          transactionType:
            t.transactionType === 'income' || t.transactionType === 'saving'
              ? t.transactionType
              : 'expense',
          date: normalizeDateString(t.date, todayStr),
        }));

      if (cleanedItems.length > 1) {
        return {
          type: 'batch_transaction',
          data: cleanedItems,
          message,
        };
      }
      if (cleanedItems.length === 1) {
        return {
          type: 'transaction',
          data: cleanedItems[0],
          message,
        };
      }
    }

    if (parsed.intent === 'debt' && parsed.debt && Number(parsed.debt.amount) > 0) {
      return {
        type: 'debt',
        data: {
          title: parsed.debt.title || (parsed.debt.debtType === 'lent' ? 'Cho vay' : 'Đi vay'),
          amount: Math.round(Math.abs(Number(parsed.debt.amount))),
          debtType: parsed.debt.debtType === 'lent' ? 'lent' : 'borrowed',
          contact_name: parsed.debt.contact_name || 'Người quen',
          date: normalizeDateString(parsed.debt.date, todayStr),
        },
        message,
      };
    }

    if (parsed.intent === 'unknown') {
      return {
        type: 'unknown',
        message: parsed.message || 'Xin lỗi, mình chưa hiểu rõ ý bạn lắm 😅',
      };
    }

    return {
      type: 'chat',
      message,
    };
  } catch (error) {
    console.error('AI Parse Error:', error);
    return {
      type: 'unknown',
      message: 'Xin lỗi, mình đang gặp trục trặc kỹ thuật khi phân tích. Bạn thử lại nhé! 🔧',
    };
  }
}

export async function executeAIAction(parseResult: AIParseResult) {
  try {
    if (parseResult.type === 'transaction') {
      const t = parseResult.data;
      await fetchAPI('/transactions', {
        method: 'POST',
        body: JSON.stringify({
          description: t.title,
          amount: t.amount,
          category: t.category,
          type: t.transactionType.toLowerCase(),
          date: toSafeVNDateISO(t.date),
        }),
      });
      revalidatePath('/finance');
    } else if (parseResult.type === 'batch_transaction') {
      const payload = parseResult.data.map((t) => ({
        description: t.title,
        amount: t.amount,
        category: t.category,
        type: t.transactionType.toLowerCase(),
        date: toSafeVNDateISO(t.date),
      }));

      try {
        await fetchAPI('/transactions/batch', {
          method: 'POST',
          body: JSON.stringify({ transactions: payload }),
        });
      } catch {
        // Fallback song song nếu Backend chưa cập nhật xong endpoint /transactions/batch
        await Promise.all(
          payload.map((item) =>
            fetchAPI('/transactions', {
              method: 'POST',
              body: JSON.stringify(item),
            }),
          ),
        );
      }
      revalidatePath('/finance');
    } else if (parseResult.type === 'debt') {
      const d = parseResult.data;
      const safeDate = toSafeVNDateISO(d.date);
      const res = await fetchAPI('/debts', {
        method: 'POST',
        body: JSON.stringify({
          type: d.debtType,
          contactName: d.contact_name || 'Người quen',
          amount: d.amount,
          date: safeDate,
        }),
      });

      const txType = d.debtType === 'lent' ? 'expense' : 'income';
      const txCategory = d.debtType === 'lent' ? 'Cho vay' : 'Đi vay';
      const txTitle = d.title || `${txCategory} - ${d.contact_name || 'Người quen'}`;

      await fetchAPI('/transactions', {
        method: 'POST',
        body: JSON.stringify({
          description: txTitle,
          amount: d.amount,
          category: txCategory,
          type: txType,
          date: safeDate,
          debtId: res?.data?.id,
        }),
      });

      revalidatePath('/finance/debts');
      revalidatePath('/finance');
    }

    revalidatePath('/dashboard');
    revalidatePath('/');
    return { success: true };
  } catch (e: any) {
    console.error('AI Execute error:', e);
    throw new Error(e.message || 'Lưu dữ liệu thất bại');
  }
}
