"use client";
import { useState, useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AuthUser, fetchAuthMe, logout, onAuthChange } from "@/lib/api";

export default function UserNav() {
  const router = useRouter();
  const [user, setUser] = useState<{ email: string } | null>(null);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);

    // sessionStorage キャッシュで再訪問時のAPIコール削減
    const cached = sessionStorage.getItem("auth_user");
    if (cached) {
      try {
        const parsed = JSON.parse(cached);
        if (parsed && parsed.email) {
          setUser(parsed);
        }
      } catch {
        // ignore
      }
    }

    const show = (u: AuthUser | null) => {
      if (u) {
        const userData = { email: u.email };
        setUser(userData);
        sessionStorage.setItem("auth_user", JSON.stringify(userData));
      } else {
        setUser(null);
        sessionStorage.removeItem("auth_user");
      }
    };
    fetchAuthMe().then(show);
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
