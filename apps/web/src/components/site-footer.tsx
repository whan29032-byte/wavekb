import Link from "next/link";
import { AcademyBrand } from "./academy-brand";

export function SiteFooter() {
  return (
    <footer className="academy-site-footer border-t border-border bg-surface">
      <div className="mx-auto grid w-[calc(100%-2*var(--site-gutter))] max-w-[var(--site-content)] gap-6 py-8 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-end">
        <div className="grid gap-3">
          <AcademyBrand />
          <p className="max-w-[58ch] text-sm leading-6 text-muted-foreground">
            艾略特波浪理论社区、图书馆和研究工具。
          </p>
        </div>
        <nav aria-label="网站数据与服务说明" className="flex flex-wrap items-center gap-x-5 gap-y-1 text-sm text-muted-foreground">
          <Link prefetch={false} className="flex min-h-11 items-center font-medium underline-offset-4 transition-colors hover:text-foreground hover:underline" href="/privacy">隐私政策</Link>
          <Link prefetch={false} className="flex min-h-11 items-center font-medium underline-offset-4 transition-colors hover:text-foreground hover:underline" href="/terms">服务条款</Link>
          <a className="flex min-h-11 items-center break-all font-medium underline-offset-4 transition-colors hover:text-foreground hover:underline" href="mailto:whan29032@gmail.com">联系网站</a>
        </nav>
      </div>
      <div className="border-t border-border-subtle">
        <div className="mx-auto flex w-[calc(100%-2*var(--site-gutter))] max-w-[var(--site-content)] flex-wrap items-center justify-between gap-2 py-4 text-xs text-muted-foreground">
          <span>© {new Date().getFullYear()} 学园都市 / ACADEMY CITY</span>
          <span>知识内容仅供研究与学习，不构成投资建议。</span>
        </div>
      </div>
    </footer>
  );
}
