import Link from "next/link";
import { AcademyBrand } from "./academy-brand";

export function SiteFooter() {
  return (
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
  );
}
