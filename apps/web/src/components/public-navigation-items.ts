import { BookOpenText, ChatsCircle, CreditCard, Toolbox } from "@phosphor-icons/react";

export const publicNavigationItems = [
  { href: "/knowledge", label: "知识库", icon: BookOpenText, sections: ["/knowledge"] },
  { href: "/community/idea_sharing", label: "社区", icon: ChatsCircle, sections: ["/community"] },
  { href: "/tools", label: "工具", icon: Toolbox, sections: ["/tools"] },
  { href: "/membership/plans", label: "订阅", icon: CreditCard, sections: ["/membership", "/mentors", "/tutoring"] },
] as const;

export function publicNavigationCurrent(
  item: (typeof publicNavigationItems)[number],
  pathname: string | null,
): "page" | "location" | undefined {
  if (!pathname) return undefined;
  if (pathname === item.href) return "page";
  if (!item.sections.some((root) => pathname === root || pathname.startsWith(`${root}/`))) return undefined;
  return item.href === "/membership/plans" ? "location" : "page";
}
