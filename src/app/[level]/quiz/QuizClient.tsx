"use client";
import { useState, useEffect, useEffectEvent, useCallback, Suspense } from "react";
import Link from "next/link";
import { useSearchParams, useParams } from "next/navigation";
import {
  fetchLevelQuestions,
  fetchQuestions,
  fetchQuestionById,
  submitVote,
  reportQuestion,
  recordAnswer,
  Category,
  Question,
  SubQuestion,
} from "@/lib/api";
import AdSlot from "@/components/AdSlot";
import { ArrowRightIcon, CheckIcon, CloseIcon } from "@/components/icons";
import { LAST_PLAYED_KEY, LastPlayed, levelBySlug, shortCategoryName } from "@/lib/levels";

const levelMap: Record<string, number> = {
  n1: 1, n2: 2, n3: 3, n4: 4, n5: 5,
};

interface QuizItem {
  question: Question;
  subQuestion: SubQuestion;
}

const QUESTION_COUNT = 10;
const FALLBACK_CATEGORY_ATTEMPTS = 2;
const QUESTIONS_PER_FALLBACK_CATEGORY = Math.ceil(QUESTION_COUNT / FALLBACK_CATEGORY_ATTEMPTS);

function shuffle<T>(items: T[]): T[] {
  return [...items].sort(() => Math.random() - 0.5);
}

function flattenQuestions(questions: Question[]): QuizItem[] {
  return questions.flatMap((question) =>
    question.sub_questions
      .filter((subQuestion) => subQuestion.select_answer.length > 0)
      .map((subQuestion) => ({ question, subQuestion })),
  );
}

function rememberLastPlayed(last: LastPlayed) {
  try {
    window.localStorage.setItem(LAST_PLAYED_KEY, JSON.stringify(last));
  } catch {
    // Private mode or a full store: the home page simply offers no shortcut.
  }
}

// Question text marks a word with <u>…</u>. Render that as an underline and
// everything else as plain text.
function MarkedText({ text }: { text: string }) {
  const parts = text.split(/<u>([\s\S]*?)<\/u>/);
  return (
    <>
      {parts.map((part, index) => (index % 2 === 1 ? <u key={index}>{part}</u> : part))}
    </>
  );
}

function LoadingState() {
  return (
    <main className="mx-auto flex min-h-[70vh] max-w-2xl flex-col items-center justify-center px-4 text-center">
      <div className="mb-6 flex gap-3" aria-hidden="true">
        <span className="h-5 w-5 animate-hop rounded-full border-2 border-ink bg-mint" />
        <span className="h-5 w-5 animate-hop rounded-full border-2 border-ink bg-sun [animation-delay:0.15s]" />
        <span className="h-5 w-5 animate-hop rounded-full border-2 border-ink bg-berry [animation-delay:0.3s]" />
      </div>
      <p className="font-bold">問題をえらんでいます</p>
    </main>
  );
}

function resultMessage(correct: number, total: number): string {
  if (total > 0 && correct === total) return "パーフェクト！";
  const rate = total > 0 ? correct / total : 0;
  if (rate >= 0.8) return "すばらしい！";
  if (rate >= 0.5) return "いい調子！";
  return "つぎはもっといける！";
}

