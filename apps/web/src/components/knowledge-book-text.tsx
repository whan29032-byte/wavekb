import { parseKnowledgeBookText, readingEditionText } from "@/lib/knowledge/reading-text";
import { Fragment } from "react";
import type { KnowledgeBookIllustration } from "@wavekb/knowledge";
import { KnowledgeImageViewer } from "@/components/knowledge-image-viewer";
export { parseKnowledgeBookText } from "@/lib/knowledge/reading-text";

function assetUrl(assetPath: string) {
  const base = (process.env.NEXT_PUBLIC_KNOWLEDGE_ASSET_BASE_URL || "").replace(/\/$/, "");
  return `${base}/${assetPath}`;
}

// Retain the source bytes in the DOM for original-line mode. A collapsed newline
// between two Chinese characters otherwise becomes a visible space in Chromium.
function softWraps(group: string) {
  return group.split(/(?<=[\p{Script=Han}，、。！？：；）》」])([ \t]*\n[ \t]*)(?=[\p{Script=Han}，。！？、）》「（《])/u)
    .map((part, index) => index % 2 ? <span key={index} className="[display:var(--book-soft-break,none)] whitespace-pre">{part}</span> : part);
}

// Sentence endings, captions and short headings start new lines.
function flowingParagraph(text: string, editionPage?: number) {
  const lines = text.split("\n");
  const standalone = (line: string) => /^(?:图|表)\s*\d|^(?:\d+[.、](?!\d)|[一二三四五六七八九十]+、)|^.{1,12}（[\d-]+）$/.test(line);
  const groups: string[] = [];
  lines.forEach((line, i) => {
    const previous = lines[i - 1];
    // A PDF caption can end midway through a term (e.g. page 52).
    const splitTerm = editionPage && previous && /斜纹?$/.test(previous.trimEnd()) && /^纹?浪/.test(line.trimStart());
    const newGroup = !previous || /[。！？：][”’）]?$/u.test(previous.trim()) || standalone(previous) || standalone(line) || previous.trim().length < 6;
    if (newGroup && !splitTerm) {
      groups.push(line);
    } else {
      groups[groups.length - 1] += "\n" + line;
    }
  });
  // ReadingOptions anchors scrolling to p > span. Keep that element visible
  // in both modes and switch only the text inside it.
  return groups.map((group, i) => {
    const reading = editionPage ? readingEditionText(group, editionPage) : group;
    return (
      <span key={i} className="block [white-space:var(--book-wrap,normal)] not-first:mt-[var(--book-paragraph-gap,.8em)]">
        {reading === group ? softWraps(group) : <>
          <span className="[display:var(--book-reading-term,inline)]">{softWraps(reading)}</span>
          <span className="[display:var(--book-soft-break,none)]">{group}</span>
        </>}
      </span>
    );
  });
}

export function KnowledgeBookText({ text, illustrations = [], reflow = false, eleventhEditionPage }: { text: string; illustrations?: KnowledgeBookIllustration[]; reflow?: boolean; eleventhEditionPage?: number }) {
  return (
    <div className="mx-auto grid w-full max-w-[40em] min-w-0 gap-5 text-[length:var(--book-size,1.125rem)] leading-[1.9] text-foreground">
      {parseKnowledgeBookText(text).map((block, index) => {
        if (block.kind === "heading") {
          const figures = illustrations.filter((figure) => figure.after_heading === block.text);
          return <Fragment key={index}>
            {block.level === 2 ? <h4 className="mt-3 text-xl font-semibold text-foreground">{block.text}</h4> : <h5 className="mt-2 text-lg font-semibold text-foreground">{block.text}</h5>}
            {figures.map((figure) => <div key={figure.id} id={figure.id} tabIndex={-1} className="w-full min-w-0 max-w-2xl scroll-mt-24 focus-visible:outline-2 focus-visible:outline-primary" data-book-illustration={figure.id}>
              <KnowledgeImageViewer assets={[{
                url: assetUrl(figure.asset_path), alt: figure.caption, width: figure.width, height: figure.height,
                caption: `${figure.caption} · 蒸馏 PDF 图片页 ${figure.image_pdf_page} / 正文页 ${figure.reading_page} · 图源 PDF ${figure.original_pdf_page} / 原书第 ${figure.original_book_page} 页；原图裁切，未重绘，完整上下文见蒸馏 PDF。`,
              }]} />
            </div>)}
          </Fragment>;
        }
        if (block.kind === "list") {
          const items = block.items.map((item, itemIndex) => <li key={itemIndex} value={item.value} className="pl-1">{item.text}</li>);
          return block.ordered
            ? <ol key={index} className="grid gap-2 pl-6 [list-style:decimal] marker:text-primary">{items}</ol>
            : <ul key={index} className="grid gap-2 pl-6 [list-style:disc] marker:text-primary">{items}</ul>;
        }
        if (block.kind === "table") return (
          <div key={index} className="min-w-0">
            <div className="max-w-full overflow-x-auto rounded-lg border" tabIndex={0} role="region" aria-label="本页表格，可横向滚动">
              <table className="w-full min-w-[30rem] border-collapse text-left text-sm leading-6">
                <caption className="sr-only">本页资料整理表格</caption>
                <thead className="bg-muted"><tr>{block.headers.map((header, column) => <th key={column} scope="col" className="border-b px-4 py-3 font-semibold text-foreground">{header}</th>)}</tr></thead>
                <tbody>{block.rows.map((row, rowIndex) => <tr key={rowIndex}>{row.map((cell, column) => <td key={column} className="border-b px-4 py-3 align-top last:border-r-0">{cell}</td>)}</tr>)}</tbody>
              </table>
            </div>
            <p className="mt-2 text-xs leading-5 text-muted-foreground sm:hidden">表格可左右滑动，查看全部列。</p>
          </div>
        );
        return reflow
          ? <p key={index} className="[line-break:strict]">{flowingParagraph(block.text, eleventhEditionPage)}</p>
          : <p key={index} className="whitespace-pre-line">{block.text}</p>;
      })}
    </div>
  );
}
