"use client";

import { useMemo, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { Input, Label } from "@wavekb/ui";
import { normalizeForSearch, resultSnippet } from "@/lib/knowledge/search-text";
import { Highlight } from "./search-highlight";
import { BookReadingLink } from "./book-reading-link";
import { SiteGlyph } from "./home-glyph";

export type BookSearchItem = {
  id: string;
  title: string;
  text: string;
  meta: string;
  href: string;
};

const subscribeToHydration = () => () => undefined;
const clientHydrationSnapshot = () => true;
const serverHydrationSnapshot = () => false;

export function BookSearch({ bookId, items, placeholder = "搜索本书章节、概念和正文", initialQuery = "" }: { bookId: string; items: BookSearchItem[]; placeholder?: string; initialQuery?: string }) {
  const hydrated = useSyncExternalStore(subscribeToHydration, clientHydrationSnapshot, serverHydrationSnapshot);
  const [query, setQuery] = useState(initialQuery.slice(0, 80));

  const results = useMemo(() => {
    const normalized = normalizeForSearch(query.trim());
    if (!normalized) return [];
    return items
      .filter((item) => normalizeForSearch(`${item.title} ${item.text} ${item.meta}`).includes(normalized))
      .slice(0, 24);
  }, [items, query]);

  function updateQuery(value: string) {
    const nextQuery = value.slice(0, 80);
    setQuery(nextQuery);
    const url = new URL(window.location.href);
    if (nextQuery.trim()) url.searchParams.set("q", nextQuery);
    else url.searchParams.delete("q");
    window.history.replaceState(window.history.state, "", url);
  }

  return (
    <section id="book-search" tabIndex={-1} role="search" className="grid scroll-mt-24 gap-3 border-y py-5" aria-labelledby={`${bookId}-search-title`}>
      <div className="grid gap-2 md:grid-cols-[minmax(0,1fr)_auto] md:items-end">
        <div className="grid gap-2">
          <Label id={`${bookId}-search-title`} htmlFor={`${bookId}-search`} className="text-sm font-semibold">搜索本书</Label>
          <div className="relative max-w-2xl">
            <SiteGlyph kind="search" size={19} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <Input id={`${bookId}-search`} type="search" disabled={!hydrated} aria-describedby={`${bookId}-search-hint`} value={query} onChange={(event) => updateQuery(event.target.value)} placeholder={placeholder} className="pl-10" />
          </div>
        </div>
        <Link href="/knowledge#knowledge-search" prefetch={false} className="text-sm font-medium text-primary hover:underline">搜索全部知识库</Link>
      </div>

      {query.trim() ? results.length ? (
        <div className="divide-y overflow-hidden rounded-lg border bg-surface" aria-live="polite">
          {results.map((item) => {
            const snippet = resultSnippet(item.text, query.trim());
            const bookPath = `/knowledge/books/${bookId}`;
            const href = item.href.startsWith(`${bookPath}#`) ? item.href.slice(bookPath.length) : item.href;
            return (
              <BookReadingLink key={item.id} href={href} data-analytics-event="reading_search" data-analytics-area="library" className="grid min-h-11 gap-1 px-4 py-3 hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-primary">
                <span className="flex flex-wrap items-baseline justify-between gap-2"><strong className="text-sm"><Highlight text={item.title} query={query.trim()} /></strong><span className="text-xs text-muted-foreground">{item.meta}</span></span>
                <span className="text-xs leading-5 text-muted-foreground"><Highlight text={snippet} query={query.trim()} /></span>
              </BookReadingLink>
            );
          })}
        </div>
      ) : <p className="text-sm text-muted-foreground" role="status">没有找到匹配内容，可以尝试结构名称、规则或原书术语。</p> : null}
      <p id={`${bookId}-search-hint`} className="text-xs text-muted-foreground">{hydrated ? "搜索结果仅来自当前图书；关键词会保存在页面地址中。" : "正在加载搜索，正文和页码链接仍可阅读。"}</p>
      <noscript><p className="text-xs text-muted-foreground">书内检索需要 JavaScript；可继续阅读正文和使用页码链接。</p></noscript>
    </section>
  );
}
