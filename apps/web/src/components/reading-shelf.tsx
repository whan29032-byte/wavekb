"use client";

import Link from "next/link";
import { BookmarkSimple } from "@phosphor-icons/react";
import { useState, useSyncExternalStore } from "react";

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

function useSavedPages(): SavedPage[] {
  const raw = useSyncExternalStore(subscribe, snapshot, () => null);
  if (!raw || raw.length > 5000) return [];
  try {
    const items = JSON.parse(raw);
    if (!Array.isArray(items)) return [];
    return items.filter((item) => typeof item?.title === "string" && typeof item.href === "string"
      && /^\/knowledge\/(?:(?:questions|books)\/)?[a-z0-9-]+(?:#page-[1-9]\d{0,3})?$/.test(item.href)).slice(0, 3);
  } catch { return []; }
}

// Save only a reader's explicit choice of public material, never search text or a private path.
export function ReadingPin({ title, href }: SavedPage) {
  const items = useSavedPages();
  const [failed, setFailed] = useState(false);
  const saved = items.some((item) => item.href.split("#")[0] === href);
  function toggle() {
    try {
      const other = items.filter((item) => item.href.split("#")[0] !== href);
      const page = href.startsWith("/knowledge/books/") && /^#page-[1-9]\d{0,3}$/.test(location.hash) && document.getElementById(location.hash.slice(1))
        ? location.hash : "";
      const entry = { href: href + page, title: title.slice(0, 100) + (page ? " · 第 " + page.slice(6) + " 页" : "") };
      localStorage.setItem(key, JSON.stringify(saved ? other : [entry, ...other].slice(0, 3)));
      window.dispatchEvent(new Event(updated));
      setFailed(false);
    } catch { setFailed(true); }
  }
  return (
    <div className="flex min-w-0 flex-wrap items-center gap-x-3 text-sm">
      <button type="button" onClick={toggle} aria-pressed={saved}
        className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-control font-semibold text-primary hover:underline">
        <BookmarkSimple size={18} weight={saved ? "fill" : "regular"} aria-hidden />
        {saved ? "已存到首页 · 取消" : "存到首页"}
      </button>
      <span role="status" className="text-xs text-muted-foreground">{failed ? "浏览器未允许本机存储。" : "仅在本机保留最近 3 项"}</span>
    </div>
  );
}

export function ReadingShelf() {
  const items = useSavedPages();
  if (!items.length) return null;
  return (
    <nav aria-label="我的阅读清单" className="mx-auto grid max-w-5xl min-w-0 gap-2 px-4 py-5 md:px-8">
      <h2 className="font-semibold">继续阅读 <span className="text-sm font-normal text-muted-foreground">仅本机收藏</span></h2>
      <div className="flex flex-wrap gap-x-6">
        {items.map(({ href, title }) => (
          <Link key={href} href={href} prefetch={false} className="inline-flex min-h-11 min-w-0 items-center gap-2 text-sm font-semibold text-primary [overflow-wrap:anywhere] hover:underline">
            <BookmarkSimple size={17} weight="fill" className="shrink-0" aria-hidden />{title}
          </Link>
        ))}
      </div>
    </nav>
  );
}
