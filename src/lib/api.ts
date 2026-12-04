// サーバー側(SSG/SSR): バックエンドURLを直接使用
// クライアント側(ブラウザ): 相対パス（Next.js rewritesで同一オリジン経由）
const API_BASE = typeof window === 'undefined'
  ? (process.env.NEXT_PUBLIC_API_URL || "https://backend-652691189545.asia-northeast1.run.app")
  : "";

export interface SelectAnswer {
  key: string;
  value: string;
}

export interface SubQuestion {
  id: number;
  sentence: string | null;
  prerequisites: string | null;
  select_answer: SelectAnswer[];
  answer: string;
}

export interface Question {
  id: string;
  level_id: number;
  level_name: string;
  category_id: number | null;
  category_name: string;
  sentence: string;
  prerequisites: string | null;
  sub_questions: SubQuestion[];
  generated_by: string | null;
}

export interface Category {
  level_id: number;
  id: number;
  name: string;
  reten: number | null;
}

export interface MetaResponse {
  levels: { id: number; name: string }[];
  categories: Category[];
}

type CachedValue<T> = {
  expiresAt: number;
  promise: Promise<T>;
};

type LevelQuestionsResult =
  | { status: "ok"; questions: Question[] }
  | { status: "unavailable"; code?: number };

const CLIENT_CACHE_TTL_MS = 30_000;
const clientCache = new Map<string, CachedValue<unknown>>();

function cachedClientFetch<T>(key: string, loader: () => Promise<T>): Promise<T> {
  if (typeof window === "undefined") {
    return loader();
  }

  const now = Date.now();
  const cached = clientCache.get(key);
  if (cached && cached.expiresAt > now) {
    return cached.promise as Promise<T>;
  }

  const promise = loader().catch((error) => {
    clientCache.delete(key);
    throw error;
  });
  clientCache.set(key, { expiresAt: now + CLIENT_CACHE_TTL_MS, promise });
  return promise;
}

