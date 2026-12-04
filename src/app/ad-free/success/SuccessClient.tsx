"use client";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useAuth } from "@/components/AuthProvider";
import { ConfirmResult, confirmAdFree } from "@/lib/api";

type State = "checking" | ConfirmResult;

const MESSAGES: Record<Exclude<State, "checking" | "ad_free">, { title: string; body: string }> = {
  pending: {
    title: "お支払いを待っています",
    body: "お支払いが済みしだい、広告が消えます。コンビニ払いなどでは少し時間がかかります。",
  },
  auth: {
    title: "ログインが切れています",
    body: "購入したアカウントでログインすると、購入を確認できます。",
  },
  forbidden: {
    title: "別のアカウントの購入です",
    body: "購入したアカウントでログインしなおしてください。",
  },
  error: {
    title: "購入を確認できませんでした",
    body: "お支払いが済んでいれば、しばらくすると自動で反映されます。反映されないときはお問い合わせください。",
  },
};

export default function SuccessClient() {
  const router = useRouter();
  const sessionId = useSearchParams().get("session_id");
  const { refresh } = useAuth();
  const [state, setState] = useState<State>("checking");

  const check = useCallback(async () => {
    setState("checking");
    const result = sessionId ? await confirmAdFree(sessionId) : "error";
    // The server has issued a sign-in that carries the purchase; picking it up also
    // remembers "no ads" on this device.
    if (result === "ad_free") await refresh();
    setState(result);
  }, [sessionId, refresh]);

  useEffect(() => {
    queueMicrotask(() => {
      void check();
    });
  }, [check]);

  const goToLogin = () => {
    sessionStorage.setItem("login_redirect", `/ad-free/success?session_id=${encodeURIComponent(sessionId ?? "")}`);
    router.push("/login");
  };

  return (
    <main className="mx-auto flex min-h-[70vh] max-w-md flex-col items-center justify-center px-4 text-center">
      <div className="card-pop w-full animate-pop-in p-8" aria-live="polite">
        {state === "checking" && <p className="font-bold">購入を確認しています…</p>}

        {state === "ad_free" && (
          <>
            <p className="font-display text-2xl font-bold">広告が消えました！</p>
            <p className="mt-3 text-sm text-ink-soft">
              応援ありがとうございます。同じアカウントでログインすれば、ほかの端末でも広告は出ません。
            </p>
            <Link href="/" className="btn-pop mt-6 w-full bg-sun px-6 py-4 text-lg">
              学習にもどる
            </Link>
          </>
        )}

        {state !== "checking" && state !== "ad_free" && (
          <>
            <p className="font-display text-xl font-bold">{MESSAGES[state].title}</p>
            <p className="mt-3 text-sm text-ink-soft">{MESSAGES[state].body}</p>
            <div className="mt-6 flex flex-col gap-3">
              {state === "auth" || state === "forbidden" ? (
                <button type="button" onClick={goToLogin} className="btn-pop bg-sun px-6 py-3">
                  ログインする
                </button>
              ) : (
                <button type="button" onClick={() => void check()} className="btn-pop bg-sun px-6 py-3">
                  もう一度たしかめる
                </button>
              )}
              <Link href="/" className="btn-pop bg-card px-6 py-3">
                学習にもどる
              </Link>
            </div>
          </>
        )}
      </div>
    </main>
  );
}
