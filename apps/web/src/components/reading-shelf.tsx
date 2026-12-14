"use client";

import Link from "next/link";
import { BookmarkSimple } from "@phosphor-icons/react";
import { type ReactNode, useState, useSyncExternalStore } from "react";

const key = "wavekb:reading-shelf:v1";
const updated = "wavekb:reading-shelf-changed";
type SavedPage = { title: string; href: string };

function subscribe(listener: () => void) {
  window.addEventListener("storage", listener);
  window.addEventListener(updated, listener);
  return () => {
    window.removeEventListener("storage", listener);
    window.removeEventListener(updated, listener);
  };
}

function snapshot() {
  try { return localStorage.getItem(key); }
  catch { return null; }
}

function parseSavedPages(raw: string | null): SavedPage[] {
  if (!raw || raw.length > 5000) return [];
  try {
    const items = JSON.parse(raw);
    if (!Array.isArray(items)) return [];
    return items.filter((item) => typeof item?.title === "string" && typeof item.href === "string"
      && /^\/knowledge\/(?:(?:questions|books)\/)?[a-z0-9-]+(?:#page-[1-9]\d{0,3})?$/.test(item.href)).slice(0, 3);
  } catch { return []; }
}

function useSavedPages() {
  return parseSavedPages(useSyncExternalStore(subscribe, snapshot, () => null));
}

function writeSavedPages(items: SavedPage[]) {
  localStorage.setItem(key, JSON.stringify(items.slice(0, 3)));
  window.dispatchEvent(new Event(updated));
}

export function rememberPinnedPage(bookId: string, page: number) {
  const items = parseSavedPages(snapshot());
  const path = `/knowledge/books/${bookId}`;
  const saved = items.find((item) => item.href.split("#")[0] === path);
  if (!saved || !Number.isInteger(page) || page < 1 || page > 9999) return;
  const href = `${path}#page-${page}`;
  if (items[0] === saved && saved.href === href) return;
  const title = saved.title.replace(/ · 第 \d+ 页$/, "") + ` · 第 ${page} 页`;
  try {
    writeSavedPages([{ href, title }, ...items.filter((item) => item !== saved)]);
  } catch {
    // Storage can become read-only during a session. Navigation must still work.
  }
}

// Save only a reader's explicit choice of public material, never search text or a private path.
export function ReadingPin({ title, href }: SavedPage) {
  const items = useSavedPages();
  const [failed, setFailed] = useState(false);
  const saved = items.find((item) => item.href.split("#")[0] === href);
  function toggle() {
    try {
      const other = items.filter((item) => item.href.split("#")[0] !== href);
      const page = href.startsWith("/knowledge/books/") && /^#page-[1-9]\d{0,3}$/.test(location.hash) && document.getElementById(location.hash.slice(1))
        ? location.hash : "";
      const entry = { href: href + page, title: title.slice(0, 100) + (page ? " · 第 " + page.slice(6) + " 页" : "") };
      writeSavedPages(saved ? other : [entry, ...other]);
      setFailed(false);
    } catch { setFailed(true); }
  }
  return (
    <div className="flex min-w-0 flex-wrap items-center gap-x-3 text-sm">
      <button type="button" onClick={toggle} aria-pressed={Boolean(saved)}
        className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-control font-semibold text-primary hover:underline">
        <BookmarkSimple size={18} weight={saved ? "fill" : "regular"} aria-hidden />
        {saved ? "已存到首页 · 取消" : "存到首页"}
      </button>
      <span role="status" className="text-xs text-muted-foreground">{failed ? "浏览器未允许本机存储。" : saved && href.startsWith("/knowledge/books/") ? "本机保存，翻页时更新页码" : "仅在本机保留最近 3 项"}</span>
    </div>
  );
}

export function ReadingShortcut({ defaultHref, children }: { defaultHref: string; children: ReactNode }) {
  const [latest] = useSavedPages();
  return (
    <Link href={latest?.href ?? defaultHref} prefetch={false} title={latest?.title}>
      {children}<span>{latest ? "继续阅读" : "从第一章读起"}</span>
    </Link>
  );
}

export function ReadingShelf() {
  const items = useSavedPages();
  if (!items.length) return null;
  return (
    <nav aria-label="我的阅读清单" className="mx-auto grid max-w-[78rem] min-w-0 border-b border-border-subtle px-[var(--site-gutter)] py-3 text-left text-foreground md:grid-cols-[auto_minmax(0,1fr)] md:items-center md:gap-6">
      <h2 className="text-sm font-medium text-muted-foreground">本机收藏</h2>
      <div className="grid min-w-0 divide-y divide-border-subtle md:grid-flow-col md:auto-cols-fr md:gap-6 md:divide-y-0">
        {items.map(({ href, title }) => (
          <Link key={href} href={href} prefetch={false} className="inline-flex min-h-11 min-w-0 items-center gap-2 text-sm font-semibold text-primary [overflow-wrap:anywhere] hover:underline">
            <BookmarkSimple size={17} weight="fill" className="shrink-0" aria-hidden /><span className="line-clamp-2">{title}</span>
          </Link>
        ))}
      </div>
    </nav>
  );
}
