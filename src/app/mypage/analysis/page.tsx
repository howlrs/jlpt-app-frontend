"use client";
import { useState, useEffect } from "react";
import LoadFailure from "@/components/LoadFailure";
import { fetchUserStats, isAuthError } from "@/lib/api";

interface CategoryStat {
  category_name: string;
  total: number;
  correct: number;
  accuracy: number;
}

interface LevelStat {
  level_name: string;
  total: number;
  correct: number;
  accuracy: number;
  categories: CategoryStat[];
}

interface UserStats {
  overall_accuracy: number;
  total_answers: number;
  total_correct: number;
  levels: LevelStat[];
}

type StatsState =
  | { status: "loading" }
  | { status: "ready"; stats: UserStats }
  | { status: "auth" }
  | { status: "error" };

// Colour, bar and label all follow the number the learner sees.
const PASS_PERCENT = 70;

export default function AnalysisPage() {
  const [state, setState] = useState<StatsState>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    fetchUserStats()
      .then((data) => {
        if (active) setState({ status: "ready", stats: data });
      })
      .catch((error) => {
        if (active) setState({ status: isAuthError(error) ? "auth" : "error" });
      });
    return () => {
      active = false;
    };
  }, [attempt]);

  const retry = () => {
    setState({ status: "loading" });
    setAttempt((count) => count + 1);
  };

  if (state.status === "loading") return <div className="text-center py-12 text-ink-soft">読み込み中...</div>;

  if (state.status === "auth" || state.status === "error") {
    return <LoadFailure kind={state.status} redirectTo="/mypage/analysis" onRetry={retry} />;
  }

  const stats = state.stats;
  if (!stats || !stats.total_answers) {
    return (
      <div className="text-center py-12 text-ink-soft">
        <p className="text-lg mb-2">データがありません</p>
        <p className="text-sm">クイズに回答すると、分析結果が表示されます</p>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <div className="bg-card rounded-xl border border-ink/15 p-8 text-center">
        <p className="text-sm text-ink-soft mb-2">全体正答率</p>
        <p className={`text-6xl font-bold ${Math.round(stats.overall_accuracy) >= PASS_PERCENT ? "text-ink" : "text-red-500"}`}>
          {Math.round(stats.overall_accuracy)}%
        </p>
        <p className="text-sm text-ink-soft mt-2">
          {stats.total_correct} / {stats.total_answers} 問正解
        </p>
      </div>

      {stats.levels.map((level) => (
        <div key={level.level_name} className="bg-card rounded-xl border border-ink/15 p-6">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-lg font-bold text-ink">{level.level_name}</h3>
            <span className={`text-sm font-medium ${Math.round(level.accuracy) >= PASS_PERCENT ? "text-green-600" : "text-red-500"}`}>
              {Math.round(level.accuracy)}% ({level.correct}/{level.total})
            </span>
          </div>
          <div className="w-full bg-ink/10 rounded-full h-3 mb-4">
            <div
              className={`h-3 rounded-full transition-all ${Math.round(level.accuracy) >= PASS_PERCENT ? "bg-sky" : "bg-berry"}`}
              style={{ width: `${Math.min(Math.round(level.accuracy), 100)}%` }}
            />
          </div>

          {level.categories.length > 0 && (
            <div className="space-y-2">
              {level.categories.map((cat) => (
                <div key={cat.category_name} className="flex items-center gap-3">
                  <span className="text-sm text-ink w-40 truncate">{cat.category_name}</span>
                  <div className="flex-1 bg-ink/5 rounded-full h-2">
                    <div
                      className={`h-2 rounded-full ${Math.round(cat.accuracy) >= PASS_PERCENT ? "bg-mint" : "bg-berry"}`}
                      style={{ width: `${Math.min(Math.round(cat.accuracy), 100)}%` }}
                    />
                  </div>
                  <span className={`text-xs w-20 text-right ${Math.round(cat.accuracy) < PASS_PERCENT ? "text-red-500 font-medium" : "text-ink-soft"}`}>
                    {Math.round(cat.accuracy)}% ({cat.correct}/{cat.total})
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      ))}
    </div>
  );
}
