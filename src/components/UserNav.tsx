"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuth } from "./AuthProvider";

export default function UserNav() {
  const router = useRouter();
  const { ready, user, signOut } = useAuth();

  const handleLogout = async () => {
    await signOut();
    router.push("/");
  };

  return (
    <header>
      <div className="mx-auto flex h-16 max-w-2xl items-center justify-between px-4">
        <Link href="/" className="flex items-center gap-1.5 font-display text-xl font-bold text-ink">
          <span className="rounded-xl border-2 border-ink bg-sun px-2 py-0.5 leading-tight shadow-pop-sm">JLPT</span>
          <span>学習</span>
        </Link>
        {ready && (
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
