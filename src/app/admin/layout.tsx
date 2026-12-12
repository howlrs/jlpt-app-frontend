"use client";
import { useEffect, useState } from "react";
import { useRouter, usePathname } from "next/navigation";
import { fetchAuthMe, logout } from "@/lib/api";

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const isLoginPage = pathname === "/admin/login";
  // The answer belongs to the page it was asked for. Reading it for the next page would
  // mount that page, unmount it for its own check and mount it again, loading its data twice.
  const [checked, setChecked] = useState<{ pathname: string; allowed: boolean } | null>(null);

  useEffect(() => {
    if (isLoginPage) return;
    let active = true;
    fetchAuthMe().then((user) => {
      if (!active) return;
      const allowed = user?.role === "admin";
      setChecked({ pathname, allowed });
      if (!allowed) router.replace("/admin/login");
    });
    return () => {
      active = false;
      setChecked(null);
    };
  }, [pathname, isLoginPage, router]);

  const handleLogout = async () => {
    await logout();
    router.replace("/admin/login");
  };

  // 認証確認完了まで、またはアクセス拒否時は子コンポーネントを一切レンダリングしない
  const current = checked?.pathname === pathname ? checked : null;
  if (!isLoginPage && !current?.allowed) {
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
