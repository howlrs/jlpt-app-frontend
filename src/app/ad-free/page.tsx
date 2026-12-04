import type { Metadata } from "next";
import { Suspense } from "react";
import { ADS_ENABLED } from "@/lib/ads";
import AdFreeClient from "./AdFreeClient";

export const metadata: Metadata = {
  title: "広告を消す",
  description: "JLPT学習の広告を消す買い切りオプション。一度の購入で、ログイン中はずっと広告なしで学習できます。",
  alternates: { canonical: "/ad-free" },
};

export default function AdFreePage() {
  return (
    <Suspense>
      <AdFreeClient adsEnabled={ADS_ENABLED} />
    </Suspense>
  );
}
