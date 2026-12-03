import type { Metadata } from "next";
import Link from "next/link";
import { Button, Field, FieldHelp, Input, Label, PageHeader, Select } from "@wavekb/ui";
import { SiteGlyph } from "@/components/home-glyph";
import { ResearchList } from "@/components/research-list";
import { ResearchRefresh } from "@/components/research-refresh";
import { researchView } from "@/lib/tline/presentation";
import { readResearchDirectory } from "@/lib/tline/server";
import { publicPageMetadata } from "@/lib/public-page-metadata";

export const metadata: Metadata = publicPageMetadata("research");
export const dynamic = "force-dynamic";

type Params = Record<string, string | string[] | undefined>;

function localTime(value: string) {
  return new Date(value).toLocaleString("zh-CN", { timeZone: "Asia/Shanghai", hour12: false });
}

function recovery() {
  return (
    <main className="mx-auto grid max-w-6xl gap-8 px-4 py-12 md:px-6 md:py-16">
      <PageHeader title="机构研报" icon={<SiteGlyph kind="report" className="text-primary" />} className="[&_h1]:text-display" />
      <div className="grid justify-items-start gap-4 rounded-card border border-border bg-surface-subtle p-6">
        <p role="alert" className="text-sm leading-7">分页窗口无效或搜索条件有误，请重新查看最近 7 天。</p>
        <Button asChild variant="secondary"><Link href="/research">重新打开研报</Link></Button>
      </div>
    </main>
  );
}

