"use client";

import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { featuredQuestions } from "@/lib/knowledge/featured-questions";
import { SiteGlyph } from "@/components/home-glyph";
import { ReadingPriorityLink as Link } from "@/components/reading-priority-link";
import { Button, Field, Input, Label } from "@wavekb/ui";
import { parseLibraryQuery, prepareLibrarySearch, searchLibraryGroups } from "@/lib/knowledge/library-search";
import type { LibrarySearchItem } from "@/lib/knowledge/library-search-index";
import { resultSnippet } from "@/lib/knowledge/search-text";
import { Highlight } from "./search-highlight";

const subscribeToHydration = () => () => undefined;
const clientHydrationSnapshot = () => true;
const serverHydrationSnapshot = () => false;
const batchSize = 12;

type SearchState = { query: string; limit: number; group?: string; focusId?: string };

function readSearch(): SearchState {
  const empty = { query: "", limit: batchSize };
  if (typeof window === "undefined") return empty;
  const shared = new URLSearchParams(window.location.search).get("q");
  if (shared !== null) return { ...empty, query: shared.slice(0, 80) };
  return window.history.state?.librarySearch ?? empty;
}

// Keep private input on this navigation entry, out of requests and referrers.
function saveSearch(next: SearchState) {
  const url = new URL(window.location.href);
  url.searchParams.delete("q");
  window.history.replaceState({ ...window.history.state, librarySearch: next }, "", url);
}

function ShareSearch({ term }: { term: string }) {
  const [feedback, setFeedback] = useState("");
  async function copyLink() {
    const url = new URL("/knowledge#knowledge-search", window.location.origin);
    url.searchParams.set("q", term);
    try {
      await navigator.clipboard.writeText(url.href);
      setFeedback("已复制含搜索词的链接。");
    } catch {
      setFeedback(url.href);
    }
  }
  return (
    <div className="flex min-w-0 flex-wrap items-center gap-x-2 text-sm text-muted-foreground">
      <Button type="button" variant="ghost" className="min-h-11 text-primary" onClick={copyLink}>复制搜索链接</Button>
      <span aria-live="polite" className="select-all [overflow-wrap:anywhere]">{feedback}</span>
    </div>
  );
}

