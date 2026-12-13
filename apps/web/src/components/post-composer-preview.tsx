import { parseExternalReferences } from "@wavekb/domain";
import { buildTradingViewPackage } from "@/lib/workbench/tradingview";
import type { WaveCount } from "@/lib/knowledge/wave-example";
import { ResearchBody } from "./research-body";
import { ResearchLightbox, type ResearchImageAsset } from "./research-lightbox";
import { WavePlot } from "./wave-plot";
import reading from "./post-reading.module.css";

function chartSummary(input: Parameters<typeof buildTradingViewPackage>[0]) {
  try {
    const value = buildTradingViewPackage(input);
    return value && `TradingView 图表 · ${value.symbol || value.chart_url} · ${value.interval}`;
  } catch {
    return "图表信息无效，请返回编辑核对。";
  }
}

export function PostComposerPreview({ title, body, count, assets, urls, chart, hasStrategy }: {
  title: string;
  body: string;
  count: WaveCount | null;
  assets: ResearchImageAsset[];
  urls: string[];
  chart: Parameters<typeof buildTradingViewPackage>[0];
  hasStrategy: boolean;
}) {
  const media = parseExternalReferences(urls);
  const summary = hasStrategy ? "保留原帖的公开策略图" : chartSummary(chart);
  return (
    <article aria-label="帖子预览" className={`${reading.article} [overflow-wrap:anywhere]`}>
      <header className={reading.header}>
        <h2 className="type-editorial text-title text-balance leading-[1.3]">{title.trim() || "未填写标题"}</h2>
      </header>
      {assets.length ? <ResearchLightbox assets={assets} className={reading.gallery} /> : null}
      <section aria-label="正文观点" className={reading.body}>
        {body.trim() ? <ResearchBody body={body.trim()} /> : <p className="text-muted-foreground">还没有正文。</p>}
      </section>
      {count ? <div className={reading.comparison}>
        <h2 className="type-heading text-lg">同图不同数浪 · 教学示意图</h2>
        <WavePlot count={count} />
      </div> : null}
      {summary || media.references.length || media.error ? (
        <section aria-label="附加内容" className="grid gap-2 border-t border-border pt-4 text-sm leading-6">
          {summary ? <p>{summary}</p> : null}
          {media.references.map((reference) => <p key={reference.url}>{reference.kind === "youtube" ? "YouTube 视频" : "X 帖子"} · {reference.url}</p>)}
          {media.error ? <p className="text-destructive">{media.error}</p> : null}
          <p className="text-xs text-muted-foreground">预览只显示引用信息，不加载外部内容。</p>
        </section>
      ) : null}
    </article>
  );
}
