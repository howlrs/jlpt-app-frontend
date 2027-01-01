import Link from "next/link";
import GuideLinks from "@/components/GuideLinks";
import ResumeCard from "@/components/ResumeCard";
import { ArrowRightIcon, PlayIcon } from "@/components/icons";
import { fetchMetaForPrerender, questionCountsByLevel } from "@/lib/api";
import { LEVELS } from "@/lib/levels";

// Question counts come from /api/meta; the set changes only when the backend is redeployed.
export const revalidate = 3600;

export default async function Home() {
  // A failed meta fetch throws during regeneration (the last good page keeps being served),
  // and only the build itself falls back to a page without counts.
  const meta = await fetchMetaForPrerender();
  const levelCounts = meta ? questionCountsByLevel(meta) : {};
  const totalCount = Object.values(levelCounts).reduce((sum, count) => sum + count, 0);

  return (
    <main className="mx-auto max-w-2xl px-4 pb-16 pt-6">
      <section className="mb-8">
        <h1 className="font-display text-4xl font-bold leading-tight sm:text-5xl">
          スキマ時間に、
          <br />
          <span className="rounded-2xl bg-sun px-2">10問</span>だけ。
        </h1>
        <p className="mt-4 text-ink-soft">
          レベルをえらぶと、すぐ日本語クイズがはじまります。
          {totalCount > 0 ? `${totalCount.toLocaleString("ja-JP")}問ぜんぶ無料、` : "ぜんぶ無料、"}
          登録はいりません。
        </p>
      </section>

      <section aria-label="レベルをえらぶ">
        <ul className="grid gap-4">
          {LEVELS.map((level) => {
            const count = levelCounts[level.id];
            return (
              <li key={level.slug} className="card-pop flex items-stretch overflow-hidden">
                <Link
                  href={`/${level.slug}`}
                  className="flex min-w-0 flex-1 items-center gap-4 p-4"
                  aria-label={`${level.name} のカテゴリを見る`}
                >
                  <span
                    className={`flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl border-2 border-ink font-display text-2xl font-bold ${level.fill}`}
                  >
                    {level.name}
                  </span>
                  <span className="min-w-0">
                    <span className="block text-lg font-bold">{level.tagline}</span>
                    <span className="flex items-center gap-1 text-sm text-ink-soft">
                      {count !== undefined ? `${count.toLocaleString("ja-JP")}問` : "カテゴリを見る"}
                      <ArrowRightIcon />
                    </span>
                  </span>
                </Link>
                <Link
                  href={`/${level.slug}/quiz`}
                  className={`flex w-20 shrink-0 flex-col items-center justify-center gap-1 border-l-2 border-ink text-sm font-bold ${level.fill}`}
                  aria-label={`${level.name} をランダムに10問はじめる`}
                >
                  <PlayIcon className="text-2xl" />
                  10問
                </Link>
              </li>
            );
          })}
        </ul>
      </section>

      {/* Below the list on purpose: it appears after hydration, and above the list it pushed the level buttons down. */}
      <ResumeCard />

      <GuideLinks className="mt-12" />

      <footer className="mt-14 text-center text-sm text-ink-soft">
        <p>日本語能力試験（JLPT）対策の非公式アプリです</p>
        <nav aria-label="フッターナビゲーション" className="mt-3 flex flex-wrap justify-center gap-x-5 gap-y-2">
          <Link href="/about" className="underline-offset-4 hover:underline">このアプリについて</Link>
          <Link href="/terms" className="underline-offset-4 hover:underline">利用規約</Link>
          <Link href="/privacy" className="underline-offset-4 hover:underline">プライバシーポリシー</Link>
          <a href="https://github.com/howlrs" className="underline-offset-4 hover:underline" target="_blank" rel="noopener noreferrer">
            @howlrs
          </a>
        </nav>
      </footer>
    </main>
  );
}
