import type { MetadataRoute } from "next";
import { fetchMetaForPrerender } from "@/lib/api";
import { LEVELS } from "@/lib/levels";

// Rebuilt hourly, like the meta it is made from, instead of freezing at deploy time.
export const revalidate = 3600;

const baseUrl = "https://jlpt.howlrs.net";

// lastModified is left out: a date nobody keeps true teaches crawlers to ignore the field.
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const staticPages: MetadataRoute.Sitemap = [
    { url: baseUrl, changeFrequency: "weekly", priority: 1.0 },
    { url: `${baseUrl}/about`, changeFrequency: "monthly", priority: 0.5 },
    { url: `${baseUrl}/terms`, changeFrequency: "monthly", priority: 0.3 },
    { url: `${baseUrl}/privacy`, changeFrequency: "monthly", priority: 0.3 },
  ];

  const levelPages: MetadataRoute.Sitemap = LEVELS.flatMap((level) => [
    { url: `${baseUrl}/${level.slug}`, changeFrequency: "weekly" as const, priority: 0.8 },
    { url: `${baseUrl}/${level.slug}/quiz`, changeFrequency: "weekly" as const, priority: 0.7 },
  ]);

  // Quiz URLs for the categories that really have questions; without the meta, only the pages above.
  let quizPages: MetadataRoute.Sitemap = [];
  // Like the pages: null only during the build; a failed regeneration throws and the last sitemap stays.
  const meta = await fetchMetaForPrerender();
  if (meta) {
    quizPages = LEVELS.flatMap((level) =>
      meta.categories
        .filter((category) => category.level_id === level.id && (category.reten ?? 0) > 0)
        .sort((a, b) => a.id - b.id)
        .map((category) => ({
          url: `${baseUrl}/${level.slug}/quiz?category=${category.id}`,
          changeFrequency: "weekly" as const,
          priority: 0.6,
        })),
    );
  }

  return [...staticPages, ...levelPages, ...quizPages];
}
