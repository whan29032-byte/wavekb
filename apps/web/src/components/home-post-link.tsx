"use client";

import { useId, useRef, type ReactNode } from "react";
import { PencilSimpleLine, X } from "@phosphor-icons/react";
import { Button } from "@wavekb/ui";
import styles from "./home-post-link.module.css";

export function HomePostLink({ children, className }: { children: ReactNode; className?: string }) {
  const id = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const link = useRef<HTMLAnchorElement>(null);
  return (
    <>
      <Button asChild className={className} variant="secondary">
        {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- This opens a dialog. Keep the fallback href and modified clicks native, outside router interception. */}
        <a ref={link} href="/community/idea_sharing/new"
          aria-haspopup="dialog" aria-controls={id}
          onClick={(event) => {
            if (!dialog.current?.showModal || event.defaultPrevented || event.button !== 0
              || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
            event.preventDefault();
            dialog.current.showModal();
            dialog.current.querySelector("a")?.focus({ preventScroll: true });
          }}>
          <PencilSimpleLine size={18} weight="bold" aria-hidden /><span>发帖</span>
        </a>
      </Button>
      <dialog id={id} ref={dialog} aria-labelledby={id + "-title"} className={styles.sheet}
        onClick={(e) => { if (e.target === e.currentTarget) dialog.current?.close(); }}
        onClose={() => link.current?.focus({ preventScroll: true })}>
        <div>
          <div className={styles.header}>
            <strong id={id + "-title"}>选择发帖板块</strong>
            <Button type="button" size="icon" variant="ghost" aria-label="关闭板块选择" onClick={() => dialog.current?.close()}>
              <X size={20} aria-hidden />
            </Button>
          </div>
          {children}
        </div>
      </dialog>
    </>
  );
}
