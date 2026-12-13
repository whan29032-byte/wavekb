"use client";

import { useEffect, useId, useRef, useState, type FocusEvent } from "react";

export function useNavigationDisclosure() {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const id = useId();

  useEffect(() => {
    if (!open) return;
    root.current?.querySelector("a")?.focus();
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

  function onBlur(event: FocusEvent<HTMLDivElement>) {
    // WebKit may clear focus before delivering a click inside the menu.
    if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) setOpen(false);
  }

  return {
    open, id, close: () => setOpen(false),
    rootProps: { ref: root, onBlur },
    triggerProps: {
      ref: trigger,
      "aria-expanded": open,
      "aria-controls": open ? id : undefined,
      onClick: () => setOpen((current) => !current),
    },
  };
}
