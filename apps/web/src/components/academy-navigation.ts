export const ACADEMY_NAVIGATION = [
  { href: "/membership/plans", label: "订阅", section: "plans" },
  { href: "/courses", label: "课程", section: "courses" },
  { href: "/mentors", label: "导师", section: "mentors" },
  { href: "/tools", label: "工具", section: "tools" },
  { href: "/membership", label: "我的会员", section: "membership" },
] as const;

export type AcademyNavigationItem = (typeof ACADEMY_NAVIGATION)[number];
export type AcademyNavigationSection = AcademyNavigationItem["section"];

const TOOL_ROUTES = ["/tools", "/knowledge", "/community", "/workbench", "/leaderboard", "/rewards", "/research"];

export function isAcademyNavigationItemActive(item: AcademyNavigationItem, pathname: string) {
  if (item.section === "plans") return pathname === item.href || pathname.startsWith(`${item.href}/`);
  if (item.section === "membership") {
    const isMembershipRoute = pathname === item.href || pathname.startsWith(`${item.href}/`);
    const isPlansRoute = pathname === "/membership/plans" || pathname.startsWith("/membership/plans/");
    return isMembershipRoute && !isPlansRoute;
  }
  if (item.section === "mentors") return pathname === item.href || pathname.startsWith(`${item.href}/`) || pathname.startsWith("/tutoring");
  if (item.section === "tools") return TOOL_ROUTES.some((route) => pathname === route || pathname.startsWith(`${route}/`));
  return pathname === item.href || pathname.startsWith(`${item.href}/`);
}
