import { BACKEND_URL } from "./backend";

// サーバー側(SSG/SSR): バックエンドURLを直接使用
// クライアント側(ブラウザ): 相対パス（Next.js rewritesで同一オリジン経由）
const API_BASE = typeof window === "undefined" ? BACKEND_URL : "";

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
  /** The API sends the category id as a string ("2"), unlike `Category.id`. */
  category_id: string | null;
  category_name: string;
  sentence: string;
  prerequisites: string | null;
  sub_questions: SubQuestion[];
  /** Only the admin endpoints are guaranteed to carry it; the public ones may drop it. */
  generated_by?: string | null;
  /** Recorded audio (MP3) of a listening or utterance question, made once ahead of time. */
  audio?: string | null;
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

/** A failed HTTP response, with the status so callers can tell "signed out" from "server down". */
export class ApiError extends Error {
  readonly status: number;
  constructor(status: number, message?: string) {
    super(message ?? `HTTP ${status}`);
    this.name = "ApiError";
    this.status = status;
  }
}

export function isAuthError(error: unknown): boolean {
  return error instanceof ApiError && (error.status === 401 || error.status === 403);
}

function ensureOk(res: Response, what: string): void {
  if (!res.ok) throw new ApiError(res.status, `Failed to fetch ${what}`);
}

const REQUEST_TIMEOUT_MS = 10_000;
const SLOW_REQUEST_TIMEOUT_MS = 15_000;

function isTimeout(error: unknown): boolean {
  return typeof error === "object" && error !== null && (error as { name?: string }).name === "TimeoutError";
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

// --- Caching -------------------------------------------------------------------------

type CachedValue<T> = {
  expiresAt: number;
  promise: Promise<T>;
};

const CLIENT_CACHE_TTL_MS = 30_000;
const clientCache = new Map<string, CachedValue<unknown>>();

/** Reuses a result for 30 s in the browser. Only for data that does not change between calls. */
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

const inflight = new Map<string, Promise<unknown>>();

/**
 * Lets two callers that ask for the same thing at the same moment share one request.
 * Nothing is kept once it settles, so the next call draws fresh random questions.
 */
function shareInflight<T>(key: string, loader: () => Promise<T>): Promise<T> {
  if (typeof window === "undefined") return loader();
  const existing = inflight.get(key);
  if (existing) return existing as Promise<T>;
  const promise = loader().finally(() => {
    if (inflight.get(key) === promise) inflight.delete(key);
  });
  inflight.set(key, promise);
  return promise;
}

// The question set changes only when the backend is redeployed, so the levels,
// categories and counts can be reused for an hour instead of waking the backend
// for every page render.
export const META_REVALIDATE_SECONDS = 3600;

/** Throws when the backend cannot be reached, so a failed build or ISR render is not baked in for an hour. */
export async function fetchMeta(): Promise<MetaResponse> {
  return cachedClientFetch("meta", async () => {
    const res = await fetch(`${API_BASE}/api/meta`, {
      next: { revalidate: META_REVALIDATE_SECONDS },
      signal: AbortSignal.timeout(SLOW_REQUEST_TIMEOUT_MS),
    });
    ensureOk(res, "meta");
    const data = await res.json();
    if (!data?.data?.categories) throw new Error("Unexpected /api/meta response");
    return data.data as MetaResponse;
  });
}

/**
 * The meta for a prerendered page. While `next build` runs, an unreachable backend gives null,
 * so the build still passes and the page shows its empty/retry version (as before). While Next
 * regenerates a page in the background it throws, so Next keeps serving the last good page
 * instead of caching the empty one for an hour.
 */
export async function fetchMetaForPrerender(): Promise<MetaResponse | null> {
  try {
    return await fetchMeta();
  } catch (error) {
    if (process.env.NEXT_PHASE === "phase-production-build") return null;
    throw error;
  }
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

/** Questions served per level, from the meta, keyed by level id. */
export function questionCountsByLevel(meta: MetaResponse): Record<number, number> {
  const counts: Record<number, number> = {};
  for (const category of meta.categories) {
    counts[category.level_id] = (counts[category.level_id] ?? 0) + (category.reten ?? 0);
  }
  return counts;
}

// --- Questions -----------------------------------------------------------------------

export type QuestionsResult =
  | { status: "ok"; questions: Question[] }
  /** The backend has no such level, category or question (404, or an empty list). */
  | { status: "not_found" }
  /** The backend could not answer: 5xx, rate limit, timeout or no network. */
  | { status: "unavailable" };

/** Question ids are the snapshot's own keys, such as `new_level_20260529_balanced10x__n1__cat_02___q01`. */
const QUESTION_ID_PATTERN = /^[A-Za-z0-9_-]{1,128}$/;

export function isValidQuestionId(id: string): boolean {
  return QUESTION_ID_PATTERN.test(id);
}

type Fetched<T> = { status: "ok"; value: T } | { status: "not_found" } | { status: "unavailable" };

/**
 * GETs JSON that must be fresh. Only a 5xx, a 429, a timeout or a network error is worth
 * another try; a 404 is an answer, and any other 4xx will not change by asking again.
 * A timeout is tried at most twice so a stalled backend ends in seconds, not minutes.
 */
async function getFresh<T>(
  url: string,
  attempts: number,
  parse: (json: { data?: unknown }) => T | null,
  timeoutMs = REQUEST_TIMEOUT_MS,
): Promise<Fetched<T>> {
  let timeouts = 0;
  for (let attempt = 0; attempt < attempts; attempt++) {
    if (attempt > 0) await sleep(300 * attempt);
    try {
      const res = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(timeoutMs) });
      if (res.ok) {
        const value = parse(await res.json());
        return value === null ? { status: "not_found" } : { status: "ok", value };
      }
      if (res.status === 404) return { status: "not_found" };
      if (res.status !== 429 && res.status < 500) return { status: "unavailable" };
    } catch (error) {
      if (isTimeout(error) && ++timeouts >= 2) break;
    }
  }
  return { status: "unavailable" };
}

