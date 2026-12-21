"use client";
import { useEffect, useState } from "react";
import { useRouter, usePathname } from "next/navigation";
import { currentUser, logout } from "@/lib/api";

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const isLoginPage = pathname === "/admin/login";
  // The answer belongs to the page it was asked for. Reading it for the next page would
  // mount that page, unmount it for its own check and mount it again, loading its data twice.
  const [checked, setChecked] = useState<{ pathname: string; status: "allowed" | "denied" | "error" } | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (isLoginPage) return;
    let active = true;
    // currentUser() reuses the answer signin or the last page already got, so moving
    // between admin pages does not wait for another round trip.
    currentUser().then(
      (user) => {
        if (!active) return;
        const allowed = user?.role === "admin";
        setChecked({ pathname, status: allowed ? "allowed" : "denied" });
        if (!allowed) router.replace("/admin/login");
      },
      () => {
        // The check itself failed (server or network). That is not "signed out".
        if (active) setChecked({ pathname, status: "error" });
      },
    );
    return () => {
      active = false;
      setChecked(null);
    };
  }, [pathname, isLoginPage, router, attempt]);

  const handleLogout = async () => {
    await logout();
    router.replace("/admin/login");
  };

  // 認証確認完了まで、またはアクセス拒否時は子コンポーネントを一切レンダリングしない
  const current = checked?.pathname === pathname ? checked : null;
  if (!isLoginPage && current?.status === "error") {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-3 text-gray-500">
        <p>ログイン状態を確認できませんでした。</p>
        <button
          onClick={() => setAttempt((count) => count + 1)}
          className="px-4 py-2 text-sm bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition"
        >
          もう一度ためす
        </button>
      </div>
    );
  }
  if (!isLoginPage && current?.status !== "allowed") {
    return (
      <div className="min-h-screen flex items-center justify-center text-gray-500">
        {current ? "リダイレクト中..." : "読み込み中..."}
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50">
      {!isLoginPage && (
        <header className="bg-white border-b border-gray-200 px-6 py-3 flex items-center justify-between">
          <h1 className="text-lg font-bold text-gray-800">管理画面</h1>
          <button
            onClick={handleLogout}
            className="px-4 py-2 text-sm text-gray-600 hover:text-red-600 transition"
          >
            ログアウト
          </button>
        </header>
      )}
      {children}
    </div>
  );
}
