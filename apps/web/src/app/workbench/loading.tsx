import { PageHeader } from "@wavekb/ui";
import { SiteGlyph } from "@/components/home-glyph";

export default function WorkbenchLoading() {
  return (
    <main className="mx-auto grid w-[calc(100%-2*var(--site-gutter))] max-w-[var(--site-content)] gap-5 py-[var(--page-top)]">
      <PageHeader
        title="交易工作台"
        icon={<SiteGlyph kind="analysis" className="text-primary" />}
        description={<span role="status">正在读取工作台，请稍候…</span>}
      />
      <div aria-hidden="true" className="grid min-w-0 gap-4">
        <div className="grid gap-3 sm:grid-cols-3">
          {[0, 1, 2].map((filter) => (
            <div key={filter} className="h-11 rounded-control border border-border bg-surface-subtle" />
          ))}
        </div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {[0, 1, 2, 3, 4, 5].map((metric) => (
            <div key={metric} className="h-24 rounded-card border border-border bg-surface" />
          ))}
        </div>
      </div>
    </main>
  );
}
