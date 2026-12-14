"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { X } from "@phosphor-icons/react";
import { Button } from "@wavekb/ui";

const KnowledgeExplorer = dynamic(() => import("./knowledge-explorer").then(module => module.KnowledgeExplorer), {
  loading: () => <p role="status">正在打开搜索…</p>,
});

const searchEvent = "wavekb:open-search";

export function HomeSearchLink({ children }: { children: ReactNode }) {
  return (
    <Link prefetch={false} href="/knowledge#knowledge-search" aria-haspopup="dialog" aria-keyshortcuts="Meta+k Control+k"
      onClick={event => {
        if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || event.button !== 0) return;
        // Keep the regular link functional until the search dialog has hydrated.
        if (!window.dispatchEvent(new Event(searchEvent, { cancelable: true }))) event.preventDefault();
      }}>
      {children}
    </Link>
  );
}

export function HomeSearchDialog() {
  const dialog = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    function launch(event: Event) {
      if (!dialog.current || document.querySelector("dialog[open]")) return;
      event.preventDefault();
      dialog.current.showModal();
      setOpen(true);
    }
    function keyboard(event: KeyboardEvent) {
      if (event.defaultPrevented || event.isComposing || event.altKey || event.shiftKey || event.repeat) return;
      if (event.target instanceof HTMLElement && (event.target.isContentEditable || event.target.closest("input,textarea,select"))) return;
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") launch(event);
    }
    window.addEventListener(searchEvent, launch);
    window.addEventListener("keydown", keyboard);
    return () => {
      window.removeEventListener(searchEvent, launch);
      window.removeEventListener("keydown", keyboard);
    };
  }, []);

  return (
    <dialog ref={dialog} aria-label="搜索知识库" className="fixed inset-x-0 top-[8dvh] mx-auto max-h-[84dvh] w-[min(40rem,94vw)] overflow-y-auto overscroll-contain rounded-card border border-border bg-surface p-4 text-foreground shadow-xl backdrop:bg-black/50 sm:p-6"
      onKeyDown={event => {
        // Native search fields consume the first Escape to clear their text.
        if (event.key === "Escape" && !event.nativeEvent.isComposing) {
          event.preventDefault();
          dialog.current?.close();
        }
      }}
      onClickCapture={event => {
        if (event.target instanceof Element && event.target.closest("a[href]") && !event.defaultPrevented
          && !event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey) dialog.current?.close();
      }}
      onClose={() => setOpen(false)}>
      <Button type="button" variant="ghost" aria-label="关闭搜索" className="absolute top-1 right-2 z-10 min-h-11 min-w-11 sm:top-3" onClick={() => dialog.current?.close()}>
        <X aria-hidden size={20} />
      </Button>
      {open && (
        <KnowledgeExplorer embedded>
          <Link prefetch={false} href="/knowledge#book-shelf" className="inline-flex min-h-11 items-center text-sm text-primary underline">按书查阅</Link>
        </KnowledgeExplorer>
      )}
    </dialog>
  );
}
