# jlpt-app-frontend ドキュメント

## プロジェクト概要

JLPT（日本語能力試験）対策学習アプリのフロントエンド。Next.js 16 (App Router) + Tailwind CSSで構築し、Google Cloud Runでホスティングする。

## ページ一覧

| パス | 説明 | 認証 |
|------|------|------|
| `/` | トップページ（レベル選択） | 不要 |
| `/n1` ~ `/n5` | レベル別ページ（カテゴリ一覧） | 不要 |
| `/n1/quiz?category=N` | クイズページ（投票・回答記録付き） | 不要（回答記録は要認証） |
| `/login` | ユーザーログイン・新規登録 | 不要 |
| `/ad-free` | 広告非表示（買い切り）の購入 | 購入には要ログイン |
| `/ad-free/success` | Stripe から戻った後の購入確認 | Cookie認証 |
| `/ads.txt` | AdSense の販売者確認（AdSense 未設定なら404）。AdSense が読むのは親ドメイン `howlrs.net` の ads.txt（portal が返す）で、これは予備 | 不要 |
| `/mypage/history` | 間違えた問題の履歴 | Cookie認証 |
| `/mypage/analysis` | カテゴリ別正答率の苦手分析 | Cookie認証 |
| `/admin/login` | 管理者ログイン | 不要 |
| `/admin` | 管理者ダッシュボード | Cookie認証 + admin権限 |
| `/admin/votes` | 投票レビュー・一括削除・フィルター | Cookie認証 + admin権限 |
| `/admin/coverage` | ポジショニングマップ・カバレッジヒートマップ | Cookie認証 + admin権限 |

## 認証方式

httpOnly Cookie認証を使用。localStorageは使用しない。

| 項目 | 内容 |
|------|------|
| ログイン | `POST /api/signin` → Cookie自動設定 |
| 認証確認 | `GET /api/auth/me` （Cookie自動送信） |
| ログアウト | `POST /api/auth/logout` → Cookie クリア |
| API呼び出し | `fetch(..., { credentials: "include" })` |
| ナビバー状態 | `fetchAuthMe()` でCookie認証状態を確認 |

**API通信:** Next.js rewrites で `/api/*` をバックエンドにプロキシ。ブラウザからは同一オリジン（`jlpt.howlrs.net`）へのリクエストとなり、Cookieがファーストパーティとして動作する。

## 広告と広告非表示

| 項目 | 内容 |
|------|------|
| 広告 | Google AdSense のレスポンシブ広告1種類（`src/components/AdSlot.tsx`）。トップのレベル一覧の下、レベルページのカテゴリ一覧の下、クイズの結果画面の下だけに置く。回答中の画面には出さない |
| AdSense スクリプト | 広告枠を初めて表示するときに読み込む。`/api/auth/me` の応答を待ってから表示するので、広告非表示の人には読み込まない。広告ブロッカーで読み込めないときは広告枠ごと隠す |
| 広告非表示の判定 | `AuthProvider`（`src/components/AuthProvider.tsx`）の `adFree`。サインイン中はトークンの `ad_free`、加えて端末の `localStorage`（`jlpt:ad-free`）に記憶し、24時間のサインインが切れても広告を出さない。別のアカウントでサインインしたときとログアウトしたときに消す |
| 購入 | `/ad-free` → backend が作る Stripe Checkout → `/ad-free/success` で `POST /api/billing/confirm`（backend の docs/api-spec.md） |
| 規約の文面 | 利用規約・プライバシーポリシーの広告・購入に関する条項は `ADS_ENABLED` のときだけ表示する。広告を出していないビルドは以前の文面と同じ |
| 販売の表記 | 特定商取引法に基づく表記と有料サービス利用規約は、Stripe で売る全サービス共通のものをポートフォリオ（`https://product.howlrs.net/tokushoho`、`/terms`）に置き、このアプリは `src/lib/commerce.ts` のリンクで参照する。決済方法・分割払い・返金方針・有効期間を変えたら、そちら（howlrs/portal の `src/lib/seller.ts` と `/tokushoho`）も直す |

### ビルド時の環境変数（`.env.local`）

`NEXT_PUBLIC_*` はビルド時に埋め込まれる（Cloud Run の standalone サーバーは `.env.local` を持たないため、ここに置く）。

| 変数 | 説明 | 未設定のとき |
|------|------|------|
| `NEXT_PUBLIC_API_URL` | バックエンドの URL | deploy.sh が止まる |
| `NEXT_PUBLIC_ADSENSE_CLIENT` | AdSense のサイト運営者ID（`ca-pub-` + 数字） | 広告・`/ads.txt`・購入ボタンを出さない |
| `NEXT_PUBLIC_ADSENSE_SLOT` | 広告ユニットID（数字） | 同上 |

## 管理画面のアクセス制御

`admin/layout.tsx` で3段階の認証状態（`loading` / `authed` / `denied`）を管理。`authed` 以外では子コンポーネントを一切レンダリングしない。

## 技術スタック

| 技術 | 用途 |
|------|------|
| **Next.js 16** | フレームワーク（App Router, rewrites） |
| **Tailwind CSS** | スタイリング |
| **TypeScript** | 型安全な開発 |
| **Recharts** | データ可視化（分析・カバレッジ） |
| **Google Cloud Run** | ホスティング |

## デプロイ

```bash
cd jlpt-app-frontend
JLPT_GCLOUD_ACCOUNT=<このプロジェクトを操作できるアカウント> ./deploy.sh            # 本番に出す
JLPT_GCLOUD_ACCOUNT=<このプロジェクトを操作できるアカウント> ./deploy.sh --preview  # preview タグの URL にだけ出す
```

`JLPT_GCLOUD_ACCOUNT` は必須（未指定だと deploy.sh が止まる）。gcloud の構成は切り替えず、プロジェクトとアカウントを各コマンドに明示する。

Cloud Runへのデプロイ時、Dockerfileによるマルチステージビルドが実行される（`output: 'standalone'`）。

### deploy.sh の品質ゲート

`deploy.sh` は以下のチェックを自動実行する:

**プリデプロイ:**
1. `.env.local` の存在確認（`NEXT_PUBLIC_API_URL` がビルド時に必要）
2. `npm run build` による TypeScript ビルド検証
3. バックエンド疎通確認（`/api/meta` への HTTP リクエスト）

**ポストデプロイ:**
1. フロントエンドの HTML 応答確認
2. APIプロキシ（Next.js rewrites）の動作確認

### 注意事項

- `new URL()` はクライアント側で `API_BASE` が空文字のため使用禁止。テンプレートリテラルまたは `URLSearchParams` を使うこと。
- `.env.local` は `.gitignore` で除外されているが `.gcloudignore` には含まれないため、Cloud Build に送信される。
