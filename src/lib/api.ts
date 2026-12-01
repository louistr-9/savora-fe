import { getCachedUser } from "./auth";
import { getSession } from "next-auth/react";

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:5005";
const DEFAULT_FETCH_TIMEOUT_MS = 10000;

export interface FetchAPIOptions extends RequestInit {
  timeoutMs?: number;
}

export async function fetchAPI(endpoint: string, options: FetchAPIOptions = {}) {
  const { timeoutMs = DEFAULT_FETCH_TIMEOUT_MS, ...fetchOptions } = options;

  // Các endpoint đã được làm thật ở Backend
  if (
    endpoint.includes("/transactions") || 
    endpoint.includes("/assets") || 
    endpoint.includes("/debts") ||
    endpoint.includes("/recurrings") ||
    endpoint.includes("/users") ||
    endpoint.includes("/auth") ||
    endpoint.includes("/reports") ||
    endpoint.includes("/plans") ||
    endpoint.includes("/admin") ||
    endpoint.includes("/notifications") ||
    endpoint.includes("/places") ||
    endpoint.includes("/dashboard")
  ) {
    // Gắn Token vào Request
    let user: any = null;
    if (typeof window === "undefined") {
      user = await getCachedUser();
    } else {
      const session = await getSession();
      user = session?.user;
    }
    
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
      ...(fetchOptions.headers as Record<string, string> || {}),
    };
    
    if (user && (user as any).accessToken) {
      headers["Authorization"] = `Bearer ${(user as any).accessToken}`;
    }

    const signal = fetchOptions.signal ?? AbortSignal.timeout(timeoutMs);

    let res: Response;
    try {
      res = await fetch(`${API_BASE_URL}${endpoint}`, {
        ...fetchOptions,
        headers,
        signal,
        cache: 'no-store'
      });
    } catch (error: any) {
      if (error?.name === 'TimeoutError' || error?.name === 'AbortError') {
        throw new Error(`Kết nối máy chủ quá thời gian chờ (${timeoutMs / 1000}s) tại ${endpoint}`);
      }
      throw error;
    }
    
    if (!res.ok) {
      if (res.status === 401 || res.status === 403) {
        if (!fetchOptions.method || fetchOptions.method === 'GET') {
          return { data: [], success: false, message: "Unauthorized" };
        } else {
          throw new Error('Bạn cần đăng nhập để thực hiện thao tác này');
        }
      }
      const err = await res.text();
      throw new Error(err || `HTTP ${res.status}`);
    }
    const text = await res.text();
    return text ? JSON.parse(text) : {};
  }

  // Mặc định trả về success cho các hàm POST/PUT/DELETE bị mock
  return { success: true, message: "Mocked action successful" };
}

export async function searchPlaces(query: string) {
  try {
    return await fetchAPI(`/places/search?q=${encodeURIComponent(query)}`);
  } catch (error) {
    console.error("Failed to search places:", error);
    return [];
  }
}

