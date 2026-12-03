"use client";

import Image from "next/image";
import { useEffect, useId, useRef, useState, type CSSProperties, type RefObject } from "react";
import { ArrowLeft, ArrowRight, MagnifyingGlassMinus, MagnifyingGlassPlus, X } from "@phosphor-icons/react/dist/ssr";
import { SiteGlyph } from "@/components/home-glyph";
import { Button, Input, Label } from "@wavekb/ui";
import { ReadingPriorityLink as Link } from "@/components/reading-priority-link";
import { trackAnalytics } from "@/lib/analytics/client";
import styles from "./animated-bookshelf.module.css";

export type PreviewPage = { label: string; href: string; image?: string; text: string };
export type ShelfBook = { id: string; title: string; edition: string; cover: string; href: string; pages: PreviewPage[]; totalSpreads: number };
type Turn = { target: number; forward: boolean; pages: PreviewPage[] };

function Paper({ page }: { page?: PreviewPage }) {
  if (!page) return null;
  return page.image ? <Image src={page.image} alt={page.label} fill unoptimized className={styles.scan} /> : (
    <div className={styles.extract}>
      <strong>{page.label}</strong>
      <p>{page.text}</p>
    </div>
  );
}

function TurningPaper({ front, back, slice = 0 }: { front?: PreviewPage; back?: PreviewPage; slice?: number }) {
  // Each hinge carries the next strip, so the sheet bends as its outer edge leads the turn.
  return (
    <div className={styles.turnSlice} style={{ "--slice": slice, "--reverse-slice": 3 - slice } as CSSProperties}>
      <div className={styles.leafFront}><div className={styles.leafArtwork}><Paper page={front} /></div></div>
      <div className={styles.leafBack}><div className={styles.leafArtwork}><Paper page={back} /></div></div>
      {slice < 3 ? <TurningPaper front={front} back={back} slice={slice + 1} /> : null}
    </div>
  );
}