async function cachedNonEmptyClientFetch<T>(
  key: string,
  loader: () => Promise<T[]>,
): Promise<T[]> {
  return cachedClientFetch<T[]>(key, async () => {
    const items = await loader();
    if (items.length === 0) {
      clientCache.delete(key);
    }
    return items;
  });
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

// The question set changes only when the backend is redeployed, so the levels,
// categories and counts can be reused for an hour instead of waking the backend
// for every page render.
export const META_REVALIDATE_SECONDS = 3600;

export async function fetchMeta(): Promise<MetaResponse> {
  return cachedClientFetch("meta", async () => {
    const res = await fetch(`${API_BASE}/api/meta`, { next: { revalidate: META_REVALIDATE_SECONDS } });
    const data = await res.json();
    return data.data;
  });
}

/** The number of questions served as a label such as `850問`, or an empty string when it is not known. */
export async function fetchQuestionCountLabel(): Promise<string> {
  try {
    const meta = await fetchMeta();
    const total = meta.categories.reduce((sum, category) => sum + (category.reten ?? 0), 0);
    return total > 0 ? `${total.toLocaleString("ja-JP")}問` : "";
  } catch {
    return "";
  }
}

export async function fetchQuestions(levelId: number, categoryId: number, limit?: number): Promise<Question[]> {
  return cachedNonEmptyClientFetch(`questions:${levelId}:${categoryId}:${limit ?? "all"}`, async () => {
    const limitParam = limit ? `?limit=${limit}` : "";
    const url = `${API_BASE}/api/level/${levelId}/categories/${categoryId}/questions${limitParam}`;
    for (let attempt = 0; attempt < 3; attempt++) {
      const res = await fetch(url, { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        const questions = data.data || [];
        if (questions.length > 0 || attempt === 2) return questions;
      }
      if (attempt < 2) await sleep(300 * (attempt + 1));
    }
    return [];
  });
}

export async function fetchLevelQuestions(levelId: number, limit?: number): Promise<LevelQuestionsResult> {
  return cachedClientFetch<LevelQuestionsResult>(`level-questions:${levelId}:${limit ?? "all"}`, async () => {
    const limitParam = limit ? `?limit=${limit}` : "";
    const url = `${API_BASE}/api/level/${levelId}/questions${limitParam}`;
    for (let attempt = 0; attempt < 3; attempt++) {
      const res = await fetch(url, { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        const questions = data.data || [];
        if (questions.length > 0 || attempt === 2) {
          return { status: "ok", questions };
        }
      }
      if (attempt < 2) await sleep(300 * (attempt + 1));
    }
    return { status: "unavailable" };
  }).catch(() => ({ status: "unavailable" }));
}

export async function fetchQuestionById(questionId: string): Promise<Question | null> {
  try {
    const res = await fetch(`${API_BASE}/api/questions/${questionId}`, { cache: "no-store" });
    if (!res.ok) return null;
    const data = await res.json();
    return data.data ?? null;
  } catch {
    return null;
  }
}

export async function submitVote(vote: "good" | "bad", parentId: string, childId: string): Promise<boolean> {
  try {
    const params = new URLSearchParams({ parent_id: parentId, child_id: childId });
    const res = await fetch(`${API_BASE}/api/evaluate/${vote}?${params.toString()}`);
    return res.ok;
  } catch {
    return false;
  }
}

// Issue-feedback: ユーザが壊れた問題を報告する
export async function reportQuestion(questionId: string): Promise<"ok" | "already" | "auth" | "error"> {
  try {
    const res = await fetch(`${API_BASE}/api/questions/${questionId}/report`, {
      method: "POST",
      credentials: "include",
    });
    if (res.ok) return "ok";
    if (res.status === 409) return "already";
    if (res.status === 401 || res.status === 403) return "auth";
    return "error";
  } catch {
    return "error";
  }
}

// Auth API

export interface AuthUser {
  user_id: string;
  email: string;
  role: string | null;
  /** Bought "no ads" (as of when the sign-in was issued; /api/billing/status refreshes it). */
  ad_free: boolean;
}

export async function signup(email: string, password: string): Promise<void> {
  const res = await fetch(`${API_BASE}/api/signup`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "include",
    body: JSON.stringify({ email, password }),
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.error || "登録に失敗しました");
  }
}

export async function signin(email: string, password: string): Promise<AuthUser> {
  const res = await fetch(`${API_BASE}/api/signin`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "include",
    body: JSON.stringify({ email, password }),
  });
  if (!res.ok) {
    throw new Error("ログインに失敗しました");
  }
  const json = await res.json();
  const data = json.data;
  const user: AuthUser = {
    user_id: data?.user_id ?? "",
    email: data?.email ?? "",
    role: data?.role ?? null,
    ad_free: data?.ad_free === true,
  };
  rememberSignedIn(user);
  return user;
}

// Who is signed in, as last reported by the server. Answers are recorded only for
// signed-in users, so this keeps anonymous quiz play from posting an answer the
// server would reject with 401 on every question.
const SIGNED_IN_TTL_MS = 60_000;
let signedIn: { expiresAt: number; user: Promise<AuthUser | null> } | null = null;

function rememberSignedIn(user: AuthUser | null | Promise<AuthUser | null>): void {
  signedIn = { expiresAt: Date.now() + SIGNED_IN_TTL_MS, user: Promise.resolve(user) };
}

function currentUser(): Promise<AuthUser | null> {
  if (!signedIn || signedIn.expiresAt <= Date.now()) {
    return fetchAuthMe();
  }
  return signedIn.user;
}

export async function fetchAuthMe(): Promise<AuthUser | null> {
  const request = (async (): Promise<AuthUser | null> => {
    try {
      const res = await fetch(`${API_BASE}/api/auth/me`, {
        credentials: "include",
      });
      if (!res.ok) return null;
      const data = await res.json();
      return data.data ? { ...data.data, ad_free: data.data.ad_free === true } : null;
    } catch {
      return null;
    }
  })();
  rememberSignedIn(request);
  return request;
}

export async function logout(): Promise<void> {
  rememberSignedIn(null);
  await fetch(`${API_BASE}/api/auth/logout`, {
    method: "POST",
    credentials: "include",
  }).catch(() => {});
}

// "No ads" purchase (Stripe Checkout, cookie-based auth)

export interface AdFreeOffer {
  available: boolean;
  /** In the currency's smallest unit (yen for JPY). */
  amount?: number;
  currency?: string;
}

export async function fetchAdFreeOffer(): Promise<AdFreeOffer> {
  try {
    const res = await fetch(
      `${API_BASE}/api/billing/offer`,
      typeof window === "undefined" ? { next: { revalidate: 3600 } } : { cache: "no-store" },
    );
    if (!res.ok) return { available: false };
    const data = await res.json();
    return data.data ?? { available: false };
  } catch {
    return { available: false };
  }
}

/** "¥480" for 480 JPY, "$4.80" for 480 USD. */
export function formatPrice(amount: number, currency: string): string {
  const format = new Intl.NumberFormat("ja-JP", { style: "currency", currency: currency.toUpperCase() });
  const digits = format.resolvedOptions().maximumFractionDigits ?? 0;
  return format.format(amount / 10 ** digits);
}

export type CheckoutResult =
  | { status: "redirect"; url: string }
  | { status: "auth" | "already" | "unavailable" | "error" };

export async function startAdFreeCheckout(): Promise<CheckoutResult> {
  try {
    const res = await fetch(`${API_BASE}/api/billing/checkout`, { method: "POST", credentials: "include" });
    if (res.status === 401) return { status: "auth" };
    if (res.status === 409) return { status: "already" };
    if (res.status === 503) return { status: "unavailable" };
    if (!res.ok) return { status: "error" };
    const data = await res.json();
    const url: unknown = data.data?.url;
    return typeof url === "string" && url.startsWith("https://") ? { status: "redirect", url } : { status: "error" };
  } catch {
    return { status: "error" };
  }
}

export type ConfirmResult = "ad_free" | "pending" | "auth" | "forbidden" | "error";

export async function confirmAdFree(sessionId: string): Promise<ConfirmResult> {
  try {
    const res = await fetch(`${API_BASE}/api/billing/confirm`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({ session_id: sessionId }),
    });
    if (res.status === 401) return "auth";
    if (res.status === 403) return "forbidden";
    if (!res.ok) return "error";
    const data = await res.json();
    if (data.data?.ad_free === true) return "ad_free";
    return data.data?.pending === true ? "pending" : "error";
  } catch {
    return "error";
  }
}

