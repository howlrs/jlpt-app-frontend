"use client";
import { useState, useEffect, useEffectEvent, useRef, use, Suspense } from "react";
import Link from "next/link";
import {
  QuestionsResult,
  Question,
  SubQuestion,
  fetchLevelQuestions,
  fetchQuestionById,
  fetchQuestions,
  recordAnswer,
  reportQuestion,
  submitVote,
} from "@/lib/api";
import { ArrowRightIcon, CheckIcon, CloseIcon } from "@/components/icons";
import ListeningAudio from "@/components/ListeningAudio";
import QuizLoading from "@/components/QuizLoading";
import { LAST_PLAYED_KEY, LastPlayed, LevelSlug, levelBySlug, shortCategoryName } from "@/lib/levels";
import { QUESTION_COUNT, QuizMode } from "@/lib/quiz";

interface QuizItem {
  question: Question;
  subQuestion: SubQuestion;
}

type Batch =
  | { status: "ok"; items: QuizItem[] }
  | { status: "not_found" }
  | { status: "unavailable" };

type Failure = "not_found" | "unavailable";

const FALLBACK_CATEGORY_ATTEMPTS = 2;
const QUESTIONS_PER_FALLBACK_CATEGORY = Math.ceil(QUESTION_COUNT / FALLBACK_CATEGORY_ATTEMPTS);
// Ask for the next round when this many questions are left, so もう10問 has nothing to wait for.
const PREFETCH_WHEN_REMAINING = 3;

