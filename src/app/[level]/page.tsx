import Link from "next/link";
import { Metadata } from "next";
import { notFound } from "next/navigation";
import CategoryList from "./CategoryList";
import GuideLinks from "@/components/GuideLinks";
import { Category, fetchMetaForPrerender } from "@/lib/api";
import { ArrowLeftIcon, PlayIcon } from "@/components/icons";
import { levelBySlug } from "@/lib/levels";

const levelInfo: Record<string, { id: number; name: string; description: string; vocab: string; kanji: string }> = {
  n1: { id: 1, name: "N1", description: "幅広い場面で使われる高度な日本語を理解できる", vocab: "約10,000語", kanji: "約2,000字" },
  n2: { id: 2, name: "N2", description: "日常的な場面で使われる日本語をある程度理解できる", vocab: "約6,000語", kanji: "約1,000字" },
  n3: { id: 3, name: "N3", description: "日常的な場面で使われる日本語をある程度理解できる", vocab: "約3,000語", kanji: "約650字" },
  n4: { id: 4, name: "N4", description: "基本的な日本語を理解できる", vocab: "約1,500語", kanji: "約300字" },
  n5: { id: 5, name: "N5", description: "基本的な日本語をある程度理解できる", vocab: "約800語", kanji: "約100字" },
};

export function generateStaticParams() {
  return Object.keys(levelInfo).map((level) => ({ level }));
}

export async function generateMetadata({ params }: { params: Promise<{ level: string }> }): Promise<Metadata> {
  const { level } = await params;
  const info = levelInfo[level];
  if (!info) return {};
  return {
    title: `JLPT ${info.name} 練習問題 - 無料で${info.name}対策`,
    description: `JLPT ${info.name}レベルの練習問題を無料で学習。${info.description}。語彙${info.vocab}、漢字${info.kanji}。`,
    alternates: {
      canonical: `/${level}`,
    },
    openGraph: {
      title: `JLPT ${info.name} 練習問題`,
      description: `${info.name}レベルの練習問題を無料で学習。${info.description}。`,
      images: [`/${level}/opengraph-image`],
    },
  };
}

export default async function LevelPage({ params }: { params: Promise<{ level: string }> }) {
  const { level } = await params;
  const info = levelInfo[level];
  const look = levelBySlug(level);
  if (!info || !look) notFound();

  // If the backend is down while this page regenerates, the render fails and the last good
  // page keeps being served; only `next build` falls back to the empty list with a retry note.
  const meta = await fetchMetaForPrerender();
  const categories: Category[] = (meta?.categories ?? []).filter((c) => c.level_id === info.id && (c.reten ?? 0) > 0);
  const total = categories.reduce((sum, category) => sum + (category.reten ?? 0), 0);

  return (
    <main className="mx-auto max-w-2xl px-4 pb-16 pt-2">
      <Link href="/" className="mb-6 inline-flex items-center gap-1 text-sm font-bold underline-offset-4 hover:underline">
        <ArrowLeftIcon />
        レベルをえらびなおす
      </Link>

      <div className="mb-8 flex items-center gap-4">
        <span
          className={`flex h-20 w-20 shrink-0 items-center justify-center rounded-3xl border-2 border-ink font-display text-3xl font-bold shadow-pop ${look.fill}`}
        >
          {info.name}
        </span>
        <div>
          <h1 className="font-display text-2xl font-bold">
            <span className="sr-only">JLPT {info.name} </span>
            {look.tagline}
          </h1>
          <p className="text-sm text-ink-soft">
            {info.description}
            {total > 0 ? `（${total.toLocaleString("ja-JP")}問）` : ""}
          </p>
        </div>
      </div>

      <Link href={`/${level}/quiz`} className={`btn-pop mb-10 w-full px-6 py-5 text-xl ${look.fill}`}>
        <PlayIcon />
        ランダムで10問
      </Link>

      <h2 className="mb-4 font-display text-xl font-bold">カテゴリをえらんで10問</h2>
      <CategoryList levelSlug={level} categories={categories} />

      <p className="mt-10 text-sm text-ink-soft">
        {info.name}の目安：語彙 {info.vocab}、漢字 {info.kanji}
      </p>

      <GuideLinks level={level} className="mt-10" />
    </main>
  );
}
