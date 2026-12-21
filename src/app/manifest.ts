import type { MetadataRoute } from "next";
import { fetchQuestionCountLabel } from "@/lib/api";

export const revalidate = 3600;

// The question count comes from the API, so the description cannot drift from what is served.
export default async function manifest(): Promise<MetadataRoute.Manifest> {
  const count = await fetchQuestionCountLabel();
  return {
    name: "JLPT 日本語能力試験 対策学習アプリ",
    short_name: "JLPT学習",
    description: `JLPT N1〜N5の練習問題を${count}無料で学習`,
    start_url: "/",
    display: "standalone",
    background_color: "#fff7e8",
    theme_color: "#ffd447",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
  };
}
