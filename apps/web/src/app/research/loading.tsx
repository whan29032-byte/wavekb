import { PageHeader } from "@wavekb/ui";
import { SiteGlyph } from "@/components/home-glyph";

export default function LoadingResearch() {
  return (
    <main className="mx-auto grid w-full max-w-6xl gap-8 px-4 py-12 md:px-6 md:py-16">
      <PageHeader
        title="机构研报"
        icon={<SiteGlyph kind="report" className="text-primary" />}
        className="[&_h1]:text-display"
        description={<span role="status">正在读取机构研究，请稍候…</span>}
      />
      <div aria-hidden="true" className="divide-y divide-border border-y border-border">
        {[0, 1, 2].map((row) => (
          <div key={row} className="grid gap-3 py-5">
            <div className="h-6 w-full max-w-xs rounded-control bg-surface-subtle" />
            <div className="h-4 w-3/4 max-w-md rounded-control bg-surface-subtle" />
          </div>
        ))}
      </div>
    </main>
  );
}
