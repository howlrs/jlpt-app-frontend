import type { Metadata } from "next";
import { Suspense } from "react";
import SuccessClient from "./SuccessClient";

export const metadata: Metadata = {
  title: "購入の確認",
  robots: { index: false },
};

export default function AdFreeSuccessPage() {
  return (
    <Suspense>
      <SuccessClient />
    </Suspense>
  );
}
