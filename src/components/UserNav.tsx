"use client";
import { useState, useEffect, useSyncExternalStore } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AuthUser, fetchAuthMe, logout, onAuthChange } from "@/lib/api";

const AUTH_CACHE_KEY = "auth_user";

const subscribeNothing = () => () => {};

// sessionStorage キャッシュで再訪問時の表示のちらつきを減らす
function readCachedEmail(): string | null {
  try {
    const cached = window.sessionStorage.getItem(AUTH_CACHE_KEY);
    const parsed = cached ? JSON.parse(cached) : null;
    return parsed && typeof parsed.email === "string" && parsed.email ? parsed.email : null;
  } catch {
    return null;
  }
}

function cacheUser(user: { email: string } | null) {
  try {
    if (user) window.sessionStorage.setItem(AUTH_CACHE_KEY, JSON.stringify(user));
    else window.sessionStorage.removeItem(AUTH_CACHE_KEY);
  } catch {
    // Storage may be unavailable; the header just looks up the session again next time.
  }
}

export default function UserNav() {
  const router = useRouter();
  // False on the server and during hydration, true afterwards, without an effect.
  const mounted = useSyncExternalStore(subscribeNothing, () => true, () => false);
  const cachedEmail = useSyncExternalStore(subscribeNothing, readCachedEmail, () => null);
  // What the server last said. Until it says something, the cached email stands.
  const [reported, setReported] = useState<{ email: string } | null | undefined>(undefined);
  const user = reported === undefined ? (cachedEmail ? { email: cachedEmail } : null) : reported;

  useEffect(() => {
    const show = (u: AuthUser | null) => {
      const userData = u ? { email: u.email } : null;
      setReported(userData);
      cacheUser(userData);
    };
    // Only a 401/403 means signed out. If the lookup itself failed, keep what is shown.
    fetchAuthMe().then(show, () => {});
    return onAuthChange(show);
  }, []);

  const handleLogout = async () => {
    await logout();
    router.push("/");
  };

  return (
    <header>
      <div className="mx-auto flex h-16 max-w-2xl items-center justify-between px-4">
        <Link href="/" className="flex items-center gap-1.5 font-display text-xl font-bold text-ink">
          <span className="rounded-xl border-2 border-ink bg-sun px-2 py-0.5 leading-tight shadow-pop-sm">JLPT</span>
          <span>学習</span>
        </Link>
        {mounted && (
          <nav aria-label="ユーザーメニュー" className="flex items-center gap-4 text-sm">
            {user ? (
              <>
                <Link href="/mypage/history" className="font-bold text-ink underline-offset-4 hover:underline">
                  マイページ
                </Link>
                <button onClick={handleLogout} className="text-ink-soft underline-offset-4 hover:underline">
                  ログアウト
                </button>
              </>
            ) : (
              <Link href="/login" className="font-bold text-ink underline-offset-4 hover:underline">
                ログイン
              </Link>
            )}
          </nav>
        )}
      </div>
    </header>
  );
}
