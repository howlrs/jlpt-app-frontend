import Link from "next/link";
import { Category } from "@/lib/api";
import { GROUP_ORDER, groupOfCategory, shortCategoryName } from "@/lib/levels";

/** The level's categories as tappable chips, grouped by the part of the test they belong to. */
export default function CategoryList({
  levelSlug,
  categories,
}: {
  levelSlug: string;
  categories: Category[];
}) {
  if (categories.length === 0) {
    return <p className="py-8 text-center text-ink-soft">いまカテゴリを読み込めません。少ししてからもう一度どうぞ。</p>;
  }

  const groups = GROUP_ORDER.map((name) => ({
    name,
    categories: categories
      .filter((category) => groupOfCategory(category.name) === name)
      .sort((a, b) => a.id - b.id),
  })).filter((group) => group.categories.length > 0);

  return (
    <div className="grid gap-6">
      {groups.map((group) => (
        <section key={group.name} aria-label={group.name}>
          <h3 className="mb-3 font-bold">{group.name}</h3>
          <ul className="flex flex-wrap gap-3">
            {group.categories.map((category) => (
              <li key={`${category.level_id}-${category.id}`}>
                <Link
                  href={`/${levelSlug}/quiz?category=${category.id}`}
                  className="btn-pop bg-card px-4 py-2.5 text-sm"
                >
                  {shortCategoryName(category.name)}
                  <span className="font-display font-normal text-ink-soft">{category.reten ?? 0}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
