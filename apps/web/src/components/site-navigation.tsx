"use client";

import { Books, CreditCard, GraduationCap, IdentificationCard, Toolbox } from "@phosphor-icons/react";
import { usePathname } from "next/navigation";
import { ReadingPriorityLink as Link } from "@/components/reading-priority-link";
import { ACADEMY_NAVIGATION, isAcademyNavigationItemActive, type AcademyNavigationSection } from "@/components/academy-navigation";

const ICONS: Record<AcademyNavigationSection, typeof CreditCard> = {
  plans: CreditCard,
  courses: Books,
  mentors: GraduationCap,
  tools: Toolbox,
  membership: IdentificationCard,
};

export function SiteNavigation() {
  const pathname = usePathname() ?? "";

  return (
    <nav aria-label="主导航" className="academy-site-navigation">
      {ACADEMY_NAVIGATION.map((item) => {
        const Icon = ICONS[item.section];
        const active = isAcademyNavigationItemActive(item, pathname);
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? "page" : undefined}
            className="academy-site-navigation__link"
          >
            <Icon aria-hidden size={20} weight={active ? "fill" : "duotone"} />
            <span>{item.label}</span>
          </Link>
        );
      })}
    </nav>
  );
}
