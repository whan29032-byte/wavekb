"use client";

import { usePathname } from "next/navigation";
import { publicNavigationCurrent, publicNavigationItems } from "@/components/public-navigation-items";
import { ReadingPriorityLink as Link } from "@/components/reading-priority-link";

export function SiteNavigation() {
  const pathname = usePathname();
  return (
    <nav aria-label="主导航" className="hidden items-center gap-1 lg:flex">
      {publicNavigationItems.map((item) => {
        const Icon = item.icon;
        const current = publicNavigationCurrent(item, pathname);
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={current}
            className={`flex min-h-11 items-center gap-2 rounded-[var(--radius-control)] px-3 py-2 text-sm font-medium transition-colors ${current ? "bg-primary-selected text-primary" : "text-muted-foreground hover:bg-surface-subtle hover:text-foreground"}`}
          >
            <Icon aria-hidden size={18} weight="duotone" />
            <span>{item.label}</span>
          </Link>
        );
      })}
    </nav>
  );
}
