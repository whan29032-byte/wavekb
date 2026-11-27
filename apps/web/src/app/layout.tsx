import type { Metadata, Viewport } from "next";
import Link from "next/link";
import { AcademyBrand, ACADEMY_BRAND_NAME } from "@/components/academy-brand";
import { SiteHeader } from "@/components/site-header";
import { SocialDesktop } from "@/components/social-desktop";
import { PwaRegistration } from "@/components/pwa-registration";
import "./globals.css";
import { APPEARANCE_BOOTSTRAP } from "@/lib/appearance-bootstrap";
import { PWA_BOOTSTRAP } from "@/lib/pwa-bootstrap";
import { serializeJsonLd, SITE_URL } from "@/lib/seo";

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
    { media: "(prefers-color-scheme: light)", color: "#082642" },
    { media: "(prefers-color-scheme: dark)", color: "#03172a" },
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
  return (
    <html lang="zh-CN" suppressHydrationWarning>
      <head>
        {/* Register independently of stylesheet-blocked classic scripts. The
            appearance bootstrap still runs before any page content paints. */}
        <script id="wavekb-pwa-bootstrap" type="module" async dangerouslySetInnerHTML={{ __html: PWA_BOOTSTRAP }} />
        <script dangerouslySetInnerHTML={{ __html: APPEARANCE_BOOTSTRAP }} />
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(structuredData) }} />
      </head>
      <body className="font-sans antialiased">
        <a href="#wavekb-main" className="skip-link">跳到主要内容</a>
        <SiteHeader />
        <main id="wavekb-main" className="academy-site-content">{children}</main>
        <footer className="academy-site-footer border-t border-border bg-surface-subtle/55">
          <div className="mx-auto grid max-w-7xl gap-6 px-4 py-8 md:px-6 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-end">
            <div className="grid gap-3">
              <AcademyBrand compact />
              <p className="max-w-[58ch] text-sm leading-6 text-muted-foreground">
                学园都市汇集知识、规则、证据、讨论、课程与导师服务，并保持同一套账户和安全边界。
              </p>
            </div>
            <nav aria-label="网站数据与服务说明" className="flex flex-wrap items-center gap-x-5 gap-y-1 text-sm text-muted-foreground">
              <Link prefetch={false} className="flex min-h-11 items-center font-medium underline-offset-4 transition-colors hover:text-foreground hover:underline" href="/privacy">隐私政策</Link>
              <Link prefetch={false} className="flex min-h-11 items-center font-medium underline-offset-4 transition-colors hover:text-foreground hover:underline" href="/terms">服务条款</Link>
              <a className="flex min-h-11 items-center break-all font-medium underline-offset-4 transition-colors hover:text-foreground hover:underline" href="mailto:whan29032@gmail.com">联系网站</a>
            </nav>
          </div>
          <div className="border-t border-border-subtle">
            <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2 px-4 py-4 text-xs text-muted-foreground md:px-6">
              <span>© {new Date().getFullYear()} 学园都市 / ACADEMY CITY</span>
              <span>知识内容仅供研究与学习，不构成投资建议。</span>
            </div>
          </div>
        </footer>
        <SocialDesktop />
        <PwaRegistration />
      </body>
    </html>
  );
}