/** What the server has on record for the signed-in account; null when that cannot be read. */
export async function fetchAdFreeStatus(): Promise<boolean | null> {
  try {
    const res = await fetch(`${API_BASE}/api/billing/status`, { credentials: "include" });
    if (!res.ok) return null;
    const data = await res.json();
    return data.data?.ad_free === true;
  } catch {
    return null;
  }
}

// User API (cookie-based auth)

export async function recordAnswer(questionId: string, subQuestionId: number, selectedAnswer: string): Promise<void> {
  if (!(await currentUser())) return;
  await fetch(`${API_BASE}/api/answers`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "include",
    body: JSON.stringify({ question_id: questionId, sub_question_id: subQuestionId, selected_answer: selectedAnswer }),
  }).catch(() => {});
}

export async function fetchHistory(limit = 50) {
  const res = await fetch(`${API_BASE}/api/users/me/history?limit=${limit}`, {
    credentials: "include",
  });
  if (!res.ok) throw new Error("Failed to fetch history");
  const data = await res.json();
  return data.data ?? [];
}

export async function fetchUserStats() {
  const res = await fetch(`${API_BASE}/api/users/me/stats`, {
    credentials: "include",
  });
  if (!res.ok) throw new Error("Failed to fetch stats");
  const data = await res.json();
  return data.data ?? data;
}

export async function fetchMistakes(limit = 20) {
  const res = await fetch(`${API_BASE}/api/users/me/mistakes?limit=${limit}`, {
    credentials: "include",
  });
  if (!res.ok) throw new Error("Failed to fetch mistakes");
  const data = await res.json();
  return data.data ?? [];
}

// Admin API (cookie-based auth)

export interface VoteSummary {
  total_questions: number;
  total_votes: number;
  good_rate: number;
  bad_questions_count: number;
}

export interface BadQuestion {
  id: string;
  sentence: string;
  category_name: string;
  good_count: number;
  bad_count: number;
  bad_rate: number;
  level_name: string;
  prerequisites: string | null;
  sub_questions: SubQuestion[];
  generated_by: string | null;
}

export interface LevelStats {
  level_id: number;
  level_name: string;
  total_questions: number;
  total_sub_questions: number;
  good_votes: number;
  bad_votes: number;
  categories: { name: string; questions: number; sub_questions: number }[];
}

export interface AdminStats {
  levels: LevelStats[];
}

export async function adminFetchSummary(): Promise<VoteSummary> {
  const res = await fetch(`${API_BASE}/api/admin/votes/summary`, {
    credentials: "include",
  });
  if (!res.ok) throw new Error("Failed to fetch summary");
  const data = await res.json();
  return data.data ?? data;
}

export async function adminFetchBadQuestions(): Promise<BadQuestion[]> {
  const res = await fetch(`${API_BASE}/api/admin/questions/bad`, {
    credentials: "include",
  });
  if (!res.ok) throw new Error("Failed to fetch bad questions");
  const data = await res.json();
  return data.data ?? data;
}

export async function adminDeleteQuestion(questionId: string): Promise<boolean> {
  const res = await fetch(`${API_BASE}/api/admin/questions/${questionId}`, {
    method: "DELETE",
    credentials: "include",
  });
  return res.ok;
}

export async function adminBulkDelete(ids: string[]): Promise<{ deleted: number; failed: number }> {
  const res = await fetch(`${API_BASE}/api/admin/questions/bulk-delete`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "include",
    body: JSON.stringify({ ids }),
  });
  if (!res.ok) throw new Error("Bulk delete failed");
  const data = await res.json();
  return data.data ?? data;
}

export async function adminFetchStats(): Promise<AdminStats> {
  const res = await fetch(`${API_BASE}/api/admin/stats`, {
    credentials: "include",
  });
  if (!res.ok) throw new Error("Failed to fetch stats");
  const data = await res.json();
  return data.data ?? data;
}

// Coverage API

export interface CoverageCategory {
  category_id: string;
  category_name: string;
  question_count: number;
  sub_question_count: number;
  target: number;
  coverage_pct: number;
}

export interface CoverageLevel {
  level_id: number;
  level_name: string;
  total_questions: number;
  categories: CoverageCategory[];
}

export interface CoverageStats {
  levels: CoverageLevel[];
}

export async function adminFetchCoverage(): Promise<CoverageStats> {
  const res = await fetch(`${API_BASE}/api/admin/coverage-stats`, {
    credentials: "include",
  });
  if (!res.ok) throw new Error("Failed to fetch coverage");
  const data = await res.json();
  return data.data ?? data;
}