function parseQuestionList(json: { data?: unknown }): Question[] | null {
  return Array.isArray(json.data) && json.data.length > 0 ? (json.data as Question[]) : null;
}

function toQuestionsResult(result: Fetched<Question[]>): QuestionsResult {
  return result.status === "ok" ? { status: "ok", questions: result.value } : { status: result.status };
}

function limitQuery(limit?: number): string {
  return limit ? `?limit=${limit}` : "";
}

/** A fresh random draw from one category. `attempts` is 1 when the caller has its own second chance. */
export function fetchQuestions(
  levelId: number,
  categoryId: number,
  limit?: number,
  attempts = 3,
): Promise<QuestionsResult> {
  return shareInflight(`questions:${levelId}:${categoryId}:${limit ?? "all"}`, async () =>
    toQuestionsResult(
      await getFresh(
        `${API_BASE}/api/level/${levelId}/categories/${categoryId}/questions${limitQuery(limit)}`,
        attempts,
        parseQuestionList,
      ),
    ),
  );
}

/** A fresh draw balanced across the level's categories. */
export function fetchLevelQuestions(levelId: number, limit?: number, attempts = 2): Promise<QuestionsResult> {
  return shareInflight(`level-questions:${levelId}:${limit ?? "all"}`, async () =>
    toQuestionsResult(
      await getFresh(`${API_BASE}/api/level/${levelId}/questions${limitQuery(limit)}`, attempts, parseQuestionList),
    ),
  );
}

export async function fetchQuestionById(questionId: string, attempts = 2): Promise<QuestionsResult> {
  if (!isValidQuestionId(questionId)) return { status: "not_found" };
  const result = await getFresh(
    `${API_BASE}/api/questions/${encodeURIComponent(questionId)}`,
    attempts,
    (json) => (json.data ? [json.data as Question] : null),
  );
  return toQuestionsResult(result);
}

/**
 * "ok": recorded. "rejected": the backend says there is no such question (400/404), so
 * trying again cannot help. "error": 429, 5xx or no network; trying again may work.
 */
