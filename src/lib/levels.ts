// The five levels, easiest first, with the colour each one wears across the app.
export const LEVELS = [
  { slug: "n5", id: 5, name: "N5", tagline: "はじめの一歩", fill: "bg-mint" },
  { slug: "n4", id: 4, name: "N4", tagline: "きほんをかためる", fill: "bg-sky" },
  { slug: "n3", id: 3, name: "N3", tagline: "ふだんの日本語", fill: "bg-sun" },
  { slug: "n2", id: 2, name: "N2", tagline: "ニュースや仕事の日本語", fill: "bg-tangerine" },
  { slug: "n1", id: 1, name: "N1", tagline: "いちばん手ごわい", fill: "bg-berry" },
] as const;

export type LevelSlug = (typeof LEVELS)[number]["slug"];

export function levelBySlug(slug: string) {
  return LEVELS.find((level) => level.slug === slug);
}

// The four parts of the test, in test order, and the categories that belong to each.
const GROUPS: { name: string; match: (category: string) => boolean }[] = [
  { name: "読解", match: (c) => /内容理解|統合理解|主張理解|情報検索/.test(c) },
  { name: "聴解", match: (c) => /課題理解|ポイント理解|概要理解|発話表現|即時応答/.test(c) },
  { name: "文法", match: (c) => c.includes("文法") },
  { name: "文字・語彙", match: () => true },
];
export const GROUP_ORDER = ["文字・語彙", "文法", "読解", "聴解"] as const;

export function groupOfCategory(categoryName: string): (typeof GROUP_ORDER)[number] {
  return GROUPS.find((group) => group.match(categoryName))!.name as (typeof GROUP_ORDER)[number];
}

// "文の文法1 (文法形式の判断)" reads better as "文法形式の判断".
export function shortCategoryName(categoryName: string): string {
  const described = categoryName.match(/^文の文法\d\s*\((.+)\)$/);
  return described ? described[1] : categoryName;
}

// Where the learner last played, so the home page can offer to pick up there.
export const LAST_PLAYED_KEY = "jlpt:last-played";

export interface LastPlayed {
  level: LevelSlug;
  categoryId?: number;
  categoryName?: string;
}
