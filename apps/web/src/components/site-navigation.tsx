"use client";

import { usePathname } from "next/navigation";
import { SiteGlyph } from "@/components/home-glyph";
import { ReadingPriorityLink as Link } from "@/components/reading-priority-link";
import {
  ACADEMY_NAVIGATION_GLYPHS, PUBLIC_ACADEMY_NAVIGATION, academyNavigationCurrent,
} from "./academy-navigation";

export function NavigationLinks({ closePanel }: { closePanel?: () => void }) {
  const pathname = usePathname() ?? "";
  return PUBLIC_ACADEMY_NAVIGATION.map((item) => (
    <Link
      key={item.href}
      href={item.href}
      tabIndex={0}
      aria-current={academyNavigationCurrent(item, pathname)}
      data-analytics-event={item.section === "community" ? "community_open" : undefined}
      onClick={closePanel}
      className={closePanel ? "academy-mobile-navigation__link gap-3" : "academy-site-navigation__link"}
    >
      <SiteGlyph kind={ACADEMY_NAVIGATION_GLYPHS[item.section]} size={20} className={closePanel ? "shrink-0 text-primary" : undefined} />
      <span>{item.label}</span>
    </Link>
  ));
}

export function SiteNavigation() {
  return (
    <nav aria-label="主导航" className="academy-site-navigation">
      <NavigationLinks />
    </nav>
  );
}
