import type { Metadata } from "next";
import Link from "next/link";
import { ADS_ENABLED } from "@/lib/ads";

export const metadata: Metadata = {
  title: "プライバシーポリシー",
  description: "JLPT学習アプリのプライバシーポリシー。個人情報の取り扱い、Cookie、データの利用目的について。",
  alternates: { canonical: "/privacy" },
  openGraph: {
    title: "プライバシーポリシー",
    description: "JLPT学習アプリのプライバシーポリシー。",
  },
};

// The advertising and purchase parts describe what the app does only once AdSense is configured,
// so they appear with the ads. Until then the policy reads as before (no ads, no purchases).
const SECTION = ADS_ENABLED
  ? { cookie: 4, ads: 5, sending: 6, sharing: 7, storage: 8, rights: 9, security: 10, changes: 11, contact: 12 }
  : { cookie: 4, ads: 0, sending: 0, sharing: 5, storage: 6, rights: 7, security: 8, changes: 9, contact: 10 };

export default function PrivacyPage() {
  return (
    <main className="min-h-screen bg-paper">
      <div className="max-w-3xl mx-auto px-4 py-12">
        <Link href="/" className="font-bold text-ink underline-offset-4 hover:underline text-sm mb-8 block">&larr; トップへ戻る</Link>

        <h1 className="text-3xl font-bold text-ink mb-2">プライバシーポリシー</h1>
        <p className="text-sm text-ink-soft mb-8">最終更新日: {ADS_ENABLED ? "2026年12月2日" : "2026年3月18日"}</p>

        <div className="space-y-8 text-ink leading-relaxed text-sm">
          <section>
            <h2 className="text-lg font-bold text-ink mb-3">1. はじめに</h2>
            <p>
              JLPT学習（以下「本アプリ」）は、ユーザーのプライバシーを尊重し、個人情報の保護に努めます。
              本プライバシーポリシーは、本アプリにおける個人情報の取り扱いについて説明します。
            </p>
          </section>

          <section>
            <h2 className="text-lg font-bold text-ink mb-3">2. 収集する情報</h2>
            <p className="mb-3">本アプリでは、以下の情報を収集する場合があります。</p>
            <h3 className="font-bold text-ink mb-2">2.1 アカウント登録時</h3>
            <ul className="list-disc list-inside space-y-1 mb-3">
              <li>メールアドレス</li>
              <li>パスワード（暗号化して保存）</li>
            </ul>
            <h3 className="font-bold text-ink mb-2">2.2 学習利用時</h3>
            <ul className="list-disc list-inside space-y-1 mb-3">
              <li>回答履歴（問題ID、選択した回答、正誤）</li>
              <li>カテゴリ別正答率の統計データ</li>
            </ul>
            {ADS_ENABLED && (
              <>
                <h3 className="font-bold text-ink mb-2">2.3 有料オプションの購入時</h3>
                <ul className="list-disc list-inside space-y-1 mb-3">
                  <li>購入日時、金額、決済の識別子（Stripe の決済ID）</li>
                </ul>
                <p className="mb-3">
                  クレジットカード番号などの決済情報は決済代行事業者の Stripe, Inc. が取り扱い、本アプリは受け取りも保存もしません。
                </p>
              </>
            )}
            <h3 className="font-bold text-ink mb-2">{ADS_ENABLED ? "2.4" : "2.3"} 自動的に収集される情報</h3>
            <ul className="list-disc list-inside space-y-1">
              <li>問題の品質評価（良問/問題あり）</li>
              {ADS_ENABLED && <li>広告配信事業者（Google）が Cookie などを通じて取得する情報（第5条・第6条）</li>}
            </ul>
          </section>

          <section>
            <h2 className="text-lg font-bold text-ink mb-3">3. 情報の利用目的</h2>
            <p className="mb-2">収集した情報は、以下の目的で利用します。</p>
            <ul className="list-disc list-inside space-y-1">
              <li>ユーザー認証およびアカウント管理</li>
              <li>学習履歴の記録と苦手分析の提供</li>
              <li>問題品質の改善</li>
              {ADS_ENABLED && <li>有料オプションの提供と購入状況の管理</li>}
              {ADS_ENABLED && <li>広告の配信</li>}
              <li>サービスの安定運用と改善</li>
            </ul>
          </section>

          <section>
            <h2 className="text-lg font-bold text-ink mb-3">{SECTION.cookie}. Cookieの使用</h2>
            {ADS_ENABLED ? (
              <p>
                本アプリでは、ユーザー認証のためにhttpOnly属性を持つセッション管理用のCookieを使用しています。
                また、広告の配信のため、Google を含む第三者配信事業者が Cookie を使用します（第5条）。
                広告非表示を購入した端末では、広告を表示しないことを記憶するためにブラウザの保存領域（localStorage）を使用します。
              </p>
            ) : (
              <p>
                本アプリでは、ユーザー認証のためにCookieを使用しています。
                使用するCookieはhttpOnly属性を持つセッション管理用のもので、
                トラッキングや広告目的のCookieは使用していません。
              </p>
            )}
          </section>

          {ADS_ENABLED && (
          <>
          <section>
            <h2 className="text-lg font-bold text-ink mb-3">{SECTION.ads}. 広告について</h2>
            <p className="mb-2">
              本アプリは、第三者配信の広告サービス「Google AdSense」を利用しています。
              Google などの第三者配信事業者は Cookie を使用して、ユーザーが本アプリや他のウェブサイトに過去にアクセスした際の情報に基づいて広告を配信します。
            </p>
            <p className="mb-2">
              Google が広告 Cookie を使用することにより、ユーザーが本アプリや他のサイトにアクセスした際の情報に基づいて、
              Google やそのパートナーが適切な広告をユーザーに表示できます。
            </p>
            <p>
              ユーザーは、
              <a href="https://adssettings.google.com/" className="font-bold text-ink underline-offset-4 hover:underline" target="_blank" rel="noopener noreferrer">広告設定</a>
              でパーソナライズ広告を無効にできます。また、
              <a href="https://www.aboutads.info/choices/" className="font-bold text-ink underline-offset-4 hover:underline" target="_blank" rel="noopener noreferrer">www.aboutads.info</a>
              にアクセスすると、パーソナライズ広告に使われる第三者配信事業者の Cookie を無効にできます。
              Google による情報の取り扱いは
              <a href="https://policies.google.com/technologies/partner-sites?hl=ja" className="font-bold text-ink underline-offset-4 hover:underline" target="_blank" rel="noopener noreferrer">Google のサービスを使用するサイトやアプリから収集した情報の Google による使用</a>
              をご覧ください。
            </p>
          </section>

          <section>
            <h2 className="text-lg font-bold text-ink mb-3">{SECTION.sending}. 外部への情報送信</h2>
            <p className="mb-3">本アプリは、以下の事業者に利用者の情報を送信します。</p>
            <div className="space-y-3">
              <div>
                <h3 className="font-bold text-ink">Google LLC（Google AdSense）</h3>
                <ul className="list-disc list-inside space-y-1">
                  <li>送信される情報: 閲覧したページの URL、IP アドレス、ブラウザや端末の情報、Cookie の識別子</li>
                  <li>利用目的: 広告の配信と効果の測定</li>
                  <li>送信の時期: 広告を表示するページを開いたとき（広告非表示を購入した方には送信しません）</li>
                  <li>
                    プライバシーポリシー:{" "}
                    <a href="https://policies.google.com/privacy?hl=ja" className="font-bold text-ink underline-offset-4 hover:underline" target="_blank" rel="noopener noreferrer">policies.google.com/privacy</a>
                  </li>
                </ul>
              </div>
              <div>
                <h3 className="font-bold text-ink">Stripe, Inc.（決済）</h3>
                <ul className="list-disc list-inside space-y-1">
                  <li>送信される情報: メールアドレス、ユーザーID、購入する商品</li>
                  <li>利用目的: 代金の決済と不正利用の防止</li>
                  <li>送信の時期: 広告非表示の購入手続きを始めたとき</li>
                  <li>
                    プライバシーポリシー:{" "}
                    <a href="https://stripe.com/jp/privacy" className="font-bold text-ink underline-offset-4 hover:underline" target="_blank" rel="noopener noreferrer">stripe.com/jp/privacy</a>
                  </li>
                </ul>
              </div>
            </div>
          </section>
          </>
          )}

          <section>
            <h2 className="text-lg font-bold text-ink mb-3">{SECTION.sharing}. 情報の第三者提供</h2>
            {ADS_ENABLED ? (
              <p>
                本アプリでは、収集した個人情報を第三者に販売することはありません。
                また、決済処理に必要な範囲で決済代行事業者（第6条）に提供する場合と、法令に基づく開示請求があった場合を除き、
                第三者に提供することはありません。
              </p>
            ) : (
              <p>
                本アプリでは、収集した個人情報を第三者に提供・販売することはありません。
                ただし、法令に基づく開示請求があった場合はこの限りではありません。
              </p>
            )}
          </section>

          <section>
            <h2 className="text-lg font-bold text-ink mb-3">{SECTION.storage}. データの保管</h2>
            <p>
              ユーザーデータはGoogle Cloud（Firestore）上に保管されます。
              パスワードはArgon2idアルゴリズムで暗号化されており、平文では保存されません。
            </p>
          </section>

          <section>
            <h2 className="text-lg font-bold text-ink mb-3">{SECTION.rights}. ユーザーの権利</h2>
            <p className="mb-2">ユーザーは以下の権利を有します。</p>
            <ul className="list-disc list-inside space-y-1">
              <li>アカウントの削除を要求する権利</li>
              <li>保存されたデータの開示を要求する権利</li>
              <li>データの訂正を要求する権利</li>
            </ul>
            <p className="mt-2">これらの要求は、GitHubリポジトリのIssueまたは管理者への連絡により行うことができます。</p>
          </section>

          <section>
            <h2 className="text-lg font-bold text-ink mb-3">{SECTION.security}. セキュリティ</h2>
            <p>
              本アプリでは、ユーザーデータの保護のために以下のセキュリティ対策を実施しています。
            </p>
            <ul className="list-disc list-inside space-y-1 mt-2">
              <li>HTTPS通信の強制</li>
              <li>httpOnly Cookie による認証トークン管理</li>
              <li>パスワードの暗号化保存（Argon2id）</li>
              <li>レート制限によるブルートフォース攻撃の防止</li>
              <li>セキュリティヘッダーの設定（X-Frame-Options, HSTS等）</li>
            </ul>
          </section>

          <section>
            <h2 className="text-lg font-bold text-ink mb-3">{SECTION.changes}. ポリシーの変更</h2>
            <p>
              本プライバシーポリシーは、必要に応じて変更される場合があります。
              重要な変更がある場合は、本ページにて通知します。
            </p>
          </section>

          <section>
            <h2 className="text-lg font-bold text-ink mb-3">{SECTION.contact}. お問い合わせ</h2>
            <p>
              プライバシーに関するお問い合わせは、
              <a href="https://github.com/howlrs" className="font-bold text-ink underline-offset-4 hover:underline" target="_blank" rel="noopener noreferrer">GitHub</a>
              よりご連絡ください。
            </p>
          </section>
        </div>
      </div>
    </main>
  );
}