function QuizContent({ categories }: { categories: Category[] }) {
  const params = useParams<{ level: string }>();
  const level = params.level;
  const look = levelBySlug(level);
  const fill = look?.fill ?? "bg-sun";
  const searchParams = useSearchParams();
  const categoryParam = searchParams.get("category");
  const categoryId = categoryParam ? Number(categoryParam) : null;
  const questionId = searchParams.get("question_id");
  const levelId = levelMap[level] || 3;

  const [items, setItems] = useState<QuizItem[]>([]);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [selected, setSelected] = useState<string | null>(null);
  const [showResult, setShowResult] = useState(false);
  const [results, setResults] = useState<boolean[]>([]);
  const [loading, setLoading] = useState(true);
  const [voted, setVoted] = useState<string | null>(null);
  const [reported, setReported] = useState<"none" | "done" | "already" | "error" | "auth">("none");

  const resetSession = (nextItems: QuizItem[]) => {
    setItems(nextItems);
    setCurrentIdx(0);
    setSelected(null);
    setShowResult(false);
    setResults([]);
    setVoted(null);
    setReported("none");
  };

  const loadQuestions = useCallback(async () => {
    setLoading(true);
    try {
      if (questionId) {
        const q = await fetchQuestionById(questionId);
        resetSession(q ? flattenQuestions([q]) : []);
        return;
      }

      if (categoryId) {
        const qs = await fetchQuestions(levelId, categoryId, QUESTION_COUNT);
        const nextItems = flattenQuestions(qs).slice(0, QUESTION_COUNT);
        resetSession(nextItems);
        if (look && nextItems.length > 0) {
          rememberLastPlayed({
            level: look.slug,
            categoryId,
            categoryName: nextItems[0].question.category_name,
          });
        }
        return;
      }

      if (look) rememberLastPlayed({ level: look.slug });
      const levelQuestions = await fetchLevelQuestions(levelId, QUESTION_COUNT);
      if (levelQuestions.status === "ok") {
        resetSession(flattenQuestions(levelQuestions.questions).slice(0, QUESTION_COUNT));
        return;
      }

      const fallbackCategories = shuffle(
        categories.filter(
          (category) => category.level_id === levelId && (category.reten ?? 0) > 0,
        ),
      ).slice(0, FALLBACK_CATEGORY_ATTEMPTS);
      const fetched = await Promise.all(
        fallbackCategories.map((category) =>
          fetchQuestions(levelId, category.id, QUESTIONS_PER_FALLBACK_CATEGORY),
        ),
      );
      const fallbackQuestions = fetched.flat();
      resetSession(shuffle(flattenQuestions(fallbackQuestions)).slice(0, QUESTION_COUNT));
      return;
    } catch {
      resetSession([]);
    } finally {
      setLoading(false);
    }
  }, [levelId, categoryId, questionId, categories, look]);

  useEffect(() => {
    queueMicrotask(() => {
      void loadQuestions();
    });
  }, [loadQuestions]);

  const current = items[currentIdx];
  const question = current?.question;
  const subQuestion = current?.subQuestion;
  const finished = !loading && items.length > 0 && !current;

  const handleSelect = (key: string) => {
    if (showResult || !question || !subQuestion) return;
    setSelected(key);
    setShowResult(true);
    setResults((previous) => [...previous, key === subQuestion.answer]);
    recordAnswer(question.id, subQuestion.id, key);
  };

  const handleNext = () => {
    setSelected(null);
    setShowResult(false);
    setVoted(null);
    setReported("none");
    setCurrentIdx((index) => index + 1);
    window.scrollTo({ top: 0 });
  };

  // 1-4 choose an option, Enter moves on: the whole round works from the keyboard.
  const onKeyDown = useEffectEvent((event: KeyboardEvent) => {
    if (loading || !subQuestion || event.metaKey || event.ctrlKey || event.altKey) return;
    if (!showResult && subQuestion.select_answer.some((option) => option.key === event.key)) {
      handleSelect(event.key);
    } else if (showResult && event.key === "Enter") {
      event.preventDefault();
      handleNext();
    }
  });
  useEffect(() => {
    const listener = (event: KeyboardEvent) => onKeyDown(event);
    window.addEventListener("keydown", listener);
    return () => window.removeEventListener("keydown", listener);
  }, []);

  if (loading) return <LoadingState />;

  if (items.length === 0) {
    return (
      <main className="mx-auto flex min-h-[70vh] max-w-md flex-col items-center justify-center px-4 text-center">
        <div className="card-pop w-full p-8">
          <h1 className="font-display text-xl font-bold">問題をとってこられませんでした</h1>
          <p className="mt-3 text-sm text-ink-soft">通信のぐあいかもしれません。もう一度ためしてみてください。</p>
          <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:justify-center">
            <button type="button" onClick={loadQuestions} className={`btn-pop px-5 py-3 ${fill}`}>
              もう一度
            </button>
            <Link href={`/${level}`} className="btn-pop bg-card px-5 py-3">
              カテゴリにもどる
            </Link>
          </div>
        </div>
      </main>
    );
  }

  const correctCount = results.filter(Boolean).length;

  if (finished || !question || !subQuestion) {
    return (
      <main className="mx-auto flex min-h-[70vh] max-w-md flex-col items-center justify-center px-4 text-center">
        <div className="card-pop w-full animate-pop-in p-8">
          <p className="font-display text-2xl font-bold">{resultMessage(correctCount, results.length)}</p>
          <p className="mt-2 font-display text-7xl font-bold leading-none">
            {correctCount}
            <span className="text-3xl text-ink-soft">/{results.length}</span>
          </p>
          <ol className="mt-5 flex justify-center gap-1.5" aria-label="1問ごとの結果">
            {results.map((ok, index) => (
              <li
                key={index}
                className={`h-3.5 w-3.5 rounded-full border-2 border-ink ${ok ? "bg-mint" : "bg-berry"}`}
              >
                <span className="sr-only">{ok ? "正解" : "不正解"}</span>
              </li>
            ))}
          </ol>
          <div className="mt-8 flex flex-col gap-3">
            <button type="button" onClick={loadQuestions} className={`btn-pop px-6 py-4 text-lg ${fill}`}>
              もう10問
            </button>
            <Link href={`/${level}`} className="btn-pop bg-card px-6 py-3">
              カテゴリをえらぶ
            </Link>
          </div>
        </div>
        <AdSlot className="mt-8 text-left" />
      </main>
    );
  }

  const handleVote = async (vote: "good" | "bad") => {
    if (voted) return;
    setVoted(vote);
    await submitVote(vote, question.id, String(subQuestion.id));
  };

  const handleReport = async () => {
    const result = await reportQuestion(question.id);
    setReported(result === "ok" ? "done" : result === "already" ? "already" : result === "auth" ? "auth" : "error");
  };

  const answeredCorrectly = showResult && selected === subQuestion.answer;
  const quizLabel = categoryParam ? shortCategoryName(question.category_name) : "ランダム";
  const isLast = currentIdx + 1 >= items.length;

  return (
    <main className={`mx-auto max-w-2xl px-4 pt-2 ${showResult ? "pb-40" : "pb-16"}`}>
      <div className="mb-5 flex items-center gap-3">
        <Link
          href={`/${level}`}
          aria-label="やめてカテゴリにもどる"
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border-2 border-ink bg-card text-lg shadow-pop-sm"
        >
          <CloseIcon />
        </Link>
        <ol className="flex flex-1 gap-1.5" aria-label={`${items.length}問中${currentIdx + 1}問目`}>
          {items.map((_, index) => {
            const result = results[index];
            const tone =
              result === true ? "bg-mint" : result === false ? "bg-berry" : index === currentIdx ? fill : "bg-card";
            return <li key={index} className={`h-3 flex-1 rounded-full border-2 border-ink ${tone}`} />;
          })}
        </ol>
        <span className="font-display text-sm font-bold tabular-nums">
          {currentIdx + 1}/{items.length}
        </span>
      </div>

      <section key={`${question.id}-${subQuestion.id}`} className="card-pop mb-5 animate-pop-in p-5">
        <p className="mb-3 inline-block rounded-full border-2 border-ink px-3 py-0.5 text-xs font-bold">
          {look?.name} {quizLabel}
        </p>
        <p className="mb-4 whitespace-pre-wrap text-sm text-ink-soft">
          <MarkedText text={question.sentence} />
        </p>
        {question.prerequisites && (
          <div className="mb-4 whitespace-pre-wrap rounded-2xl bg-paper p-4 text-[15px] leading-8">
            <MarkedText text={question.prerequisites} />
          </div>
        )}
        {subQuestion.prerequisites && subQuestion.prerequisites !== question.prerequisites && (
          <div className="mb-4 whitespace-pre-wrap rounded-2xl bg-paper p-4 text-[15px] leading-8">
            <MarkedText text={subQuestion.prerequisites} />
          </div>
        )}
        {subQuestion.sentence && (
          <p className="whitespace-pre-wrap text-lg font-bold leading-8">
            <MarkedText text={subQuestion.sentence} />
          </p>
        )}
      </section>

      <div className="grid gap-3">
        {subQuestion.select_answer.map((option) => {
          const isAnswer = option.key === subQuestion.answer;
          const isChosen = option.key === selected;
          let tone = "bg-card";
          if (showResult) {
            if (isAnswer) tone = "bg-mint";
            else if (isChosen) tone = "bg-berry animate-wiggle";
            else tone = "bg-card opacity-55";
          }
          return (
            <button
              key={option.key}
              type="button"
              onClick={() => handleSelect(option.key)}
              disabled={showResult}
              aria-pressed={showResult && (isAnswer || isChosen)}
              className={`btn-pop w-full justify-start gap-3 px-4 py-4 text-left font-normal ${tone}`}
            >
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border-2 border-ink bg-card font-display font-bold">
                {showResult && isAnswer ? <CheckIcon /> : showResult && isChosen ? <CloseIcon /> : option.key}
              </span>
              <span className="min-w-0 leading-7">
                <MarkedText text={option.value} />
              </span>
            </button>
          );
        })}
      </div>

      {showResult && (
        <div className="mt-6 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-ink-soft">
          <span>この問題は？</span>
          <button
            type="button"
            onClick={() => handleVote("good")}
            disabled={!!voted}
            className={`underline-offset-4 hover:underline ${voted === "good" ? "font-bold text-ink" : ""}`}
          >
            よかった
          </button>
          <button
            type="button"
            onClick={() => handleVote("bad")}
            disabled={!!voted}
            className={`underline-offset-4 hover:underline ${voted === "bad" ? "font-bold text-ink" : ""}`}
          >
            いまいち
          </button>
          {reported === "none" && (
            <button type="button" onClick={handleReport} className="underline-offset-4 hover:underline">
              まちがいを報告
            </button>
          )}
          <span aria-live="polite">
            {voted && reported === "none" && "ありがとう！"}
            {reported === "done" && "報告しました。ありがとう！"}
            {reported === "already" && "この問題は報告ずみです"}
            {reported === "auth" && "報告にはログインが必要です"}
            {reported === "error" && "報告できませんでした"}
          </span>
        </div>
      )}

      {showResult && (
        <div
          className={`fixed inset-x-0 bottom-0 z-10 border-t-2 border-ink pb-[env(safe-area-inset-bottom)] ${
            answeredCorrectly ? "bg-ok-soft" : "bg-no-soft"
          }`}
        >
          <div className="mx-auto flex max-w-2xl items-center justify-between gap-4 px-4 py-4">
            <p className="font-display text-xl font-bold" aria-live="polite">
              {answeredCorrectly ? "せいかい！" : `ざんねん、正解は ${subQuestion.answer}`}
            </p>
            <button type="button" onClick={handleNext} className={`btn-pop shrink-0 px-6 py-3 text-lg ${fill}`}>
              {isLast ? "結果を見る" : "つぎへ"}
              <ArrowRightIcon />
            </button>
          </div>
        </div>
      )}
    </main>
  );
}

export default function QuizClient({ categories }: { categories: Category[] }) {
  return (
    <Suspense fallback={<LoadingState />}>
      <QuizContent categories={categories} />
    </Suspense>
  );
}
