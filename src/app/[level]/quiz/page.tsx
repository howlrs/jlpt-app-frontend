import { Metadata } from "next";
import { notFound } from "next/navigation";
import { MetaResponse, QuestionsResult, fetchLevelQuestions, fetchMeta, fetchQuestionById, fetchQuestions, isValidQuestionId } from "@/lib/api";
import { levelBySlug } from "@/lib/levels";
import { QUESTION_COUNT, QuizMode } from "@/lib/quiz";
import QuizClient from "./QuizClient";

type SearchParams = Promise<{ category?: string | string[]; question_id?: string | string[] }>;

type QuizRequest =
  | { kind: "level" }
  | { kind: "question"; questionId: string }
  | { kind: "category"; categoryId: number }
  | { kind: "invalid" };

/** What the URL asks for. Anything malformed is invalid rather than quietly becoming random mode. */
function parseRequest(search: Awaited<SearchParams>): QuizRequest {
  const { category, question_id: questionId } = search;
  if (questionId !== undefined) {
    return typeof questionId === "string" && isValidQuestionId(questionId)
      ? { kind: "question", questionId }
      : { kind: "invalid" };
  }
  if (category !== undefined) {
    return typeof category === "string" && /^\d{1,6}$/.test(category)
      ? { kind: "category", categoryId: Number(category) }
      : { kind: "invalid" };
  }
  return { kind: "level" };
}

async function loadMeta(): Promise<MetaResponse | null> {
  try {
    return await fetchMeta();
  } catch {
    return null;
  }
}

/** True unless the meta is available and says the level has no such category with questions. */
function categoryKnown(meta: MetaResponse | null, levelId: number, categoryId: number): boolean {
  if (!meta) return true;
  return meta.categories.some((c) => c.level_id === levelId && c.id === categoryId && (c.reten ?? 0) > 0);
}

export async function generateMetadata({
  params,
  searchParams,
}: {
  params: Promise<{ level: string }>;
  searchParams: SearchParams;
}): Promise<Metadata> {
  const { level } = await params;
  const look = levelBySlug(level);
  if (!look) return {};
  const name = look.name;
  const request = parseRequest(await searchParams);

  if (request.kind === "invalid") return { robots: { index: false } };

  // 個別問題ページ
  if (request.kind === "question") {
    return {
      title: `JLPT ${name} 練習問題`,
      description: `JLPT ${name}レベルの練習問題に挑戦。`,
      alternates: { canonical: `/${level}/quiz?question_id=${encodeURIComponent(request.questionId)}` },
    };
  }

  if (request.kind === "level") {
    return {
      title: `JLPT ${name} ランダム一問一答`,
      description: `JLPT ${name}レベルの全カテゴリからランダムに出題される一問一答クイズ。`,
      alternates: { canonical: `/${level}/quiz` },
      openGraph: {
        title: `JLPT ${name} ランダム一問一答`,
        description: `JLPT ${name}レベルの全カテゴリからランダムに出題される一問一答クイズ。`,
      },
    };
  }

  // カテゴリ別クイズページ: only a category the level really has gets a canonical URL.
  const meta = await loadMeta();
  const found = meta?.categories.find((c) => c.level_id === look.id && c.id === request.categoryId);
  if (meta && (!found || (found.reten ?? 0) === 0)) return { robots: { index: false } };

  const categoryName = found?.name ?? "";
  const title = categoryName ? `JLPT ${name} ${categoryName} 練習問題` : `JLPT ${name} 練習問題`;
  const description = categoryName
    ? `JLPT ${name}レベルの${categoryName}の練習問題を無料で学習。`
    : `JLPT ${name}レベルの練習問題を無料で学習。`;

  return {
    title,
    description,
    alternates: { canonical: `/${level}/quiz?category=${request.categoryId}` },
    openGraph: { title, description },
  };
}

export default async function QuizPage({
  params,
  searchParams,
}: {
  params: Promise<{ level: string }>;
  searchParams: SearchParams;
}) {
  const { level } = await params;
  const look = levelBySlug(level);
  if (!look) notFound();

  const request = parseRequest(await searchParams);
  if (request.kind === "invalid") notFound();

  // The meta comes from the data cache, so this costs no round trip. It tells a real
  // category from a typo, and supplies the fallback categories for random mode.
  const meta = await loadMeta();
  if (request.kind === "category" && !categoryKnown(meta, look.id, request.categoryId)) notFound();

  const fallbackCategoryIds =
    request.kind === "level" && meta
      ? meta.categories.filter((c) => c.level_id === look.id && (c.reten ?? 0) > 0).map((c) => c.id)
      : [];

  // Start the first draw here, where the backend is one hop away, and do not await it:
  // the page shell streams now and the questions follow in the same response, instead of
  // the browser hydrating first and then asking through the proxy. One attempt only;
  // if it fails, the client retries on its own.
  let initial: Promise<QuestionsResult>;
  let mode: QuizMode;
  if (request.kind === "question") {
    mode = { kind: "question", questionId: request.questionId };
    initial = fetchQuestionById(request.questionId, 1);
  } else if (request.kind === "category") {
    mode = { kind: "category", categoryId: request.categoryId };
    initial = fetchQuestions(look.id, request.categoryId, QUESTION_COUNT, 1);
  } else {
    mode = { kind: "level" };
    initial = fetchLevelQuestions(look.id, QUESTION_COUNT, 1);
  }

  // A new URL is a new quiz: remount instead of carrying the last round's state over.
  const key = `${level}:${mode.kind}:${"categoryId" in mode ? mode.categoryId : ""}${"questionId" in mode ? mode.questionId : ""}`;

  return (
    <QuizClient
      key={key}
      levelSlug={look.slug}
      mode={mode}
      fallbackCategoryIds={fallbackCategoryIds}
      initial={initial}
    />
  );
}
