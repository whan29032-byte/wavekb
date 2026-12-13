import type { Metadata } from "next";
import { ReadingPriorityLink as Link } from "@/components/reading-priority-link";
import { ArrowLeft, ArrowRight, CaretDown, Images, SealCheck } from "@phosphor-icons/react/dist/ssr";
import { notFound } from "next/navigation";
import { getKnowledgePage, knowledgeData, type KnowledgeAsset } from "@wavekb/knowledge";
import { Badge } from "@wavekb/ui";
import { KnowledgeImageViewer } from "@/components/knowledge-image-viewer";
import { KnowledgeUnitIllustrations } from "@/components/knowledge-unit-illustrations";
import { KnowledgeBodyReference, KnowledgeSourceUnitIndex, publicSourceUnitPages } from "@/components/knowledge-body-reference";
import { coreBookExplanations } from "@/lib/knowledge/core-book-illustrations";
import { knowledgeAssetSourceLabel, knowledgePageSourceLabels } from "@/lib/knowledge/source-labels";
import { SOURCE_BOOK_ID } from "@/lib/knowledge/book-catalog";
import { publicMetadata } from "@/lib/seo";
import { ReadingContents } from "../_components/reading-contents";
import { ReadingPin } from "@/components/reading-shelf";
import styles from "../reading.module.css";

type PageProps = { params: Promise<{ id: string }> };

export const dynamicParams = false;

export function generateStaticParams() {
  return knowledgeData().pages.map((page) => ({ id: page.id }));
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const page = getKnowledgePage((await params).id);
  if (!page) return {};
  const description = page.sections.flatMap((section) => section.paragraphs).find(Boolean)?.slice(0, 150);
  return publicMetadata({ title: page.title, description: description || "艾略特波浪理论知识条目。", path: `/knowledge/${page.id}`, type: "article" });
}

function assetUrl(assetPath: string) {
  const base = (process.env.NEXT_PUBLIC_KNOWLEDGE_ASSET_BASE_URL || "").replace(/\/$/, "");
  return `${base}/${assetPath.replace(/^\//, "")}`;
}

function uniqueAssets(assets: KnowledgeAsset[]) {
  return [...new Map(assets.map((asset) => [asset.asset_path, asset])).values()];
}

function assetCaption(asset: KnowledgeAsset) {
  const source = knowledgeAssetSourceLabel(asset);
  const location = `${asset.book_pages?.length ? `书页 ${asset.book_pages.join(", ")}` : ""}${asset.book_pages?.length && asset.pdf_page ? " / " : ""}${asset.pdf_page ? `PDF 页 ${asset.pdf_page}` : ""}`;
  return [source, asset.caption, location].filter(Boolean).join(" · ");
}

function AssetGrid({ assets, id, title }: { assets: KnowledgeAsset[]; id: string; title: string }) {
  if (!assets.length) return null;
  return (
    <section id={id} tabIndex={-1} className={styles.section} aria-label={title}>
      <h2 className="text-xl font-semibold">{title}</h2>
      <KnowledgeImageViewer assets={assets.map((asset, index) => ({ url: assetUrl(asset.asset_path), alt: `${title} ${index + 1}`, width: asset.width, height: asset.height, caption: assetCaption(asset) }))} />
    </section>
  );
}

