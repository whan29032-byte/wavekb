"use client";

import { BookOpenText, Books, ChatsCircle, CreditCard, GraduationCap, IdentificationCard, Toolbox } from "@phosphor-icons/react";
import { usePathname } from "next/navigation";
import { ReadingPriorityLink as Link } from "@/components/reading-priority-link";
import { academyNavigationCurrent, academyNavigationForPath, type AcademyNavigationSection } from "@/components/academy-navigation";

const ICONS: Record<AcademyNavigationSection, typeof CreditCard> = {
  academy: CreditCard,
  plans: CreditCard,
  courses: Books,
  mentors: GraduationCap,
  knowledge: BookOpenText,
  community: ChatsCircle,
  tools: Toolbox,
  membership: IdentificationCard,
};

export function SiteNavigation() {
  const pathname = usePathname() ?? "";

  return (
    <nav aria-label="主导航" className="academy-site-navigation">
      {academyNavigationForPath(pathname).map((item) => {
        const Icon = ICONS[item.section];
        const current = academyNavigationCurrent(item, pathname);
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={current}
            className="academy-site-navigation__link"
          >
            <Icon aria-hidden size={20} weight={current ? "fill" : "duotone"} />
            <span>{item.label}</span>
          </Link>
        );
      })}
    </nav>
  );
}
