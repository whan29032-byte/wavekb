"use client";

import { useLayoutEffect, useRef, useState } from "react";
import { ListNumbers, TextAa, TextAlignLeft } from "@phosphor-icons/react";
import { BookReadingLink } from "./book-reading-link";
import styles from "./reading-options.module.css";

export function ReadingOptions() {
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
    <div ref={toolbar} role="group" aria-label="正文排版" className={styles.bar}>
      <BookReadingLink href="#book-navigation"><ListNumbers size={18} aria-hidden />页码导航</BookReadingLink>
      <button type="button" data-size-toggle aria-pressed={large} onClick={() => { keepPage(); setLarge(!large); }}>
        <TextAa size={19} aria-hidden />大字
      </button>
      <button type="button" data-line-toggle aria-pressed={original} onClick={() => { keepPage(); setOriginal(!original); }}>
        <TextAlignLeft size={17} aria-hidden />原换行
      </button>
    </div>
  );
}
