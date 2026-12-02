"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useAuth } from "@/components/AuthProvider";
import { CheckIcon } from "@/components/icons";
import { AdFreeOffer, fetchAdFreeOffer, fetchAdFreeStatus, formatPrice, startAdFreeCheckout } from "@/lib/api";
import { PORTAL_PAID_TERMS_URL, PORTAL_TOKUSHOHO_URL } from "@/lib/commerce";

const BENEFITS = [
  "すべてのページから広告が消えます",
  "買い切りです。毎月の料金はかかりません",
  "同じアカウントでログインすれば、ほかの端末でも広告が消えます",
];

const CHECKOUT_ERRORS: Record<string, string> = {
  auth: "ログインが切れています。もう一度ログインしてください。",
  already: "このアカウントは購入ずみです。",
  unavailable: "いまは購入を受け付けていません。時間をおいてお試しください。",
  error: "決済画面を開けませんでした。時間をおいてお試しください。",
};

export default function AdFreeClient({ adsEnabled }: { adsEnabled: boolean }) {
  const router = useRouter();
  const canceled = useSearchParams().get("canceled") === "1";
  const { ready, user, adFree, refresh } = useAuth();
  const [offer, setOffer] = useState<AdFreeOffer | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    fetchAdFreeOffer().then((result) => {
      if (active) setOffer(result);
    });
    return () => {
      active = false;
    };
  }, []);

  // Bought on another device while this sign-in was already issued: pick it up here.
  const userId = user?.user_id;
  const userAdFree = user?.ad_free === true;
  useEffect(() => {
    if (!userId || userAdFree) return;
    fetchAdFreeStatus().then((bought) => {
      if (bought) void refresh();
    });
  }, [userId, userAdFree, refresh]);

  const price = offer?.available && offer.amount !== undefined && offer.currency
    ? formatPrice(offer.amount, offer.currency)
    : null;
  const purchasable = adsEnabled && price !== null;

  const goToLogin = () => {
    sessionStorage.setItem("login_redirect", "/ad-free");
    router.push("/login");
  };

  const buy = async () => {
    setBusy(true);
    setError("");
    const result = await startAdFreeCheckout();
    if (result.status === "redirect") {
      window.location.assign(result.url);
      return;
    }
    if (result.status === "already") void refresh();
    setError(CHECKOUT_ERRORS[result.status]);
    setBusy(false);
  };

  let action: React.ReactNode;
  if (!ready || (offer === null && !adFree)) {
    action = <p className="text-center text-sm text-ink-soft">読みこみ中…</p>;
  } else if (adFree) {
    action = (
      <p className="rounded-2xl border-2 border-ink bg-ok-soft p-4 text-center font-bold [word-break:auto-phrase]">
        広告なしで使えます。応援ありがとうございます！
      </p>
    );
  } else if (!purchasable) {
    action = (
      <p className="text-center text-sm text-ink-soft">
        {adsEnabled ? "いまは購入を受け付けていません。" : "いまは広告を表示していません。"}
      </p>
    );
  } else if (!user) {
    action = (
      <>
        <button type="button" onClick={goToLogin} className="btn-pop w-full bg-sun px-6 py-4 text-lg">
          ログインして購入する
        </button>
        <p className="mt-3 text-center text-sm text-ink-soft">
          購入はアカウントにひもづきます。アカウントがなければ、ログイン画面から無料で作れます。
        </p>
      </>
    );
  } else {
    action = (
      <>
        <button type="button" onClick={buy} disabled={busy} className="btn-pop w-full bg-sun px-6 py-4 text-lg disabled:opacity-60">
          {busy ? "決済画面をひらいています…" : `${price}で広告を消す`}
        </button>
        <p className="mt-3 text-center text-sm text-ink-soft">{user.email} で購入します</p>
      </>
    );
  }

  return (
    <main className="mx-auto max-w-md px-4 pb-16 pt-6">
      <h1 className="font-display text-3xl font-bold">広告を消す</h1>
      <p className="mt-2 text-ink-soft">
        練習問題はこれからもぜんぶ無料です。広告なしで集中したい方は、買い切りで広告を消せます。
      </p>

      {canceled && !adFree && (
        <p role="status" className="mt-5 rounded-2xl border-2 border-ink bg-card p-3 text-sm">
          購入をキャンセルしました。料金はかかっていません。
        </p>
      )}

      <section className="card-pop mt-6 p-6">
        {price && (
          <p className="mb-4 text-center">
            <span className="font-display text-4xl font-bold">{price}</span>
            <span className="ml-1 text-sm text-ink-soft">（税込・買い切り）</span>
          </p>
        )}
        <ul className="mb-6 grid gap-2">
          {BENEFITS.map((benefit) => (
            <li key={benefit} className="flex items-start gap-2">
              <span className="mt-1 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 border-ink bg-mint text-xs">
                <CheckIcon />
              </span>
              {benefit}
            </li>
          ))}
        </ul>
        {action}
        {error && (
          <p role="alert" className="mt-3 text-center text-sm font-bold text-red-700">
            {error}
          </p>
        )}
      </section>

      <p className="mt-6 text-xs leading-6 text-ink-soft">
        お支払いは Stripe の決済画面で行います。カード番号などはこのアプリに届かず、保存もしません。
        ご都合による返金はお受けしていません（二重決済や不具合で使えない場合は返金します）。
      </p>
      <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-ink-soft">
        <a href={PORTAL_TOKUSHOHO_URL} className="font-bold underline underline-offset-4" target="_blank" rel="noopener noreferrer">
          特定商取引法に基づく表記
        </a>
        <a href={PORTAL_PAID_TERMS_URL} className="font-bold underline underline-offset-4" target="_blank" rel="noopener noreferrer">
          有料サービス利用規約
        </a>
        <Link href="/terms" className="font-bold underline underline-offset-4">
          利用規約
        </Link>
      </p>
    </main>
  );
}
