"use client";
import { useState, useEffect } from "react";
import Link from "next/link";
import LoadFailure from "@/components/LoadFailure";
import { fetchHistory, isAuthError } from "@/lib/api";

interface HistoryItem {
  id: string;
  question_id: string;
  level_name: string;
  level_slug: string;
  category_name: string;
  created_at: string;
}

function shortId(id: string): string {
  return id.slice(0, 8);
}

type HistoryState =
  | { status: "loading" }
  | { status: "ready"; history: HistoryItem[] }
  | { status: "auth" }
  | { status: "error" };

export default function HistoryPage() {
  const [state, setState] = useState<HistoryState>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);
  const [visited, setVisited] = useState<Set<string>>(new Set());

  useEffect(() => {
    let active = true;
    fetchHistory(50)
      .then((data) => {
        if (active) setState({ status: "ready", history: data });
      })
      .catch((error) => {
        if (active) setState({ status: isAuthError(error) ? "auth" : "error" });
      });
    return () => {
      active = false;
    };
  }, [attempt]);

  // Restore visited state from localStorage
  useEffect(() => {
    queueMicrotask(() => {
      try {
        const saved = localStorage.getItem("visited_questions");
        if (saved) setVisited(new Set(JSON.parse(saved)));
      } catch {}
    });
  }, []);

  const retry = () => {
    setState({ status: "loading" });
    setAttempt((count) => count + 1);
  };

  const markVisited = (questionId: string) => {
    setVisited((prev) => {
      const next = new Set(prev);
      next.add(questionId);
      localStorage.setItem("visited_questions", JSON.stringify([...next]));
      return next;
    });
  };

  if (state.status === "loading") return <div className="text-center py-12 text-ink-soft">読み込み中...</div>;

  if (state.status === "auth" || state.status === "error") {
    return <LoadFailure kind={state.status} redirectTo="/mypage/history" onRetry={retry} />;
  }

  const history = state.history;
  if (history.length === 0) {
    return (
      <div className="text-center py-12 text-ink-soft">
        <p className="text-lg mb-2">間違えた問題はありません</p>
        <p className="text-sm">不正解の問題がここに表示されます</p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <h2 className="text-xl font-bold text-ink mb-4">間違えた問題</h2>
      {history.map((item, i) => {
        const isVisited = visited.has(item.question_id);
        return (
          <Link
            key={item.id || i}
            href={`/${item.level_slug}/quiz?question_id=${encodeURIComponent(item.question_id)}`}
            onClick={() => markVisited(item.question_id)}
            className={`block rounded-lg border p-4 transition-colors ${
              isVisited
                ? "bg-paper border-ink/20"
                : "bg-card border-ink hover:bg-sun/30"
            }`}
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className={`text-sm font-medium ${isVisited ? "text-ink-soft" : "text-ink"}`}>
                  {item.level_name}
                </span>
                <span className="text-ink-soft">/</span>
                <span className="text-sm text-ink-soft">
                  {item.category_name}
                </span>
              </div>
              <div className="flex items-center gap-3">
                <code className="text-xs font-mono text-ink-soft">
                  #{shortId(item.question_id)}
                </code>
                <span className="text-xs text-ink-soft">
                  {new Date(item.created_at).toLocaleDateString("ja-JP")}
                </span>
              </div>
            </div>
          </Link>
        );
      })}
    </div>
  );
}