export function BookPreview({ book, triggerRef, variant = "primary", inShelf = false }: {
  book: ShelfBook;
  triggerRef?: RefObject<HTMLButtonElement | null>;
  variant?: "primary" | "outline";
  inShelf?: boolean;
}) {
  const modal = useRef<HTMLDialogElement>(null);
  const ownTrigger = useRef<HTMLButtonElement>(null);
  const jump = useRef<HTMLDetailsElement>(null);
  const jumpTrigger = useRef<HTMLElement>(null);
  const jumpInput = useRef<HTMLInputElement>(null);
  const jumpId = useId();
  const button = triggerRef ?? ownTrigger;
  const gesture = useRef<number | null>(null);
  const activeRequest = useRef<AbortController | null>(null);
  const spreadCache = useRef(new Map<string, PreviewPage[]>());
  const [open, setOpen] = useState(false);
  const [closing, setClosing] = useState(false);
  const [magnified, setMagnified] = useState(false);
  const [spread, setSpread] = useState(0);
  const [currentPages, setCurrentPages] = useState(book.pages);
  const [turn, setTurn] = useState<Turn | null>(null);
  const [loading, setLoading] = useState(false);
  const [failedTarget, setFailedTarget] = useState<number | null>(null);

  useEffect(() => () => activeRequest.current?.abort(), []);

  function cancelLoading() {
    activeRequest.current?.abort();
    activeRequest.current = null;
    setLoading(false);
    setFailedTarget(null);
  }

  function openPreview() {
    cancelLoading();
    setSpread(0);
    setCurrentPages(book.pages);
    setTurn(null);
    setMagnified(false);
    if (jump.current) jump.current.open = false;
    const origin = button.current?.closest("[data-book-camera]")?.querySelector("[data-book-origin]")?.getBoundingClientRect();
    if (origin) modal.current?.style.setProperty("--preview-origin-y", `${origin.top + origin.height / 2}px`);
    modal.current?.showModal();
    setOpen(true);
    if (modal.current?.open) trackAnalytics("reading_start", "library");
  }

  function closePreview() {
    cancelLoading();
    setClosing(true);
    setTurn(null);
  }

  async function gotoSpread(target: number) {
    if (!open || turn || closing || activeRequest.current || target < 0 || target >= book.totalSpreads || target === spread) return;
    setFailedTarget(null);
    const forward = target > spread;
    const key = `${book.id}/${target}`;
    const cached = target === 0 ? book.pages : spreadCache.current.get(key);
    if (cached) {
      setTurn({ forward, target, pages: cached });
      return;
    }

    const request = new AbortController();
    activeRequest.current = request;
    setLoading(true);
    try {
      const response = await fetch(`/api/knowledge/books/${encodeURIComponent(book.id)}/spread/${target}`, { signal: request.signal });
      if (!response.ok) throw new Error("Could not load book spread");
      const { pages } = await response.json() as { pages: PreviewPage[] };
      if (!Array.isArray(pages) || !pages.length) throw new Error("Empty book spread");
      if (activeRequest.current !== request) return;
      spreadCache.current.set(key, pages);
      setTurn({ forward, target, pages });
    } catch {
      if (activeRequest.current === request && !request.signal.aborted) setFailedTarget(target);
    } finally {
      if (activeRequest.current === request) {
        activeRequest.current = null;
        setLoading(false);
      }
    }
  }

  const left = turn && !turn.forward ? turn.pages[0] : currentPages[0];
  const right = turn?.forward ? turn.pages[1] : currentPages[1];
  const turnFront = turn?.forward ? currentPages[1] : turn?.pages[1];
  const turnBack = turn?.forward ? turn.pages[0] : turn ? currentPages[0] : undefined;
  const firstPage = currentPages[0];
  const secondPage = currentPages[1];

  return (<>
    <Button asChild variant={variant}><button ref={button} type="button" aria-haspopup="dialog" onClick={openPreview}><SiteGlyph kind="library" size={19} />翻开试读</button></Button>
    <dialog ref={modal} className={styles.preview} aria-label={`${book.title}试读`} data-in-shelf={inShelf || undefined} data-magnified={magnified || undefined} data-closing={closing || undefined} onCancel={(event) => {
      event.preventDefault();
      closePreview();
    }} onClose={() => {
      cancelLoading();
      setOpen(false);
      setClosing(false);
      button.current?.focus({ preventScroll: true });
    }} onKeyDown={(event) => {
      if (event.target instanceof HTMLInputElement) return;
      const target = event.key === "ArrowLeft" ? spread - 1 : event.key === "ArrowRight" ? spread + 1 : event.key === "Home" ? 0 : event.key === "End" ? book.totalSpreads - 1 : null;
      if (target === null) return;
      event.preventDefault();
      void gotoSpread(target);
    }}>
      {!inShelf && <div className={styles.previewHeader}>
        <h2>{book.title}</h2>
        <Button type="button" variant="ghost" size="icon" aria-label="合上书籍" onClick={closePreview}><X aria-hidden size={22} /></Button>
      </div>}
      {open ? (
        <div className={styles.openStage}>
          <div className={styles.spread} data-book-spread onPointerDown={(event) => {
            if (event.button === 0 && event.isPrimary) gesture.current = event.clientX;
          }} onPointerCancel={() => { gesture.current = null; }} onPointerUp={(event) => {
            if (gesture.current === null) return;
            const distance = event.clientX - gesture.current;
            gesture.current = null;
            const bounds = event.currentTarget.getBoundingClientRect();
            const forward = Math.abs(distance) > 30 ? distance < 0 : event.clientX > bounds.left + bounds.width / 2;
            void gotoSpread(spread + (forward ? 1 : -1));
          }}>
            <div className={`${styles.paper} ${styles.left}`}><Paper page={left} /></div>
            <div className={`${styles.paper} ${styles.right}`}><Paper page={right} /></div>
            <div className={styles.hinge} aria-hidden="true" data-book-hinge onAnimationEnd={(event) => {
              if (event.target === event.currentTarget && closing) modal.current?.close();
            }}>
              <div className={styles.hingeCover}><Image src={book.cover} alt="" fill unoptimized /></div>
              <div className={styles.lining} />
            </div>
            {turn ? (
              <div className={styles.turning} data-forward={turn.forward} aria-hidden="true" onAnimationEnd={(event) => {
                if (event.target !== event.currentTarget) return;
                setSpread(turn.target);
                setCurrentPages(turn.pages);
                setTurn(null);
              }}>
                <TurningPaper front={turnFront} back={turnBack} />
              </div>
            ) : null}
          </div>
        </div>
      ) : null}
      {loading || failedTarget !== null ? <div className={styles.spreadFeedback} role={loading ? undefined : "alert"} aria-live={loading ? "polite" : undefined}>
        {loading ? "正在加载书页…" : <><span>书页暂时无法加载。</span><Button type="button" variant="outline" size="small" onClick={() => {
          if (failedTarget === null) return;
          jumpTrigger.current?.focus();
          void gotoSpread(failedTarget);
        }}>重试</Button></>}
      </div> : null}
      <div className={styles.previewControls}>
        <Button type="button" variant="outline" aria-label="向前翻页" aria-disabled={!spread || !!turn || closing || loading} onClick={() => { void gotoSpread(spread - 1); }}><ArrowLeft aria-hidden size={18} /><span className={styles.controlLabel}>上一页</span></Button>
        <div className={styles.spreadPosition}>
          <span role="status" aria-live="polite">{firstPage?.label}{secondPage ? ` / ${secondPage.label}` : ""}</span>
          <details className={styles.spreadJump} ref={jump} onToggle={(event) => {
            if (event.currentTarget.open) jumpInput.current?.focus();
          }}>
            <summary ref={jumpTrigger} aria-label={`跳转双页组，当前位置 ${spread + 1}，共 ${book.totalSpreads} 组`}>{spread + 1} / {book.totalSpreads}</summary>
            <form onSubmit={(event) => {
              event.preventDefault();
              const target = Number(jumpInput.current?.value);
              if (!Number.isInteger(target) || target < 1 || target > book.totalSpreads) return;
              if (jump.current) jump.current.open = false;
              jumpTrigger.current?.focus();
              void gotoSpread(target - 1);
            }}>
              <Label htmlFor={jumpId}>跳到第几组双页</Label>
              <Input key={spread} ref={jumpInput} id={jumpId} type="number" min={1} max={book.totalSpreads} step={1} required defaultValue={spread + 1} />
              <Button type="submit" variant="secondary">跳转</Button>
            </form>
          </details>
        </div>
        <Button type="button" variant="outline" aria-label="向后翻页" aria-disabled={spread + 1 >= book.totalSpreads || !!turn || closing || loading} onClick={() => { void gotoSpread(spread + 1); }}><span className={styles.controlLabel}>下一页</span><ArrowRight aria-hidden size={18} /></Button>
        <Button type="button" variant="ghost" size="icon" aria-label="放大书页" aria-pressed={magnified} onClick={() => setMagnified(!magnified)}>{magnified ? <MagnifyingGlassMinus aria-hidden size={19} /> : <MagnifyingGlassPlus aria-hidden size={19} />}</Button>
        {open && firstPage ? <Button asChild variant="ghost"><Link href={firstPage.href} prefetch={false} onClick={() => modal.current?.close()}>阅读正文<ArrowRight aria-hidden size={18} /></Link></Button> : null}
        {inShelf && <Button type="button" variant="ghost" size="icon" aria-label="合上书籍" onClick={closePreview}><X aria-hidden size={20} /></Button>}
      </div>
    </dialog>
  </>);
}
