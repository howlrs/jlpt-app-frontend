"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { signin, signup } from "@/lib/api";
import { useAuth } from "@/components/AuthProvider";

export default function LoginPage() {
  const router = useRouter();
  const { signedIn } = useAuth();
  const [tab, setTab] = useState<"login" | "register">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [passwordConfirm, setPasswordConfirm] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      signedIn(await signin(email, password));
      const back = sessionStorage.getItem("login_redirect") || "/";
      sessionStorage.removeItem("login_redirect");
      router.replace(back);
    } catch {
      setError("メールアドレスまたはパスワードが正しくありません");
    } finally {
      setLoading(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    if (password !== passwordConfirm) {
      setError("パスワードが一致しません");
      return;
    }
    if (password.length < 8) {
      setError("パスワードは8文字以上で入力してください");
      return;
    }
    setLoading(true);
    try {
      await signup(email, password);
      signedIn(await signin(email, password));
      const back = sessionStorage.getItem("login_redirect") || "/";
      sessionStorage.removeItem("login_redirect");
      router.replace(back);
    } catch (err) {
      setError(err instanceof Error ? err.message : "登録に失敗しました");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-[70vh] items-center justify-center px-4">
      <div className="card-pop w-full max-w-sm p-8">
        <div className="flex mb-6 border-b border-ink/15">
          <button
            onClick={() => { setTab("login"); setError(""); }}
            className={`flex-1 pb-3 text-center font-medium transition ${
              tab === "login"
                ? "text-ink border-b-4 border-ink"
                : "text-ink-soft hover:text-ink"
            }`}
          >
            ログイン
          </button>
          <button
            onClick={() => { setTab("register"); setError(""); }}
            className={`flex-1 pb-3 text-center font-medium transition ${
              tab === "register"
                ? "text-ink border-b-4 border-ink"
                : "text-ink-soft hover:text-ink"
            }`}
          >
            新規登録
          </button>
        </div>

        {tab === "login" ? (
          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <label className="block text-sm text-ink-soft mb-1">メールアドレス</label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                className="w-full rounded-xl border-2 border-ink bg-card px-3 py-2.5"
              />
            </div>
            <div>
              <label className="block text-sm text-ink-soft mb-1">パスワード</label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                className="w-full rounded-xl border-2 border-ink bg-card px-3 py-2.5"
              />
            </div>
            {error && <p className="text-sm text-red-600">{error}</p>}
            <button
              type="submit"
              disabled={loading}
              className="btn-pop w-full bg-sun py-3 disabled:opacity-50"
            >
              {loading ? "ログイン中..." : "ログイン"}
            </button>
          </form>
        ) : (
          <form onSubmit={handleRegister} className="space-y-4">
            <div>
              <label className="block text-sm text-ink-soft mb-1">メールアドレス</label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                className="w-full rounded-xl border-2 border-ink bg-card px-3 py-2.5"
              />
            </div>
            <div>
              <label className="block text-sm text-ink-soft mb-1">パスワード</label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                minLength={8}
                className="w-full rounded-xl border-2 border-ink bg-card px-3 py-2.5"
              />
            </div>
            <div>
              <label className="block text-sm text-ink-soft mb-1">パスワード確認</label>
              <input
                type="password"
                value={passwordConfirm}
                onChange={(e) => setPasswordConfirm(e.target.value)}
                required
                minLength={8}
                className="w-full rounded-xl border-2 border-ink bg-card px-3 py-2.5"
              />
            </div>
            {error && <p className="text-sm text-red-600">{error}</p>}
            <button
              type="submit"
              disabled={loading}
              className="btn-pop w-full bg-sun py-3 disabled:opacity-50"
            >
              {loading ? "登録中..." : "新規登録"}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
