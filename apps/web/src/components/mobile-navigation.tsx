"use client";

import { List, X } from "@phosphor-icons/react";
import { NavigationLinks } from "./site-navigation";
import { useNavigationDisclosure } from "./use-navigation-disclosure";

export function MobileNavigation() {
  const { open, id, close, rootProps, triggerProps } = useNavigationDisclosure();

  return (
    <div {...rootProps} className="lg:hidden">
      <button
        {...triggerProps}
        type="button"
        aria-label={open ? "收起主导航" : "展开主导航"}
        className="grid size-11 cursor-pointer place-items-center rounded-full bg-surface-subtle text-primary transition-colors hover:bg-primary-selected hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
      >
        {open ? <X aria-hidden size={20} /> : <List aria-hidden size={20} />}
      </button>
      {open && (
        <nav id={id} aria-label="移动主导航" className="academy-mobile-navigation">
          <NavigationLinks closePanel={close} />
        </nav>
      )}
    </div>
  );
}
