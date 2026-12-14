"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { ListNumbers, TextAa, TextAlignLeft } from "@phosphor-icons/react";
import { appendixPage, afterwordPage, originalChapters } from "@/lib/knowledge/reading-guide";
import { useMediaQuery } from "./use-media-query";
import { BookReadingLink } from "./book-reading-link";
import styles from "./reading-options.module.css";

export function ChapterLinks({ page }: { page?: number }) {
  return (
    <ol className={styles.chapters}>
      {originalChapters.map((chapter, index) => {
        const next = originalChapters[index + 1];
        const current = page !== undefined && page >= chapter.page - 1 && page < (next ? next.page - 1 : appendixPage);
        return (
          <li key={chapter.page}>
            <BookReadingLink href={`#page-${chapter.page}`} aria-current={current ? "location" : undefined}>
              <span>{String(index + 1).padStart(2, "0")}</span>
              <span>{chapter.title}</span>
              <span>{chapter.page}<span className="sr-only"> 页</span></span>
            </BookReadingLink>
          </li>
        );
      })}
    </ol>
  );
}

// Follow the page below the sticky controls. Scrolling alone must not write history or change a bookmark.
function ReadingDirectory({ total }: { total: number }) {
  const nav = useRef<HTMLElement>(null);
  const visible = useMediaQuery("(min-width: 64rem) and (min-height: 32rem)");
  const [page, setPage] = useState<number>();
  useEffect(() => {
    const bar = nav.current?.nextElementSibling;
    const body = bar?.nextElementSibling;
    if (!visible || !bar || !body?.children.length) return;
    const pages = body.children;
    let frame = 0;
    function update() {
      frame = 0;
      if (!bar) return;
      const line = bar.getBoundingClientRect().bottom + 48;
      let low = 0;
      let high = pages.length - 1;
      while (low < high) {
        const mid = Math.floor((low + high) / 2);
        if (pages[mid].getBoundingClientRect().bottom <= line) low = mid + 1;
        else high = mid;
      }
      setPage(low + 1);
    }
    const schedule = () => { if (!frame) frame = requestAnimationFrame(update); };
    const resize = new ResizeObserver(schedule);
    resize.observe(body);
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    update();
    return () => {
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
      resize.disconnect();
      cancelAnimationFrame(frame);
    };
  }, [visible]);

  return (
    <nav ref={nav} aria-label="原书章节" className={styles.directory}>
      <div className={styles.directoryHeading}>
        <h2 className="type-editorial">原书目录</h2>
        <span>第 11 版</span>
      </div>
      <ChapterLinks page={page} />
      <BookReadingLink className={styles.appendix} href={`#page-${appendixPage}`}
        aria-current={page !== undefined && page >= appendixPage && page < afterwordPage ? "location" : undefined}>附录<span>{appendixPage}</span></BookReadingLink>
      <BookReadingLink className={styles.appendix} href={`#page-${afterwordPage}`}
        aria-current={page === afterwordPage ? "location" : undefined}>原出版者后记<span>{afterwordPage}</span></BookReadingLink>
      <BookReadingLink className={styles.search} href="#book-search">搜索本书</BookReadingLink>
      {page && <div className={styles.progress}>
        <span>PDF 第 {page} 页 / 共 {total} 页</span>
        <progress value={page} max={total} aria-label="原书阅读位置" />
      </div>}
    </nav>
  );
}

export function ReadingOptions({ originalPages }: { originalPages?: number }) {
  const toolbar = useRef<HTMLDivElement>(null);
  const anchor = useRef<{ node: Element; top: number } | null>(null);
  const [large, setLarge] = useState(false);
  const [original, setOriginal] = useState(false);

  function keepPage() {
    const bar = toolbar.current;
    const pages = bar?.nextElementSibling;
    if (!pages || !bar) return;
    // Ignore the trailing padding of the previous page just under the sticky bar.
    const top = bar.getBoundingClientRect().bottom + 24;
    for (const node of pages.children) {
      const bounds = node.getBoundingClientRect();
      if (bounds.bottom <= top) continue;
      const paragraph = bounds.top < top - 100
        ? Array.from(node.querySelectorAll("p > span")).find(line => line.getBoundingClientRect().bottom > top)
        : null;
      const target = paragraph ?? node;
      anchor.current = { node: target, top: target.getBoundingClientRect().top };
      break;
    }
  }

  useLayoutEffect(() => {
    const before = anchor.current;
    if (!before) return;
    anchor.current = null;
    const restore = () => {
      const delta = before.node.getBoundingClientRect().top - before.top;
      if (Math.abs(delta) >= 1) window.scrollBy({ top: delta, behavior: "instant" });
    };
    restore();
    // Recheck after the browser settles layout and scroll anchoring.
    const frame = requestAnimationFrame(restore);
    return () => cancelAnimationFrame(frame);
  }, [large, original]);

  return (
    <>
      {originalPages && <ReadingDirectory total={originalPages} />}
      <div ref={toolbar} role="group" aria-label="正文排版" className={styles.bar}>
        <BookReadingLink href="#book-navigation"><ListNumbers size={18} aria-hidden />页码导航</BookReadingLink>
        <button type="button" data-size-toggle aria-pressed={large} onClick={() => { keepPage(); setLarge(!large); }}>
          <TextAa size={19} aria-hidden />大字
        </button>
        <button type="button" data-line-toggle aria-pressed={original} onClick={() => { keepPage(); setOriginal(!original); }}>
          <TextAlignLeft size={17} aria-hidden />原换行
        </button>
      </div>
    </>
  );
}
