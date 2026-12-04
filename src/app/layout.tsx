import type { Metadata } from "next";
import localFont from "next/font/local";
import Script from "next/script";
import "./globals.css";
import { AuthProvider } from "@/components/AuthProvider";
import UserNav from "@/components/UserNav";
import { ADSENSE_CLIENT, ADS_ENABLED } from "@/lib/ads";
import { fetchQuestionCountLabel } from "@/lib/api";

const GA_ID = process.env.NEXT_PUBLIC_GA_ID;

// Latin and numerals only (about 30KB, self-hosted). Japanese uses the device's own face.
const fredoka = localFont({
  src: "./fonts/Fredoka-latin.woff2",
  weight: "400 700",
  display: "swap",
  variable: "--font-fredoka",
});

// The number of questions comes from the API, so the copy cannot drift from what is served.
export async function generateMetadata(): Promise<Metadata> {
  const count = await fetchQuestionCountLabel();
  return {
    metadataBase: new URL("https://jlpt.howlrs.net"),
    title: {
      default: `JLPT 日本語能力試験 対策学習アプリ | ${count ? `${count}の` : ""}無料練習問題`,
      template: "%s | JLPT学習",
    },
    description: `JLPT N1〜N5の練習問題を${count}無料で学習。語彙・文法・読解・聴解の全カテゴリ対応。カテゴリ別の苦手分析機能付き。`,
    keywords: ["JLPT", "日本語能力試験", "N1", "N2", "N3", "N4", "N5", "練習問題", "Japanese", "日本語学習", "無料", "模擬試験"],
    icons: {
      icon: [
        { url: "/favicon.ico", sizes: "any" },
        { url: "/icon.svg", type: "image/svg+xml" },
      ],
      apple: { url: "/icon-192.png" },
    },
    openGraph: {
      title: "JLPT 日本語能力試験 対策学習アプリ",
      description: `N1〜N5の練習問題を${count}無料で学習。語彙・文法・読解・聴解の全カテゴリ対応。`,
      url: "https://jlpt.howlrs.net",
      siteName: "JLPT学習",
      locale: "ja_JP",
      type: "website",
      images: [
        {
          url: "/opengraph-image",
          width: 1200,
          height: 630,
          alt: "JLPT 日本語能力試験 対策学習アプリ",
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title: "JLPT 日本語能力試験 対策学習アプリ",
      description: `N1〜N5の練習問題を${count}無料で学習`,
      images: ["/opengraph-image"],
    },
    alternates: {
      canonical: "/",
    },
    manifest: "/manifest.json",
    // Lets AdSense verify the site without running its script for every visitor.
    ...(ADS_ENABLED ? { other: { "google-adsense-account": ADSENSE_CLIENT } } : {}),
  };
}

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const count = await fetchQuestionCountLabel();
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "WebSite",
    name: "JLPT 日本語能力試験 対策学習アプリ",
    url: "https://jlpt.howlrs.net",
    description: `JLPT N1〜N5の練習問題を${count}無料で学習`,
    inLanguage: "ja",
    potentialAction: {
      "@type": "SearchAction",
      target: "https://jlpt.howlrs.net/{level}",
      "query-input": "required name=level",
    },
  };

  const courseJsonLd = {
    "@context": "https://schema.org",
    "@type": "Course",
    name: "JLPT 日本語能力試験 対策練習",
    description: `JLPT N1〜N5の練習問題を${count}収録。語彙・文法・読解・聴解の全カテゴリ対応。`,
    provider: {
      "@type": "Organization",
      name: "JLPT学習",
      url: "https://jlpt.howlrs.net",
    },
    isAccessibleForFree: true,
    availableLanguage: "ja",
    educationalLevel: ["beginner", "intermediate", "advanced"],
    hasCourseInstance: [
      { "@type": "CourseInstance", name: "N5 初級", courseMode: "online" },
      { "@type": "CourseInstance", name: "N4 初中級", courseMode: "online" },
      { "@type": "CourseInstance", name: "N3 中級", courseMode: "online" },
      { "@type": "CourseInstance", name: "N2 中上級", courseMode: "online" },
      { "@type": "CourseInstance", name: "N1 上級", courseMode: "online" },
    ],
  };

  return (
    <html lang="ja" className={fredoka.variable} suppressHydrationWarning>
      <head>
        {GA_ID && (
          <>
            <Script src={`https://www.googletagmanager.com/gtag/js?id=${GA_ID}`} strategy="afterInteractive" />
            <Script id="gtag-init" strategy="afterInteractive">
              {`window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}gtag('js',new Date());gtag('config','${GA_ID}',{page_path:window.location.pathname});`}
            </Script>
          </>
        )}
      </head>
      <body>
        <script
          id="website-jsonld"
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
        />
        <script
          id="course-jsonld"
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(courseJsonLd) }}
        />
        <AuthProvider>
          <UserNav />
          {children}
        </AuthProvider>
      </body>
    </html>
  );
}
