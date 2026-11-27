"use client";

import { useEffect, useId, useRef, useState } from "react";
import { List, X } from "@phosphor-icons/react";
import { usePathname } from "next/navigation";
import { ReadingPriorityLink as Link } from "@/components/reading-priority-link";
import { ACADEMY_NAVIGATION, isAcademyNavigationItemActive } from "@/components/academy-navigation";

export function MobileNavigation() {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const id = useId();
  const pathname = usePathname() ?? "";

  useEffect(() => {
    if (!open) return;
    panel.current?.querySelector<HTMLElement>("a")?.focus();
    const dismiss = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
        trigger.current?.focus();
      }
    };
    document.addEventListener("pointerdown", dismiss);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", dismiss);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);

  return (
    <div ref={root} className="lg:hidden">
      <button
        ref={trigger}
        type="button"
        aria-label={open ? "收起主导航" : "展开主导航"}
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen((current) => !current)}
        className="grid size-11 cursor-pointer place-items-center rounded-[var(--radius-control)] text-muted-foreground transition-colors hover:bg-surface-subtle hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
      >
        {open ? <X aria-hidden size={20} /> : <List aria-hidden size={20} />}
      </button>
      {open ? (
        <nav ref={panel} id={id} aria-label="移动主导航" className="academy-mobile-navigation">
          {ACADEMY_NAVIGATION.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              aria-current={isAcademyNavigationItemActive(item, pathname) ? "page" : undefined}
              onClick={() => setOpen(false)}
              className="academy-mobile-navigation__link"
            >
              {item.label}
            </Link>
          ))}
        </nav>
      ) : null}
    </div>
  );
}
