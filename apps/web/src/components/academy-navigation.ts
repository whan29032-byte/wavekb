import type { SiteGlyphKind } from "./home-glyph";

export const MY_MEMBERSHIP = { href: "/membership", label: "我的会员", section: "membership" } as const;

export const MEMBER_ORDER_LINKS = [
  { label: "会员订单", href: "/membership?view=orders#membership-orders" },
  { label: "我的辅导", href: "/tutoring" },
] as const;

export const PUBLIC_ACADEMY_NAVIGATION = [
  { href: "/knowledge", label: "知识库", section: "knowledge" },
  { href: "/community/idea_sharing", label: "社区", section: "community" },
  { href: "/tools", label: "工具", section: "tools" },
  { href: "/subscribe", label: "订阅", section: "subscribe" },
] as const;

export type AcademyNavigationItem = (typeof PUBLIC_ACADEMY_NAVIGATION)[number] | typeof MY_MEMBERSHIP;
export type AcademyNavigationSection = AcademyNavigationItem["section"];

export const ACADEMY_NAVIGATION_GLYPHS = {
  subscribe: "membership",
  knowledge: "library",
  community: "discussion",
  tools: "tools",
  membership: "account",
} satisfies Record<AcademyNavigationSection, SiteGlyphKind>;

const TOOL_ROUTES = ["/tools", "/workbench", "/leaderboard", "/rewards", "/research"];
const SUBSCRIPTION_ROUTES = ["/courses", "/mentors", "/membership/plans", "/tutoring", "/mentor/manage"];

function inside(pathname: string, route: string) {
  return pathname === route || pathname.startsWith(`${route}/`);
}

export function academyNavigationCurrent(item: AcademyNavigationItem, pathname: string): "page" | "location" | undefined {
  if (item.section === "subscribe") {
    if (pathname === item.href || pathname === `${item.href}/`) return "page";
    return inside(pathname, item.href) || SUBSCRIPTION_ROUTES.some((route) => inside(pathname, route)) ? "location" : undefined;
  }
  if (item.section === "membership") {
    return inside(pathname, item.href) && !inside(pathname, "/membership/plans") ? "page" : undefined;
  }
  if (item.section === "community") return inside(pathname, "/community") ? "page" : undefined;
  if (item.section === "tools") return TOOL_ROUTES.some((route) => inside(pathname, route)) ? "page" : undefined;
  return inside(pathname, item.href) ? "page" : undefined;
}