export function KnowledgeExplorer({ children, embedded = false }: { children?: ReactNode; embedded?: boolean } = {}) {
  const hydrated = useSyncExternalStore(subscribeToHydration, clientHydrationSnapshot, serverHydrationSnapshot);
  const [search, setSearch] = useState<SearchState>(() => embedded ? { query: "", limit: batchSize } : readSearch());
  const { query, limit, group, focusId } = search;
  const [items, setItems] = useState<ReturnType<typeof prepareLibrarySearch> | null>(null);
  const [indexError, setIndexError] = useState(false);
  const section = useRef<HTMLElement>(null);
  const searchInput = useRef<HTMLInputElement>(null);
  const term = hydrated ? query.trim() : "";
  const needIndex = Boolean(term) && !items && !indexError;

  function updateSearch(next: SearchState) {
    if (!embedded) saveSearch(next);
    setSearch(next);
  }

  useEffect(() => {
    if (embedded) {
      if (hydrated) searchInput.current?.focus();
      return;
    }
    if (window.location.hash === "#knowledge-search") section.current?.focus({ preventScroll: true });
    function restoreQuery() {
      setSearch(readSearch());
    }
    window.addEventListener("popstate", restoreQuery);
    return () => window.removeEventListener("popstate", restoreQuery);
  }, [embedded, hydrated]);

  useEffect(() => {
    if (!needIndex) return;
    const controller = new AbortController();
    let active = true;
    const timeout = window.setTimeout(() => controller.abort(), 8_000);
    async function loadIndex() {
      try {
        const response = await fetch("/api/knowledge/library-index", { credentials: "omit", referrerPolicy: "no-referrer", signal: controller.signal });
        if (!response.ok) throw new Error("Knowledge index unavailable");
        const index = (await response.json()) as LibrarySearchItem[];
        if (!Array.isArray(index) || index.some((item) => typeof item?.id !== "string"
          || typeof item.title !== "string" || typeof item.searchText !== "string")) {
          throw new Error("Invalid knowledge index");
        }
        if (active) setItems(prepareLibrarySearch(index));
      } catch {
        if (active) setIndexError(true);
      } finally {
        window.clearTimeout(timeout);
      }
    }
    void loadIndex();
    return () => {
      active = false;
      window.clearTimeout(timeout);
      controller.abort();
    };
  }, [needIndex]);

  useEffect(() => {
    if (items && focusId) document.getElementById(`library-result-${focusId}`)?.focus();
  }, [items, focusId]);

  const parsed = useMemo(() => parseLibraryQuery(term), [term]);
  const groups = useMemo(() => items ? searchLibraryGroups(items, parsed) : [], [items, parsed]);
  const selected = groups.find((entry) => entry.name === group);
  const matches = selected?.items ?? groups.flatMap((entry) => entry.items);
  const results = matches.slice(0, limit);
  let status = "";
  if (term) {
    if (indexError) status = "全文索引暂时无法加载。可以重试，或继续从下方查阅图书。";
    else if (!items) status = "正在加载全文索引…";
    else if (matches.length > limit) status = `共 ${matches.length} 条结果，已显示 ${limit} 条。`;
    else if (matches.length) status = `找到 ${matches.length} 条结果。`;
    else status = "没有匹配的条目。试试更短的关键词，如“锯齿”或“平台”，也可以从下方按书查阅。";
  }

  return (
    <section ref={section} id="knowledge-search" tabIndex={-1} className="grid min-w-0 scroll-mt-24 gap-3" aria-labelledby="knowledge-explorer-title">
      <Field className="min-w-0">
        <h2 id="knowledge-explorer-title" className={embedded ? "type-editorial text-heading pr-11" : "type-editorial text-heading"}>搜索全部知识库</h2>
        <div className="relative min-w-0">
          <SiteGlyph kind="search" size={19} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <Label htmlFor="knowledge-search-input" className="sr-only">搜索知识标题和正文</Label>
          <Input
            ref={searchInput}
            id="knowledge-search-input"
            type="search"
            disabled={!hydrated}
            aria-describedby="knowledge-search-hint"
            maxLength={80}
            value={hydrated ? query : ""}
            onChange={(event) => {
              const value = event.target.value.slice(0, 80);
              updateSearch({ query: value, limit: batchSize });
            }}
            placeholder="如：锯齿和平台有什么区别？"
            className="h-auto min-h-12 min-w-0 py-2 pl-10"
          />
        </div>
        <p id="knowledge-search-hint" className="text-sm leading-relaxed text-muted-foreground">{embedded ? "可搜问题、规则、书名和正文。" : hydrated ? "可搜问题、规则、书名和正文。复制的搜索链接会包含搜索词。" : "正在加载搜索，仍可从下方书架选择图书。"}</p>
      </Field>
      <div className="flex min-w-0 flex-wrap items-center justify-between gap-x-2">
        <p role="status" className={status ? "text-sm leading-relaxed text-muted-foreground" : "sr-only"}>{status}</p>
        {!embedded && matches.length ? <ShareSearch key={term} term={term} /> : null}
      </div>
      {embedded && !term ? (
        <nav aria-label="常见问题" className="grid divide-y divide-border-subtle text-sm">
          {featuredQuestions.map(question => (
            <Link key={question.id} prefetch={false} className="flex min-h-11 items-center hover:text-primary hover:underline" href={`/knowledge/questions/${question.id}`}>
              {question.title}
            </Link>
          ))}
        </nav>
      ) : null}
      {term && items && !results.length ? (
        <Button asChild variant="outline" className="min-h-11 w-fit">
          <Link href="/knowledge/books/elliott-wave-principle-tenth-edition?section=questions#core-questions" referrerPolicy="no-referrer">按问题查阅</Link>
        </Button>
      ) : null}
      {term && indexError ? (
        <Button type="button" variant="secondary" className="w-fit" onClick={() => {
          searchInput.current?.focus();
          setIndexError(false);
        }}>重试搜索</Button>
      ) : null}
      {groups.length > 1 ? (
        <div role="group" aria-label="筛选搜索结果" className="flex flex-wrap gap-1">
          {[{ name: "全部", items: matches }, ...groups].map((entry) => {
            const name = entry.name === "全部" ? undefined : entry.name;
            const active = selected?.name === name;
            return (
              <Button key={entry.name} type="button" aria-pressed={active} variant={active ? "secondary" : "ghost"} className="min-h-11 px-3" onClick={() => updateSearch({ query, group: name, limit: batchSize })}>
                {entry.name}{name ? ` ${entry.items.length}` : ""}
              </Button>
            );
          })}
        </div>
      ) : null}
      {(selected ? [selected] : groups).map((entry) => {
        const visible = results.filter((item) => entry.items.includes(item));
        if (!visible.length) return null;
        return (
          <div key={entry.name} className="grid min-w-0 gap-2">
            <h3 className="text-sm font-semibold">{entry.name}</h3>
            <ul role="list" className="divide-y divide-border border-y border-border">
              {visible.map((item) => (
                <li key={item.id}>
                  <Link
                    id={`library-result-${item.id}`}
                    href={item.href || `/knowledge/${item.id}`}
                    aria-label={`${item.title} ${item.label}`}
                    referrerPolicy="no-referrer"
                    onClick={() => !embedded && saveSearch({ ...search, focusId: item.id })}
                    data-analytics-event="reading_search"
                    className="group grid min-h-11 min-w-0 scroll-mt-24 gap-1 rounded-control px-2 py-3 [overflow-wrap:anywhere] hover:bg-surface-subtle hover:text-primary"
                  >
                    <span className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                      <strong className="text-sm font-semibold leading-relaxed group-hover:underline"><Highlight text={item.title} query={parsed} /></strong>
                      <span className="text-xs leading-relaxed text-muted-foreground">{item.label}</span>
                    </span>
                    <span className="text-sm leading-relaxed text-muted-foreground"><Highlight text={resultSnippet(item.searchText, parsed)} query={parsed} /></span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        );
      })}
      {matches.length > limit ? (
        <Button type="button" variant="secondary" className="min-h-11 justify-self-center" onClick={() => updateSearch({ ...search, limit: limit + batchSize, focusId: matches[limit].id })}>
          查看更多结果（还剩 {matches.length - limit} 条）
        </Button>
      ) : null}
      {children}
      <noscript><p className="text-xs text-muted-foreground">全库检索需要 JavaScript；下方图书链接仍可直接使用。</p></noscript>
    </section>
  );
}
