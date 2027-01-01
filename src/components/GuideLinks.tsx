// Reading articles on howlrs.net (Japanese only). Shown on the list pages, never during a quiz.
const ALL_LEVELS = ["n1", "n2", "n3", "n4", "n5"];

// `levels` follows the scope each article states in its title.
const GUIDES = [
  { slug: "jlpt-level-guide", label: "N5〜N1の違いと、級ごとの学び方", levels: ALL_LEVELS },
  { slug: "jlpt-practice-questions", label: "練習問題を点につなげる使い方", levels: ALL_LEVELS },
  { slug: "jlpt-reading-time", label: "読解で時間が足りないとき（N1〜N3）", levels: ["n1", "n2", "n3"] },
  { slug: "jlpt-similar-words", label: "似た言葉の見分け方（N2・N1）", levels: ["n1", "n2"] },
];

export default function GuideLinks({ level, className = "" }: { level?: string; className?: string }) {
  const guides = level ? GUIDES.filter((guide) => guide.levels.includes(level)) : GUIDES;

  return (
    <nav aria-labelledby="guide-links-title" className={className}>
      <h2 id="guide-links-title" className="mb-2 font-display text-lg font-bold">
        JLPTの読みもの
      </h2>
      <ul className="text-sm">
        {guides.map((guide) => (
          <li key={guide.slug}>
            <a href={`https://howlrs.net/articles/${guide.slug}`} className="inline-block py-1.5 underline underline-offset-4">
              {guide.label}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}
