import type { Metadata, Viewport } from "next";
import Script from "next/script";
import { AnalyticsPageView } from "@/components/analytics-page-view";
import { ACADEMY_BRAND_NAME } from "@/components/academy-brand";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { SocialDesktop } from "@/components/social-desktop";
import { PwaRegistration } from "@/components/pwa-registration";
import "./globals.css";
import { DEFAULT_APPEARANCE } from "@/lib/appearance";
import { APPEARANCE_BOOTSTRAP } from "@/lib/appearance-bootstrap";
import { PWA_BOOTSTRAP } from "@/lib/pwa-bootstrap";
import { serializeJsonLd, SITE_URL } from "@/lib/seo";
import { publicSupabaseConfig } from "@/lib/env";
import { analyticsEnabled } from "@/lib/analytics/settings";

export const metadata: Metadata = {
  metadataBase: SITE_URL,
  title: { default: "学园都市 | ACADEMY CITY", template: "%s | 学园都市" },
  description: "学园都市汇集波浪理论知识、研究社区、课程、导师服务与会员工具。",
  applicationName: ACADEMY_BRAND_NAME,
  alternates: { canonical: "/" },
  openGraph: {
    type: "website",
    url: "/",
    siteName: ACADEMY_BRAND_NAME,
    locale: "zh_CN",
    title: "学园都市 | ACADEMY CITY",
    description: "在学园都市学习波浪理论，参与研究社区，并使用课程、导师与会员服务。",
  },
  twitter: {
    card: "summary_large_image",
    title: "学园都市 | ACADEMY CITY",
    description: "知识、课程、导师与会员服务汇集于同一座学园都市。",
  },
  appleWebApp: { capable: true, title: "学园都市", statusBarStyle: "default" },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  colorScheme: "light dark",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#faf8ff" },
    { media: "(prefers-color-scheme: dark)", color: "#1a1527" },
  ],
};

const structuredData = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "WebSite",
      "@id": "https://wavekb.com/#website",
      name: ACADEMY_BRAND_NAME,
      url: "https://wavekb.com/",
      inLanguage: "zh-CN",
      description: "波浪理论知识、研究社区、课程、导师服务与会员工具。",
    },
    {
      "@type": "CollectionPage",
      "@id": "https://wavekb.com/knowledge#collection",
      name: "学园都市知识库",
      url: "https://wavekb.com/knowledge",
      isPartOf: { "@id": "https://wavekb.com/#website" },
      inLanguage: "zh-CN",
    },
  ],
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const collectAnalytics = analyticsEnabled();
  return (
    <html lang="zh-CN" data-wavekb-mode={DEFAULT_APPEARANCE.mode} data-wavekb-theme={DEFAULT_APPEARANCE.theme} suppressHydrationWarning>
      <head>
        {/* Register independently of stylesheet-blocked classic scripts. The
            appearance bootstrap still runs before any page content paints. */}
        <script id="wavekb-pwa-bootstrap" type="module" async dangerouslySetInnerHTML={{ __html: PWA_BOOTSTRAP }} />
        <script dangerouslySetInnerHTML={{ __html: APPEARANCE_BOOTSTRAP }} />
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(structuredData) }} />
      </head>
      <body className="font-sans antialiased" data-wavekb-analytics={collectAnalytics ? "on" : undefined}>
        <a href="#wavekb-main" className="skip-link" tabIndex={0}>跳到主要内容</a>
        <SiteHeader />
        <div id="wavekb-main" className="academy-site-content" tabIndex={-1}>{children}</div>
        <SiteFooter />
        {publicSupabaseConfig().configured ? <SocialDesktop /> : null}
        <PwaRegistration />
        {collectAnalytics ? <><AnalyticsPageView /><Script src="/site-analytics.js" strategy="lazyOnload" /></> : null}
      </body>
    </html>
  );
}