export default async function KnowledgeDetailPage({ params }: PageProps) {
  const page = getKnowledgePage((await params).id);
  if (!page) notFound();
  const figureAssets = uniqueAssets([...page.primary_figures, ...page.supplement_figures]);
  const primaryAssets = figureAssets.filter((asset) => asset.source_id === "ewp-10-zh-2016" && asset.edition === 10);
  const supplementAssets = figureAssets.filter((asset) => asset.source_id === "ewp-11-zh-2021" && asset.edition === 11);
  const supplementSourceAssets = uniqueAssets(page.supplement_source_images).filter((asset) => asset.source_id === "ewp-11-zh-2021" && asset.edition === 11);
  const related = page.related_page_ids.map(getKnowledgePage).filter((item) => item !== null);
  const sourceUnitPages = publicSourceUnitPages(page.source_unit_ids);
  const fullBookExplanations = page.id === "core-full-book"
    ? coreBookExplanations(page.sections.find((section) => section.title === "完整解释")?.paragraphs || [], sourceUnitPages)
    : null;
  const primaryFigureTitle = "第10版补充图示与原页摘录";
  const supplementFigureTitle = "第11版原书图示";
  const contents = [
    ...page.sections.map((section, index) => ({ id: `knowledge-section-${index}`, label: section.title })),
    ...(primaryAssets.length ? [{ id: "primary-figures", label: primaryFigureTitle }] : []),
    ...(supplementAssets.length ? [{ id: "supplement-figures", label: supplementFigureTitle }] : []),
    ...(supplementSourceAssets.length ? [{ id: "source-pages", label: "第11版原书来源页" }] : []),
    ...(related.length ? [{ id: "related-knowledge", label: "延伸阅读" }] : []),
  ];

  return (
    <main className={styles.reader} data-academy-variant="reading">
      <Link href="/knowledge" className={styles.back}><ArrowLeft aria-hidden size={17} />返回知识库</Link>
      <header className={styles.header}>
        <div className={styles.metadata}>
          <Badge>{page.kind === "core" ? "核心知识" : "辅助资料"}</Badge>
          <Badge variant={page.status === "verified" ? "success" : "neutral"}><SealCheck aria-hidden size={16} />{page.status === "verified" ? "已核验" : page.status}</Badge>
          {knowledgePageSourceLabels(page).map((label) => <span key={label}>{label}</span>)}
        </div>
        <h1>{page.title}</h1>
        <ReadingPin title={page.title} href={`/knowledge/${page.id}`} />
        {page.kind === "core" ? <p>这是现有整理条目的补充与版本对照视图，文字和图示保留各自实际来源；117条目中81条以第10版、36条以第11版为主来源，不代表第11版全文已逐条核验。<Link href={`/knowledge/books/${SOURCE_BOOK_ID}`} className={styles.inlineLink}>阅读第11版原书</Link></p> : null}
      </header>

      <div className={styles.layout}>
        <ReadingContents entries={contents} />
        <div className={styles.column}>
          <article className={styles.article}>
            <KnowledgeSourceUnitIndex pages={sourceUnitPages} />

            {page.sections.map((section, sectionIndex) => (
              <section key={section.title} id={`knowledge-section-${sectionIndex}`} tabIndex={-1} aria-labelledby={`knowledge-section-${sectionIndex}-title`} className={styles.section}>
                <h2 id={`knowledge-section-${sectionIndex}-title`}>{section.title}</h2>
                {section.title === "完整解释" && fullBookExplanations ? <>
                  <p className={styles.note}>原页摘录按已核验的知识单元关联，保留图示与上下文；并非每个知识单元都有独立配图。同一原页仅展示一次，后续条目提供定位链接。</p>
                  {fullBookExplanations.map(({ text, unit, figures }, index) => <div key={index} data-reading-explanation data-source-unit-id={unit?.id} className={styles.explanation}>
                    <p className={styles.prose}><KnowledgeBodyReference text={text} sectionTitle={section.title} sourceUnitPages={sourceUnitPages} /></p>
                    {unit ? <KnowledgeUnitIllustrations figures={figures} unitTitle={unit.title} /> : null}
                  </div>)}
                </> : section.paragraphs.map((paragraph, index) => <p key={index} className={styles.prose}><KnowledgeBodyReference text={paragraph} sectionTitle={section.title} sourceUnitPages={sourceUnitPages} /></p>)}
                {section.items.length ? <ul className={styles.proseList}>{section.items.map((item, index) => <li key={index}><KnowledgeBodyReference text={item} sectionTitle={section.title} sourceUnitPages={sourceUnitPages} /></li>)}</ul> : null}
              </section>
            ))}

            <AssetGrid assets={primaryAssets} id="primary-figures" title={primaryFigureTitle} />
            <AssetGrid assets={supplementAssets} id="supplement-figures" title={supplementFigureTitle} />
            {supplementSourceAssets.length ? (
              <details id="source-pages" tabIndex={-1} className={styles.sourcePages}>
                <summary><Images aria-hidden size={20} />查看第11版原书来源页（{supplementSourceAssets.length}）<CaretDown aria-hidden size={16} /></summary>
                <KnowledgeImageViewer assets={supplementSourceAssets.map((asset, index) => ({ url: assetUrl(asset.asset_path), alt: `${knowledgeAssetSourceLabel(asset)} · PDF 第 ${asset.pdf_page || index + 1} 页`, width: asset.width, height: asset.height, caption: assetCaption(asset) }))} />
              </details>
            ) : null}
          </article>

          <aside className={styles.extras}>
            <div className={styles.entryInfo}>
              <h2>条目信息</h2>
              <dl><div><dt>知识类型</dt><dd>{page.unit_types.join("、") || (page.kind === "core" ? "核心视图" : "辅助资料")}</dd></div><div><dt>来源单元</dt><dd>{page.source_unit_ids.length}</dd></div><div><dt>相关条目</dt><dd>{related.length}</dd></div></dl>
            </div>
            {related.length ? (
              <nav id="related-knowledge" tabIndex={-1} className={styles.related} aria-label="相关知识">
                <h2>相关知识</h2>
                {related.slice(0, 8).map((item) => <Link key={item.id} href={`/knowledge/${item.id}`} className={styles.relatedLink}><span>{item.title}</span><ArrowRight aria-hidden size={15} /></Link>)}
                {related.length > 8 ? <details><summary>展开全部关联（另 {related.length - 8} 条）</summary>{related.slice(8).map((item) => <Link key={item.id} href={`/knowledge/${item.id}`} className={styles.relatedLink}><span>{item.title}</span><ArrowRight aria-hidden size={15} /></Link>)}</details> : null}
              </nav>
            ) : null}
          </aside>
        </div>
      </div>
    </main>
  );
}
