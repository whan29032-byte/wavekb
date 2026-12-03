import type { SiteGlyphKind } from "./home-glyph";

export const ACADEMY_NAVIGATION = [
  { href: "/membership/plans", label: "订阅", section: "plans" },
  { href: "/courses", label: "课程", section: "courses" },
  { href: "/mentors", label: "导师", section: "mentors" },
  { href: "/tools", label: "工具", section: "tools" },
  { href: "/membership", label: "我的会员", section: "membership" },
] as const;

export const PUBLIC_ACADEMY_NAVIGATION = [
  { href: "/knowledge", label: "知识库", section: "knowledge" },
  { href: "/community/idea_sharing", label: "社区", section: "community" },
  ACADEMY_NAVIGATION[3],
  { href: "/courses", label: "订阅", section: "academy" },
] as const;

export type AcademyNavigationItem = (typeof ACADEMY_NAVIGATION | typeof PUBLIC_ACADEMY_NAVIGATION)[number];
export type AcademyNavigationSection = AcademyNavigationItem["section"];

export const ACADEMY_NAVIGATION_GLYPHS = {
  academy: "course",
  plans: "membership",
  courses: "course",
  mentors: "mentor",
  knowledge: "library",
  community: "discussion",
  tools: "tools",
  membership: "account",
} satisfies Record<AcademyNavigationSection, SiteGlyphKind>;

const TOOL_ROUTES = ["/tools", "/workbench", "/leaderboard", "/rewards", "/research"];

export function isAcademyCourseWorkspace(pathname: string) {
  return pathname === "/courses" || pathname === "/courses/";
}

export function academyNavigationForPath(pathname: string) {
  return isAcademyCourseWorkspace(pathname) ? ACADEMY_NAVIGATION : PUBLIC_ACADEMY_NAVIGATION;
}

function inside(pathname: string, route: string) {
  return pathname === route || pathname.startsWith(`${route}/`);
}

export function academyNavigationCurrent(item: AcademyNavigationItem, pathname: string): "page" | "location" | undefined {
  if (item.section === "academy") {
    if (isAcademyCourseWorkspace(pathname)) return "page";
    return ["/membership/plans", "/mentors", "/tutoring", "/mentor/manage"].some((route) => inside(pathname, route))
      ? "location" : undefined;
  }
  if (item.section === "membership") {
    return inside(pathname, item.href) && !inside(pathname, "/membership/plans") ? "page" : undefined;
  }
  if (item.section === "community") return inside(pathname, "/community") ? "page" : undefined;
  if (item.section === "tools") return TOOL_ROUTES.some((route) => inside(pathname, route)) ? "page" : undefined;
  return inside(pathname, item.href) ? "page" : undefined;
}