export async function submitVote(vote: "good" | "bad", parentId: string, childId: string): Promise<"ok" | "rejected" | "error"> {
  try {
    const params = new URLSearchParams({ parent_id: parentId, child_id: childId });
    const res = await fetch(`${API_BASE}/api/evaluate/${vote}?${params.toString()}`, {
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    if (res.ok) return "ok";
    return res.status === 400 || res.status === 404 ? "rejected" : "error";
  } catch {
    return "error";
  }
}

// Issue-feedback: ユーザが壊れた問題を報告する
export async function reportQuestion(questionId: string): Promise<"ok" | "already" | "auth" | "rejected" | "error"> {
  if (!isValidQuestionId(questionId)) return "rejected";
  try {
    const res = await fetch(`${API_BASE}/api/questions/${encodeURIComponent(questionId)}/report`, {
      method: "POST",
      credentials: "include",
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    if (res.ok) return "ok";
    if (res.status === 409) return "already";
    if (res.status === 401 || res.status === 403) return "auth";
    if (res.status === 404) return "rejected";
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
}

// The header stays mounted across pages, so it is told when someone signs in or out.
type AuthListener = (user: AuthUser | null) => void;
const authListeners = new Set<AuthListener>();

export function onAuthChange(listener: AuthListener): () => void {
  authListeners.add(listener);
  return () => {
    authListeners.delete(listener);
  };
}

function announceAuth(user: AuthUser | null): void {
  authListeners.forEach((listener) => listener(user));
}

async function failedMessage(res: Response, fallback: string): Promise<string> {
  const data = await res.json().catch(() => ({}));
  return typeof data?.error === "string" && data.error ? data.error : fallback;
}

export async function signup(email: string, password: string): Promise<void> {
  const res = await fetch(`${API_BASE}/api/signup`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "include",
    body: JSON.stringify({ email, password }),
    signal: AbortSignal.timeout(SLOW_REQUEST_TIMEOUT_MS),
  });
  if (!res.ok) {
    throw new ApiError(res.status, await failedMessage(res, "登録に失敗しました"));
  }
}

/** Throws an ApiError with the status: 401 wrong credentials, 429 rate limit, 5xx server. Anything else is a network error. */
export async function signin(email: string, password: string): Promise<AuthUser> {
  const res = await fetch(`${API_BASE}/api/signin`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "include",
    body: JSON.stringify({ email, password }),
    signal: AbortSignal.timeout(SLOW_REQUEST_TIMEOUT_MS),
  });
  if (!res.ok) {
    throw new ApiError(res.status, "ログインに失敗しました");
  }
  const json = await res.json();
  const data = json.data;
  const user = {
    user_id: data?.user_id ?? "",
    email: data?.email ?? "",
    role: data?.role ?? null,
  };
  rememberSignedIn(user);
  announceAuth(user);
  return user;
}

/** What to tell the learner when sign-in or sign-up failed, by what went wrong. */
export function authFailureMessage(error: unknown, credentialsMessage: string): string {
  if (error instanceof ApiError) {
    if (error.status === 429) return "試行回数が多すぎます。しばらく待ってからもう一度お試しください";
    if (error.status >= 500) return "サーバーで問題が起きています。少し待ってからもう一度お試しください";
    if (error.status === 401) return credentialsMessage;
    return error.message || credentialsMessage;
  }
  return "サーバーに接続できません。通信環境を確認してもう一度お試しください";
}

// Who is signed in, as last reported by the server. Answers are recorded only for
// signed-in users, so this keeps anonymous quiz play from posting an answer the
// server would reject with 401 on every question.
const SIGNED_IN_TTL_MS = 60_000;
type SignedIn = { expiresAt: number; user: Promise<AuthUser | null> };
let signedIn: SignedIn | null = null;

function rememberSignedIn(user: AuthUser | null | Promise<AuthUser | null>): SignedIn {
  const entry = { expiresAt: Date.now() + SIGNED_IN_TTL_MS, user: Promise.resolve(user) };
  signedIn = entry;
  return entry;
}

/** The signed-in user, reusing a recent answer. Rejects when the server could not say. */
export function currentUser(): Promise<AuthUser | null> {
  if (!signedIn || signedIn.expiresAt <= Date.now()) {
    return fetchAuthMe();
  }
  return signedIn.user;
}

/**
 * Null means the server said nobody is signed in (401/403). A server error or a dropped
 * connection rejects instead, and is not remembered: it says nothing about who is signed in.
 */
export function fetchAuthMe(): Promise<AuthUser | null> {
  const request = (async (): Promise<AuthUser | null> => {
    const res = await fetch(`${API_BASE}/api/auth/me`, {
      credentials: "include",
      signal: AbortSignal.timeout(SLOW_REQUEST_TIMEOUT_MS),
    });
    if (res.status === 401 || res.status === 403) return null;
    ensureOk(res, "session");
    const data = await res.json();
    return data.data ?? null;
  })();
  const entry = rememberSignedIn(request);
  request.catch(() => {
    if (signedIn === entry) signedIn = null;
  });
  return request;
}

export async function logout(): Promise<void> {
  rememberSignedIn(null);
  await fetch(`${API_BASE}/api/auth/logout`, {
    method: "POST",
    credentials: "include",
  }).catch(() => {});
  announceAuth(null);
}

// User API (cookie-based auth)

export async function recordAnswer(questionId: string, subQuestionId: number, selectedAnswer: string): Promise<void> {
  try {
    if (!(await currentUser())) return;
  } catch {
    // The check itself failed. Post anyway; the server answers 401 if nobody is signed in.
  }
  await fetch(`${API_BASE}/api/answers`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "include",
    // The learner may close the tab right after answering; keepalive lets the request finish.
    keepalive: true,
    body: JSON.stringify({ question_id: questionId, sub_question_id: subQuestionId, selected_answer: selectedAnswer }),
  }).catch(() => {});
}

export async function fetchHistory(limit = 50) {
  const res = await fetch(`${API_BASE}/api/users/me/history?limit=${limit}`, {
    credentials: "include",
    signal: AbortSignal.timeout(SLOW_REQUEST_TIMEOUT_MS),
  });
  ensureOk(res, "history");
  const data = await res.json();
  return data.data ?? [];
}

export async function fetchUserStats() {
  const res = await fetch(`${API_BASE}/api/users/me/stats`, {
    credentials: "include",
    signal: AbortSignal.timeout(SLOW_REQUEST_TIMEOUT_MS),
  });
  ensureOk(res, "stats");
  const data = await res.json();
  return data.data ?? data;
}

export async function fetchMistakes(limit = 20) {
  const res = await fetch(`${API_BASE}/api/users/me/mistakes?limit=${limit}`, {
    credentials: "include",
    signal: AbortSignal.timeout(SLOW_REQUEST_TIMEOUT_MS),
  });
  ensureOk(res, "mistakes");
  const data = await res.json();
  return data.data ?? [];
}

// Admin API (cookie-based auth)

// Stored questions name their level as "n5" or "N5"; the admin pages use "N5".
function upperLevelNames<T extends { level_name: string }>(levels: T[]): T[] {
  return levels.map((level) => ({ ...level, level_name: level.level_name.toUpperCase() }));
}

export interface VoteSummary {
  total_votes: number;
  total_questions_voted: number;
  good_count: number;
  bad_count: number;
  bad_questions_count: number;
}

export interface BadQuestion {
  id: string;
  sentence: string;
  category_name: string;
  good_count: number;
  bad_count: number;
  bad_rate: number;
  /** In the set learners are given now; the rest were withdrawn and are kept for reference. */
  served: boolean;
  level_name: string;
  prerequisites: string | null;
  sub_questions: SubQuestion[];
  generated_by: string | null;
}

type VoteCounts = Pick<BadQuestion, "good_count" | "bad_count" | "bad_rate" | "served">;
type BadQuestionRow = VoteCounts & {
  question: Omit<BadQuestion, keyof VoteCounts> | { id: string; error: string };
};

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
  ensureOk(res, "summary");
  const data = await res.json();
  return data.data ?? data;
}

export async function adminFetchBadQuestions(): Promise<BadQuestion[]> {
  const res = await fetch(`${API_BASE}/api/admin/questions/bad`, {
    credentials: "include",
  });
  ensureOk(res, "bad questions");
  const { data }: { data: BadQuestionRow[] } = await res.json();
  // Votes outlive their question. A deleted one leaves nothing to review.
  const rows = data.flatMap(({ question, ...votes }) => ("error" in question ? [] : [{ ...question, ...votes }]));
  return upperLevelNames(rows);
}

/** "served": the backend refused (409) because learners are still given this question. */
export async function adminDeleteQuestion(questionId: string): Promise<"ok" | "served" | "error"> {
  if (!isValidQuestionId(questionId)) return "error";
  try {
    const res = await fetch(`${API_BASE}/api/admin/questions/${encodeURIComponent(questionId)}`, {
      method: "DELETE",
      credentials: "include",
    });
    if (res.ok) return "ok";
    return res.status === 409 ? "served" : "error";
  } catch {
    return "error";
  }
}

export async function adminBulkDelete(ids: string[]): Promise<{ deleted: number; failed: number }> {
  const res = await fetch(`${API_BASE}/api/admin/questions/bulk-delete`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "include",
    body: JSON.stringify({ ids }),
  });
  if (!res.ok) {
    // 409 (a served question is in the batch) and 400 (too many ids) are definite refusals
    // that carry the reason in `error`; nothing was deleted.
    throw new ApiError(res.status, await failedMessage(res, "一括削除に失敗しました"));
  }
  const data = await res.json();
  const result = data.data ?? data;
  return { deleted: Number(result.deleted ?? 0), failed: Number(result.failed ?? 0) };
}

export async function adminFetchStats(): Promise<AdminStats> {
  const res = await fetch(`${API_BASE}/api/admin/stats`, {
    credentials: "include",
  });
  ensureOk(res, "stats");
  const { data }: { data: AdminStats } = await res.json();
  return { levels: upperLevelNames(data.levels) };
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
  ensureOk(res, "coverage");
  const { data }: { data: CoverageStats } = await res.json();
  return { levels: upperLevelNames(data.levels) };
}
