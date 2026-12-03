"use client";

import Image from "next/image";
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from "react";
import { ArrowLeft, ArrowRight } from "@phosphor-icons/react/dist/ssr";
import { Button } from "@wavekb/ui";
import { ReadingPriorityLink as Link } from "@/components/reading-priority-link";
import { BookPreview, type ShelfBook } from "./book-preview";
import styles from "./animated-bookshelf.module.css";

function railTitle(title: string) {
  return (title.split(/：| · /).at(-1) ?? title).replace(/（[^）]+）$/, "");
}

export function AnimatedBookshelf({ books }: { books: ShelfBook[] }) {
  const track = useRef<HTMLElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const titleStrip = useRef<HTMLDivElement>(null);
  const openButton = useRef<HTMLButtonElement>(null);
  const titleButtons = useRef<(HTMLButtonElement | null)[]>([]);
  const drag = useRef<{ pointer: number; start: number; moved: boolean } | null>(null);
  const dragged = useRef(false);
  const [selected, setSelected] = useState(0);
  const [spines, setSpines] = useState(false);
  const book = books[selected]!;
  const railOrder = [books.length - 1, ...books.map((_, index) => index), 0];

  useLayoutEffect(() => {
    const strip = titleStrip.current;
    const active = titleButtons.current[selected];
    if (!strip || !active) return;
    const center = () => strip.style.setProperty("--active-title-center", `${active.offsetLeft + active.offsetWidth / 2}px`);
    const resize = new ResizeObserver(center);
    resize.observe(strip);
    resize.observe(active);
    center();
    return () => { resize.disconnect(); };
  }, [selected]);

  useEffect(() => {
    const container = track.current;
    const panel = stage.current;
    if (!container || !panel) return;
    let frame = 0;
    const update = () => {
      frame = 0;
      const range = container.offsetHeight - panel.offsetHeight;
      const top = parseFloat(getComputedStyle(panel).top) || 0;
      const progress = range > 1 ? Math.min(1, Math.max(0, (top - container.getBoundingClientRect().top) / range)) : 0;
      panel.style.setProperty("--scroll-progress", String(progress));
      panel.dataset.scrollSpines = progress > .2 ? "true" : "false";
    };
    const schedule = () => { if (!frame) frame = requestAnimationFrame(update); };
    schedule();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
    };
  }, []);

  function select(index: number) {
    const next = Math.min(books.length - 1, Math.max(0, index));
    if (next === selected) return;
    if (titleStrip.current) titleStrip.current.dataset.interactive = "true";
    setSelected(next);
  }

  function browseWithKeyboard(event: KeyboardEvent<HTMLDivElement>) {
    const next = event.key === "Home" ? 0 : event.key === "End" ? books.length - 1 : event.key === "ArrowLeft" ? selected - 1 : event.key === "ArrowRight" ? selected + 1 : null;
    if (next === null) return;
    event.preventDefault();
    const bounded = Math.min(books.length - 1, Math.max(0, next));
    select(bounded);
    titleButtons.current[bounded]?.focus({ preventScroll: true });
  }

  function startDrag(event: PointerEvent<HTMLDivElement>) {
    if (!event.isPrimary || event.button !== 0) return;
    dragged.current = false;
    drag.current = { pointer: event.pointerId, start: event.clientX, moved: false };
  }

  function moveDrag(event: PointerEvent<HTMLDivElement>) {
    const current = drag.current;
    if (!current || current.pointer !== event.pointerId) return;
    const distance = event.clientX - current.start;
    if (!current.moved && Math.abs(distance) > 8) {
      current.moved = true;
      dragged.current = true;
      event.currentTarget.setPointerCapture(event.pointerId);
      event.currentTarget.dataset.dragging = "true";
    }
    if (current.moved) event.currentTarget.style.setProperty("--drag-x", `${distance * .45}px`);
  }

  function finishDrag(event: PointerEvent<HTMLDivElement>) {
    const current = drag.current;
    if (!current || current.pointer !== event.pointerId) return;
    drag.current = null;
    delete event.currentTarget.dataset.dragging;
    event.currentTarget.style.removeProperty("--drag-x");
    const distance = event.clientX - current.start;
    if (event.type === "pointerup" && current.moved && Math.abs(distance) >= 35) select(selected + (distance < 0 ? 1 : -1));
  }

  return (
    <section ref={track} className={styles.track} aria-label="立体书架">
      <div ref={stage} className={styles.stage} data-spines={spines || undefined} data-book-camera>
        <div className={styles.titleRail}>
          <div ref={titleStrip} role="group" aria-label="选择图书" className={styles.titles} onKeyDown={browseWithKeyboard}>
            {railOrder.map((index, slot) => {
              const entry = books[index]!;
              const edge = slot === 0 || slot === railOrder.length - 1;
              return <button key={slot} ref={edge ? undefined : (element) => { titleButtons.current[index] = element; }} type="button" aria-hidden={edge || undefined} tabIndex={edge ? -1 : undefined} aria-pressed={edge ? undefined : selected === index} title={entry.title} onClick={() => select(index)}>
                <span aria-hidden="true" className={styles.titleLabel}>{railTitle(entry.title)}</span><span className="sr-only">{entry.title}</span>
              </button>;
            })}
          </div>
        </div>
        <div className={styles.scene} aria-hidden="true" data-book-shelf onPointerDown={startDrag} onPointerMove={moveDrag} onPointerUp={finishDrag} onPointerCancel={finishDrag}>
          {books.map((entry, index) => (
            <div key={entry.id} className={styles.slot} data-selected={selected === index || undefined} style={{ "--relative-slot": index - selected, "--shelf-side": Math.sign(index - selected) } as CSSProperties}>
              <button type="button" className={styles.volume} tabIndex={-1} aria-label={entry.title} onMouseDown={(event) => event.preventDefault()} onClick={() => {
                if (dragged.current) return;
                if (index === selected) openButton.current?.click();
                else select(index);
              }}>
                <span className={styles.front} data-book-origin={selected === index || undefined}><Image src={entry.cover} alt="" fill unoptimized draggable={false} loading={index === 0 ? "eager" : "lazy"} /></span>
                <span className={styles.spine} aria-hidden="true">{entry.title}</span>
                <span className={styles.block} aria-hidden="true" />
              </button>
            </div>
          ))}
        </div>
        <div className={styles.dock}>
          <div className={styles.actions}>
            <BookPreview book={book} triggerRef={openButton} inShelf />
            <Button asChild variant="secondary"><Link href={book.href} prefetch={false}>查看详情</Link></Button>
          </div>
          <nav className={styles.browse} aria-label="浏览书架">
            <div className={styles.selection}>
              <Button type="button" variant="ghost" size="icon" aria-label="上一本" disabled={selected === 0} onClick={() => select(selected - 1)}><ArrowLeft aria-hidden size={16} /></Button>
              <p role="status">{selected + 1} / {books.length}</p>
              <Button type="button" variant="ghost" size="icon" aria-label="下一本" disabled={selected === books.length - 1} onClick={() => select(selected + 1)}><ArrowRight aria-hidden size={16} /></Button>
            </div>
            <div className={styles.browseOptions}>
              <Button type="button" variant="ghost" aria-pressed={spines} onClick={() => setSpines(!spines)}>书脊视图</Button>
              <Button asChild variant="ghost"><a href="#book-catalog">全部图书</a></Button>
            </div>
          </nav>
        </div>
      </div>

    </section>
  );
}