export default async function ResearchPage({ searchParams }: { searchParams: Promise<Params> }) {
  const params = await searchParams;
  let result: Awaited<ReturnType<typeof readResearchDirectory>>;
  try {
    result = await readResearchDirectory(params);
  } catch (error) {
    if (error instanceof Error && /时间窗口|Invalid research filters/.test(error.message)) return recovery();
    throw error;
  }

  const { query, window, state } = result;
  const values = (page: number, filters = true) => ({
    since: window.since,
    until: window.until,
    ...(filters && query.q ? { q: query.q } : {}),
    ...(filters && query.institution ? { institution: query.institution } : {}),
    ...(page > 1 ? { page: String(page) } : {}),
  });
  const href = (page: number, filters = true) => `/research?${new URLSearchParams(values(page, filters))}`;
  const latestSearch = new URLSearchParams({ ...(query.q ? { q: query.q } : {}), ...(query.institution ? { institution: query.institution } : {}) });
  const latestHref = `/research${latestSearch.size ? `?${latestSearch}` : ""}`;
  const alreadyLatest = params.since === undefined && params.until === undefined && params.page === undefined;
  const reset = href(1, false);
  const filtered = Boolean(query.q || query.institution);

  return (
    <main className="mx-auto grid max-w-6xl gap-8 px-4 py-12 md:px-6 md:py-16">
      <PageHeader
        title="机构研报"
        icon={<SiteGlyph kind="report" className="text-primary" />}
        description="检索最近 7 天已同步的机构研究，阅读摘要并追溯相关观点与资产。"
        actions={<ResearchRefresh href={latestHref} alreadyLatest={alreadyLatest} />}
        className="[&_h1]:text-display"
      />

      {!result.initialized ? (
        <section className="rounded-card border border-dashed border-border p-6 md:p-8" aria-live="polite">
          <h2 className="text-lg font-semibold">研报正在准备</h2>
          <p className="mt-2 max-w-2xl text-sm leading-7 text-muted-foreground">研报目录正在首次同步。同步完成后，即可在此查看已保存的研报。</p>
        </section>
      ) : (
        <>
          <section className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 border-b border-border pb-4" aria-label="研报同步状态">
            <p className="text-sm font-medium">最近成功同步 <time dateTime={state.lastSuccess!} className="font-normal tabular-nums text-muted-foreground">{localTime(state.lastSuccess!)}（北京时间）</time></p>
            <p className="text-xs leading-6 text-muted-foreground">数据来自 Tline，每 10 分钟计划同步一次。刷新只读取已保存内容。</p>
          </section>
          {result.delayed ? (
            <p role="alert" className="rounded-card border border-warning/35 bg-warning-surface px-4 py-3 text-sm leading-7 text-foreground">
              研报更新延迟，正在继续展示截至 {localTime(state.lastSuccess!)} 的已保存内容。后台恢复后会按计划更新。
            </p>
          ) : null}

          <form
            key={JSON.stringify([window.since, window.until, query.q, query.institution])}
            action="/research"
            role="search"
            aria-label="研报搜索与筛选"
            className="grid items-end gap-4 rounded-panel border border-border bg-surface-subtle p-4 sm:p-6 md:grid-cols-[minmax(0,1fr)_minmax(10rem,15rem)_auto]"
          >
            <input type="hidden" name="since" value={window.since} />
            <input type="hidden" name="until" value={window.until} />
            <Field className="min-w-0">
              <Label htmlFor="research-query">搜索研报内容</Label>
              <Input id="research-query" type="search" name="q" defaultValue={query.q} maxLength={200} placeholder="标题、机构、摘要或资产代码" />
            </Field>
            <Field className="min-w-0">
              <Label htmlFor="research-institution">研究机构</Label>
              <Select id="research-institution" name="institution" defaultValue={query.institution} className="min-w-0">
                <option value="">全部机构</option>
                {result.institutionOptions.map((institution) => <option key={institution.slug} value={institution.slug}>{institution.name}</option>)}
                {query.institution && !result.institutionOptions.some((item) => item.slug === query.institution) ? <option value={query.institution}>当前机构（暂无研报）</option> : null}
              </Select>
            </Field>
            <Button type="submit">搜索研报</Button>
            <FieldHelp className="md:col-span-3">在固定时间窗口内搜索全部 {result.available} 篇研报。可以使用中英文关键词和资产代码，多个关键词需同时匹配。</FieldHelp>
          </form>

          <section aria-labelledby="research-results-title" className="grid min-w-0 gap-4">
            <div className="flex flex-wrap items-end justify-between gap-3 border-b border-border pb-3">
              <div className="grid gap-1">
                <h2 id="research-results-title" className="text-heading font-semibold tracking-tight">研报列表</h2>
                <p role="status" className="text-sm tabular-nums text-muted-foreground">本页 {result.data.length} 篇，{filtered ? "匹配" : "共"} {result.total} 篇，每页 30 篇</p>
              </div>
              {filtered ? <Link prefetch={false} href={reset} className="inline-flex min-h-11 items-center text-sm font-medium text-primary hover:underline">清除筛选</Link> : <span className="text-xs text-muted-foreground">目录收录 {result.institutions.length} 家机构</span>}
            </div>
            {result.data.length ? <ResearchList items={result.data.map((row) => researchView(row, result.institutions))} /> : (
              <section className="rounded-card border border-dashed border-border p-6 md:p-8">
                <h3 className="text-lg font-semibold">{filtered ? "没有匹配的研报" : "暂无已同步研报"}</h3>
                <p className="mt-2 text-sm leading-7 text-muted-foreground">{filtered ? "试试更短的关键词、资产代码（如 SPX），或清除机构筛选。搜索范围为当前固定时间窗口。" : "本次同步已完成，当前时间窗口没有研报。后台会继续按计划检查更新。"}</p>
                {filtered ? <Link prefetch={false} href={reset} className="mt-3 inline-flex min-h-11 items-center text-sm font-semibold text-primary hover:underline">查看全部研报</Link> : null}
              </section>
            )}
          </section>

          <nav aria-label="研报分页" className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
            <Button asChild={result.page > 1} variant="secondary" disabled={result.page === 1}>{result.page > 1 ? <Link prefetch={false} href={href(result.page - 1)}>上一页研报</Link> : "上一页研报"}</Button>
            <span className="text-sm tabular-nums text-muted-foreground">第 {result.page} / {result.pages} 页</span>
            <Button asChild={result.page < result.pages} variant="secondary" disabled={result.page === result.pages}>{result.page < result.pages ? <Link prefetch={false} href={href(result.page + 1)}>下一页研报</Link> : "下一页研报"}</Button>
          </nav>
          <p className="text-xs leading-6 text-muted-foreground">固定窗口为北京时间 {localTime(window.since)} 至 {localTime(window.until)}。第三方研究仅供参考，不构成投资建议。</p>
        </>
      )}
    </main>
  );
}