// Fisher–Yates: every order is equally likely, unlike sorting with a random comparator.
function shuffle<T>(items: T[]): T[] {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

function flattenQuestions(questions: Question[]): QuizItem[] {
  return questions.flatMap((question) =>
    (Array.isArray(question.sub_questions) ? question.sub_questions : [])
      .filter((subQuestion) => Array.isArray(subQuestion.select_answer) && subQuestion.select_answer.length > 0)
      .map((subQuestion) => ({ question, subQuestion })),
  );
}

function batchFromResult(mode: QuizMode, result: QuestionsResult): Batch {
  if (result.status !== "ok") return result;
  const items = flattenQuestions(result.questions);
  const kept = mode.kind === "question" ? items : items.slice(0, QUESTION_COUNT);
  return kept.length > 0 ? { status: "ok", items: kept } : { status: "unavailable" };
}

/** One round's questions. Never rejects: anything unexpected is "unavailable", which shows the retry screen. */
async function loadBatch(mode: QuizMode, levelId: number, fallbackCategoryIds: number[]): Promise<Batch> {
  try {
    return await loadBatchUnsafe(mode, levelId, fallbackCategoryIds);
  } catch {
    return { status: "unavailable" };
  }
}

// The first-draw promises this page has already played. Back/forward can hand the same
// resolved promise to a fresh mount, which would replay the same ten questions.
const consumedInitials = new WeakSet<Promise<QuestionsResult>>();

/** With the category fallback for random mode when the level endpoint fails. */
async function loadBatchUnsafe(mode: QuizMode, levelId: number, fallbackCategoryIds: number[]): Promise<Batch> {
  if (mode.kind === "question") {
    return batchFromResult(mode, await fetchQuestionById(mode.questionId));
  }
  if (mode.kind === "category") {
    return batchFromResult(mode, await fetchQuestions(levelId, mode.categoryId, QUESTION_COUNT));
  }

  const levelBatch = batchFromResult(mode, await fetchLevelQuestions(levelId, QUESTION_COUNT));
  if (levelBatch.status === "ok") return levelBatch;

  const picked = shuffle(fallbackCategoryIds).slice(0, FALLBACK_CATEGORY_ATTEMPTS);
  const settled = await Promise.allSettled(
    picked.map((categoryId) => fetchQuestions(levelId, categoryId, QUESTIONS_PER_FALLBACK_CATEGORY)),
  );
  const questions = settled.flatMap((outcome) =>
    outcome.status === "fulfilled" && outcome.value.status === "ok" ? outcome.value.questions : [],
  );
  const items = shuffle(flattenQuestions(questions)).slice(0, QUESTION_COUNT);
  return items.length > 0 ? { status: "ok", items } : { status: "unavailable" };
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

// In these categories the test has learners hear the conversation, not read it.
const LISTENING = /課題理解|ポイント理解|概要理解/;

// A memo the learner fills in (【メモ】 to the end) is read on the page, not heard,
// so it stays visible while the script above it is hidden.
function memoOf(text: string | null): string | null {
  const start = text?.indexOf("【メモ】") ?? -1;
  return text && start >= 0 ? text.slice(start) : null;
}

function resultMessage(correct: number, total: number): string {
  if (total > 0 && correct === total) return "パーフェクト！";
  const rate = total > 0 ? correct / total : 0;
  if (rate >= 0.8) return "すばらしい！";
  if (rate >= 0.5) return "いい調子！";
  return "つぎはもっといける！";
}

type VoteState = { key: string; vote: "good" | "bad"; status: "pending" | "ok" | "rejected" | "error" };
type ReportStatus = "pending" | "done" | "already" | "auth" | "rejected" | "error";

interface PendingBatch {
  done: boolean;
  promise: Promise<Batch>;
}

function QuizContent({
  levelSlug,
  mode,
  fallbackCategoryIds,
  initial,
}: {
  levelSlug: LevelSlug;
  mode: QuizMode;
  fallbackCategoryIds: number[];
  initial: Promise<QuestionsResult>;
}) {
  const look = levelBySlug(levelSlug)!;
  const level = look.slug;
  const levelId = look.id;
  const fill = look.fill;

  // The server started the first draw before this page reached the browser.
  const first = use(initial);
  const [boot] = useState(() => {
    const batch: Batch = consumedInitials.has(initial) ? { status: "unavailable" } : batchFromResult(mode, first);
    // A failed first draw is tried again here. A level-wide miss goes on to the category fallback.
    const usable = batch.status === "ok" || (batch.status === "not_found" && mode.kind !== "level");
    return {
      items: batch.status === "ok" ? batch.items : ([] as QuizItem[]),
      failure: batch.status === "ok" ? null : usable ? (batch.status as Failure) : null,
      needsLoad: !usable,
    };
  });

  const [items, setItems] = useState<QuizItem[]>(boot.items);
  const [failure, setFailure] = useState<Failure | null>(boot.failure);
  const [loading, setLoading] = useState(boot.needsLoad);
  // Counts the rounds shown, so focus can move to the question when a new round replaces the last.
  const [round, setRound] = useState(0);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [selected, setSelected] = useState<string | null>(null);
  const [showResult, setShowResult] = useState(false);
  // The question whose hidden script the learner chose to read before answering.
  const [scriptShownFor, setScriptShownFor] = useState<string | null>(null);
  const audioToggle = useRef<(() => void) | null>(null);
  const [results, setResults] = useState<boolean[]>([]);
  // Votes and reports are tied to the question they were made for, so a late answer
  // from the server cannot land on the next question.
  const [voted, setVoted] = useState<VoteState | null>(null);
  const [reported, setReported] = useState<{ questionId: string; status: ReportStatus } | null>(null);

  const nextBatch = useRef<PendingBatch | null>(null);
  const nextButtonRef = useRef<HTMLButtonElement>(null);
  const questionRef = useRef<HTMLElement>(null);

  const startBatch = (): PendingBatch => {
    const entry: PendingBatch = { done: false, promise: Promise.resolve({ status: "unavailable" }) };
    entry.promise = loadBatch(mode, levelId, fallbackCategoryIds).then((batch) => {
      entry.done = true;
      return batch;
    });
    return entry;
  };

  const showBatch = (batch: Batch) => {
    if (batch.status === "ok") {
      setItems(batch.items);
      setFailure(null);
      if (mode.kind === "category") {
        rememberLastPlayed({
          level,
          categoryId: mode.categoryId,
          categoryName: batch.items[0].question.category_name,
        });
      }
    } else {
      setItems([]);
      setFailure(batch.status);
    }
    setCurrentIdx(0);
    setSelected(null);
    setShowResult(false);
    setResults([]);
    setVoted(null);
    setReported(null);
    setRound((count) => count + 1);
    setLoading(false);
  };

  // The next round, from the draw started near the end of this one when there is one.
  const loadMore = async () => {
    const pending = nextBatch.current;
    nextBatch.current = null;
    let batch: Batch;
    if (pending) {
      if (!pending.done) setLoading(true);
      batch = await pending.promise;
      if (batch.status !== "ok") {
        setLoading(true);
        batch = await loadBatch(mode, levelId, fallbackCategoryIds);
      }
    } else {
      setLoading(true);
      batch = await loadBatch(mode, levelId, fallbackCategoryIds);
    }
    showBatch(batch);
  };

  const loadFirst = useEffectEvent(() => {
    void loadBatch(mode, levelId, fallbackCategoryIds).then(showBatch);
  });

  useEffect(() => {
    consumedInitials.add(initial);
    if (mode.kind === "level") {
      rememberLastPlayed({ level });
    } else if (mode.kind === "category" && boot.items.length > 0) {
      rememberLastPlayed({ level, categoryId: mode.categoryId, categoryName: boot.items[0].question.category_name });
    }
    if (boot.needsLoad) queueMicrotask(loadFirst);
  }, [mode, level, boot, initial]);

  const startPrefetch = useEffectEvent(() => {
    nextBatch.current = startBatch();
  });
  useEffect(() => {
    if (mode.kind === "question" || loading || items.length === 0 || nextBatch.current) return;
    if (items.length - currentIdx <= PREFETCH_WHEN_REMAINING) startPrefetch();
  }, [mode.kind, loading, items.length, currentIdx]);

  const current = items[currentIdx];
  const question = current?.question;
  const subQuestion = current?.subQuestion;
  const finished = !loading && items.length > 0 && !current;
  const answeredCorrectly = showResult && !!subQuestion && selected === subQuestion.answer;

  // After answering, focus moves to つぎへ; on advancing, to the new question.
  useEffect(() => {
    if (showResult) nextButtonRef.current?.focus({ preventScroll: true });
  }, [showResult]);
  useEffect(() => {
    if (currentIdx > 0 || round > 0) questionRef.current?.focus({ preventScroll: true });
  }, [currentIdx, round]);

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
    setCurrentIdx((index) => index + 1);
    window.scrollTo({ top: 0 });
  };

  // 1-4 choose an option, Enter moves on: the whole round works from the keyboard.
  // Keys typed into a field, and Enter on a focused button or link, belong to that control.
  const onKeyDown = useEffectEvent((event: KeyboardEvent) => {
    if (loading || !subQuestion || event.metaKey || event.ctrlKey || event.altKey) return;
    const target = event.target instanceof Element ? event.target : null;
    if (target?.closest("input, select, textarea")) return;
    if ((event.key === "p" || event.key === "P") && audioToggle.current) {
      event.preventDefault();
      audioToggle.current();
      return;
    }
    if (!showResult && subQuestion.select_answer.some((option) => option.key === event.key)) {
      handleSelect(event.key);
    } else if (showResult && event.key === "Enter") {
      if (target?.closest("button, a")) return;
      event.preventDefault();
      handleNext();
    }
  });
  useEffect(() => {
    const listener = (event: KeyboardEvent) => onKeyDown(event);
    window.addEventListener("keydown", listener);
    return () => window.removeEventListener("keydown", listener);
  }, []);

  if (loading) return <QuizLoading />;

  if (items.length === 0) {
    const notFound = failure === "not_found";
    return (
      <main className="mx-auto flex min-h-[70vh] max-w-md flex-col items-center justify-center px-4 text-center">
        <div className="card-pop w-full p-8">
          <h1 className="font-display text-xl font-bold">
            {notFound
              ? mode.kind === "question"
                ? "この問題は見つかりませんでした"
                : "このカテゴリは見つかりませんでした"
              : "問題をとってこられませんでした"}
          </h1>
          <p className="mt-3 text-sm text-ink-soft">
            {notFound
              ? "リンクが古いか、問題が入れかわったのかもしれません。"
              : "通信のぐあいかもしれません。もう一度ためしてみてください。"}
          </p>
          <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:justify-center">
            {!notFound && (
              <button type="button" onClick={loadMore} className={`btn-pop px-5 py-3 ${fill}`}>
                もう一度
              </button>
            )}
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
            {mode.kind === "question" ? (
              <Link href={`/${level}/quiz`} className={`btn-pop px-6 py-4 text-lg ${fill}`}>
                ランダムで10問
              </Link>
            ) : (
              <button type="button" onClick={loadMore} className={`btn-pop px-6 py-4 text-lg ${fill}`}>
                もう10問
              </button>
            )}
            <Link href={`/${level}`} className="btn-pop bg-card px-6 py-3">
              カテゴリをえらぶ
            </Link>
          </div>
        </div>
      </main>
    );
  }

  const voteKey = `${question.id}:${subQuestion.id}`;
  const voteState = voted?.key === voteKey ? voted : null;
  const reportStatus = reported?.questionId === question.id ? reported.status : null;

  const handleVote = async (vote: "good" | "bad") => {
    if (voteState && voteState.status !== "error") return;
    setVoted({ key: voteKey, vote, status: "pending" });
    const outcome = await submitVote(vote, question.id, String(subQuestion.id));
    setVoted((previous) =>
      previous?.key === voteKey && previous.vote === vote ? { key: voteKey, vote, status: outcome } : previous,
    );
  };

  const handleReport = async () => {
    const questionId = question.id;
    if (reportStatus === "pending") return;
    setReported({ questionId, status: "pending" });
    const result = await reportQuestion(questionId);
    const status: ReportStatus = result === "ok" ? "done" : result;
    setReported((previous) => (previous?.questionId === questionId ? { questionId, status } : previous));
  };

  const feedbackMessage =
    reportStatus === "done"
      ? "報告しました。ありがとう！"
      : reportStatus === "already"
        ? "この問題は報告ずみです"
        : reportStatus === "auth"
          ? "報告にはログインが必要です"
          : reportStatus === "rejected"
            ? "この問題は報告できません"
            : reportStatus === "error"
              ? "報告できませんでした"
              : voteState?.status === "ok"
                ? "ありがとう！"
                : voteState?.status === "rejected"
                  ? "この問題には投票できません"
                  : voteState?.status === "error"
                    ? "送れませんでした。もう一度ためしてください"
                    : "";
  const resultText = showResult ? (answeredCorrectly ? "せいかい！" : `ざんねん、正解は ${subQuestion.answer}`) : "";
  const voteLocked =
    voteState?.status === "pending" || voteState?.status === "ok" || voteState?.status === "rejected";

  const quizLabel = mode.kind === "level" ? "ランダム" : shortCategoryName(question.category_name);
  const itemKey = `${question.id}-${subQuestion.id}`;
  const audio = question.audio || null;
  const hasScript = !!question.prerequisites || !!subQuestion.prerequisites;
  // With audio, a listening question is heard first; its script appears after answering.
  const scriptHidden =
    !!audio && LISTENING.test(question.category_name) && hasScript && !showResult && scriptShownFor !== itemKey;
  const isLast = currentIdx + 1 >= items.length;

  return (
    <main className={`mx-auto max-w-2xl px-4 pt-2 ${showResult ? "pb-40" : "pb-16"}`}>
      {/* Always mounted, so a change in its text is announced. */}
      <p role="status" className="sr-only">
        {resultText}
      </p>
      <p role="status" className="sr-only">
        {feedbackMessage}
      </p>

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

      <section
        key={`${question.id}-${subQuestion.id}`}
        ref={questionRef}
        tabIndex={-1}
        aria-label={`${currentIdx + 1}問目`}
        className="card-pop mb-5 animate-pop-in p-5 focus:outline-none"
      >
        <p className="mb-3 inline-block rounded-full border-2 border-ink px-3 py-0.5 text-xs font-bold">
          {look.name} {quizLabel}
        </p>
        <p className="mb-4 whitespace-pre-wrap text-sm text-ink-soft">
          <MarkedText text={question.sentence} />
        </p>
        {audio && <ListeningAudio key={itemKey} src={audio} toggleRef={audioToggle} />}
        {scriptHidden && (
          <button
            type="button"
            onClick={() => setScriptShownFor(itemKey)}
            className="mb-4 w-full rounded-2xl border-2 border-dashed border-ink-soft bg-paper p-3 text-sm font-bold text-ink-soft"
          >
            スクリプトを見る（答えたあとにも表示されます）
          </button>
        )}
        {scriptHidden && memoOf(question.prerequisites) && (
          <div className="mb-4 whitespace-pre-wrap rounded-2xl bg-paper p-4 text-[15px] leading-8">
            <MarkedText text={memoOf(question.prerequisites)!} />
          </div>
        )}
        {!scriptHidden && question.prerequisites && (
          <div className="mb-4 whitespace-pre-wrap rounded-2xl bg-paper p-4 text-[15px] leading-8">
            <MarkedText text={question.prerequisites} />
          </div>
        )}
        {!scriptHidden && subQuestion.prerequisites && subQuestion.prerequisites !== question.prerequisites && (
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
            disabled={voteLocked}
            className={`underline-offset-4 hover:underline ${voteState?.vote === "good" && voteLocked ? "font-bold text-ink" : ""}`}
          >
            よかった
          </button>
          <button
            type="button"
            onClick={() => handleVote("bad")}
            disabled={voteLocked}
            className={`underline-offset-4 hover:underline ${voteState?.vote === "bad" && voteLocked ? "font-bold text-ink" : ""}`}
          >
            いまいち
          </button>
          {(reportStatus === null || reportStatus === "pending" || reportStatus === "error") && (
            <button
              type="button"
              onClick={handleReport}
              disabled={reportStatus === "pending"}
              className="underline-offset-4 hover:underline disabled:opacity-60"
            >
              まちがいを報告
            </button>
          )}
          <span aria-hidden="true">{feedbackMessage}</span>
        </div>
      )}

      {showResult && (
        <div
          className={`fixed inset-x-0 bottom-0 z-10 border-t-2 border-ink pb-[env(safe-area-inset-bottom)] ${
            answeredCorrectly ? "bg-ok-soft" : "bg-no-soft"
          }`}
        >
          <div className="mx-auto flex max-w-2xl items-center justify-between gap-4 px-4 py-4">
            <p className="font-display text-xl font-bold" aria-hidden="true">
              {resultText}
            </p>
            <button
              ref={nextButtonRef}
              type="button"
              onClick={handleNext}
              className={`btn-pop shrink-0 px-6 py-3 text-lg ${fill}`}
            >
              {isLast ? "結果を見る" : "つぎへ"}
              <ArrowRightIcon />
            </button>
          </div>
        </div>
      )}
    </main>
  );
}

export default function QuizClient(props: {
  levelSlug: LevelSlug;
  mode: QuizMode;
  fallbackCategoryIds: number[];
  /** The first draw, started on the server. It never rejects; a failure is a status. */
  initial: Promise<QuestionsResult>;
}) {
  return (
    <Suspense fallback={<QuizLoading />}>
      <QuizContent {...props} />
    </Suspense>
  );
}
