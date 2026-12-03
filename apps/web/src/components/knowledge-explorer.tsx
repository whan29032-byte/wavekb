"use client";

import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { SiteGlyph } from "@/components/home-glyph";
import { ReadingPriorityLink as Link } from "@/components/reading-priority-link";
import { Button, Field, Input, Label } from "@wavekb/ui";
import type { LibrarySearchItem } from "@/lib/knowledge/library-search-index";

const subscribeToHydration = () => () => undefined;
const clientHydrationSnapshot = () => true;
const serverHydrationSnapshot = () => false;
const resultLimit = 30;

export function KnowledgeExplorer() {
  const hydrated = useSyncExternalStore(subscribeToHydration, clientHydrationSnapshot, serverHydrationSnapshot);
  const [query, setQuery] = useState("");
  const [items, setItems] = useState<LibrarySearchItem[] | null>(null);
  const [indexError, setIndexError] = useState(false);
  const section = useRef<HTMLElement>(null);
  const searchInput = useRef<HTMLInputElement>(null);
  const request = useRef<AbortController | null>(null);

  useEffect(() => {
    if (window.location.hash === "#knowledge-search") section.current?.focus({ preventScroll: true });
    return () => {
      const active = request.current;
      request.current = null;
      active?.abort();
    };
  }, []);

  async function loadIndex() {
    if (items || request.current) return;
    const controller = new AbortController();
    request.current = controller;
    setIndexError(false);
    const timeout = window.setTimeout(() => controller.abort(), 8_000);
    try {
      const response = await fetch("/api/knowledge/library-index", { credentials: "omit", signal: controller.signal });
      if (!response.ok) throw new Error("Knowledge index unavailable");
      const index = (await response.json()) as LibrarySearchItem[];
      if (!Array.isArray(index) || index.some((item) => typeof item?.id !== "string"
        || typeof item.title !== "string" || typeof item.searchText !== "string")) {
        throw new Error("Invalid knowledge index");
      }
      if (request.current === controller) setItems(index);
    } catch {
      if (request.current === controller) setIndexError(true);
    } finally {
      window.clearTimeout(timeout);
      if (request.current === controller) request.current = null;
    }
  }

  const term = query.trim().toLocaleLowerCase("zh-CN");
  const { results, totalMatches } = useMemo(() => {
    if (!term || !items) return { results: [], totalMatches: 0 };

    const books: LibrarySearchItem[] = [];
    const text: LibrarySearchItem[] = [];
    for (const item of items) {
      if (!item.searchText.includes(term)) continue;
      const bookTitleMatches = item.id.startsWith("book-") && item.title.toLocaleLowerCase("zh-CN").includes(term);
      (bookTitleMatches ? books : text).push(item);
    }
    return { results: [...books, ...text].slice(0, resultLimit), totalMatches: books.length + text.length };
  }, [items, term]);
  let status = "";
  if (term) {
    if (indexError) status = "全文索引暂时无法加载。可以重试，或继续从下方查阅图书。";
    else if (!items) status = "正在加载全文索引…";
    else if (totalMatches > resultLimit) status = `共 ${totalMatches} 条结果，显示前 ${resultLimit} 条。`;
    else if (totalMatches) status = `找到 ${totalMatches} 条结果。`;
    else status = "没有匹配的条目。可以换一个结构名称或规则关键词。";
  }

  return (
    <section ref={section} id="knowledge-search" tabIndex={-1} className="grid min-w-0 scroll-mt-24 gap-3" aria-labelledby="knowledge-explorer-title">
      <Field className="min-w-0">
        <h2 id="knowledge-explorer-title" className="type-editorial text-heading">搜索全部知识库</h2>
        <div className="relative min-w-0">
          <SiteGlyph kind="search" size={19} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <Label htmlFor="knowledge-search-input" className="sr-only">搜索知识标题和正文</Label>
          <Input
            ref={searchInput}
            id="knowledge-search-input"
            type="search"
            disabled={!hydrated}
            aria-describedby="knowledge-search-hint"
            value={query}
            onChange={(event) => {
              const value = event.target.value;
              setQuery(value);
              if (value.trim() && !indexError) void loadIndex();
            }}
            placeholder="例如：锯齿、延长、失效条件"
            className="h-auto min-h-12 min-w-0 py-2 pl-10"
          />
        </div>
        <p id="knowledge-search-hint" className="text-sm leading-relaxed text-muted-foreground">{hydrated ? "可按浪型、规则、章节或书名搜索。" : "正在加载搜索，仍可从下方书架选择图书。"}</p>
      </Field>
      <p role="status" className={status ? "text-sm leading-relaxed text-muted-foreground" : "sr-only"}>{status}</p>
      {term && indexError ? (
        <Button type="button" variant="secondary" className="w-fit" onClick={() => {
          searchInput.current?.focus();
          void loadIndex();
        }}>重试搜索</Button>
      ) : null}
      {results.length ? (
        <ul role="list" className="divide-y divide-border border-y border-border">
          {results.map((item) => (
            <li key={item.id}>
              <Link href={item.href || `/knowledge/${item.id}`} data-analytics-event="reading_search" className="grid min-h-11 min-w-0 items-start gap-1 rounded-control px-2 py-3 [overflow-wrap:anywhere] hover:bg-surface-subtle hover:text-primary sm:grid-cols-[minmax(0,1fr)_minmax(0,16rem)] sm:gap-4">
                <strong className="text-sm font-semibold leading-relaxed">{item.title}</strong>
                <span className="text-xs leading-relaxed text-muted-foreground sm:text-right">{item.label}</span>
              </Link>
            </li>
          ))}
        </ul>
      ) : null}
      <noscript><p className="text-xs text-muted-foreground">全库检索需要 JavaScript；下方图书链接仍可直接使用。</p></noscript>
    </section>
  );
}
