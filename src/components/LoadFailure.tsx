"use client";
import Link from "next/link";

/** Why a signed-in page could not load: signed out, or a problem on the way. Never the "empty" state. */
export default function LoadFailure({
  kind,
  redirectTo,
  onRetry,
}: {
  kind: "auth" | "error";
  /** Where to come back to after signing in. */
  redirectTo: string;
  onRetry: () => void;
}) {
  if (kind === "auth") {
    return (
      <div className="text-center py-12 text-ink-soft">
        <p className="text-lg mb-2">ログインが必要です</p>
        <p className="text-sm mb-4">ログインすると、学習の記録が表示されます</p>
        <Link
          href="/login"
          onClick={() => {
            try {
              sessionStorage.setItem("login_redirect", redirectTo);
            } catch {
              // Without storage the login page sends the learner to the home page.
            }
          }}
          className="btn-pop inline-flex bg-sun px-5 py-2.5"
        >
          ログインする
        </Link>
      </div>
    );
  }
  return (
    <div className="text-center py-12 text-ink-soft">
      <p className="text-lg mb-2">読み込めませんでした</p>
      <p className="text-sm mb-4">通信のぐあいかもしれません。もう一度ためしてください</p>
      <button type="button" onClick={onRetry} className="btn-pop bg-card px-5 py-2.5">
        もう一度
      </button>
    </div>
  );
}
