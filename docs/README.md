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
./deploy.sh
```

Cloud Runへのデプロイ時、Dockerfileによるマルチステージビルドが実行される（`output: 'standalone'`）。

### ランタイムと依存の版

- Node.js は LTS の `node:26-alpine`（サポートは 2029-04-30 まで）。
- TypeScript は 6 系、ESLint は 9 系に留めている。`eslint-config-next` 16.5 が TypeScript 7 に、同梱の `eslint-plugin-react` などが ESLint 10 に対応していないため（2026-12 時点）。対応版が出たら上げる。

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
