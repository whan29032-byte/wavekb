"use client";

import { usePathname } from "next/navigation";
import { SiteGlyph } from "@/components/home-glyph";
import { ReadingPriorityLink as Link } from "@/components/reading-priority-link";
import { ACADEMY_NAVIGATION_GLYPHS, academyNavigationCurrent, academyNavigationForPath } from "@/components/academy-navigation";

export function SiteNavigation() {
  const pathname = usePathname() ?? "";

  return (
    <nav aria-label="主导航" className="academy-site-navigation">
      {academyNavigationForPath(pathname).map((item) => {
        const current = academyNavigationCurrent(item, pathname);
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={current}
            data-analytics-event={item.section === "community" ? "community_open" : undefined}
            className="academy-site-navigation__link"
          >
            <SiteGlyph kind={ACADEMY_NAVIGATION_GLYPHS[item.section]} size={20} />
            <span>{item.label}</span>
          </Link>
        );
      })}
    </nav>
  );
}
