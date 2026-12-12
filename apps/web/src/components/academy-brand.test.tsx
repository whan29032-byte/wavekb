import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";
import { ACADEMY_NAV_LOGO } from "@/lib/academy-logo";
import { ACADEMY_BRAND_NAME, AcademyBrand } from "./academy-brand";
import { MY_MEMBERSHIP, PUBLIC_ACADEMY_NAVIGATION, academyNavigationCurrent } from "./academy-navigation";

afterEach(cleanup);

it("uses the supplied bilingual logo and keeps the accessible home link", () => {
  render(<AcademyBrand />);
  const brand = screen.getByRole("link", { name: "学园都市首页" });
  expect(brand.getAttribute("href")).toBe("/");
  const logo = screen.getByRole("img", { name: ACADEMY_BRAND_NAME });
  expect(brand.contains(logo)).toBe(true);
  expect(logo.getAttribute("src")).toBe(ACADEMY_NAV_LOGO.src);
  expect(logo.getAttribute("width")).toBe(String(ACADEMY_NAV_LOGO.width));
  expect(logo.getAttribute("height")).toBe(String(ACADEMY_NAV_LOGO.height));
  expect(brand.querySelector("svg")).toBeNull();
});

it("keeps the public destinations separate from the private membership shortcut", () => {
  expect(PUBLIC_ACADEMY_NAVIGATION).toEqual([
    { href: "/knowledge", label: "知识库", section: "knowledge" },
    { href: "/community/idea_sharing", label: "社区", section: "community" },
    { href: "/tools", label: "工具", section: "tools" },
    { href: "/subscribe", label: "订阅", section: "subscribe" },
  ]);
  expect(MY_MEMBERSHIP).toEqual({ href: "/membership", label: "我的会员", section: "membership" });
});

it.each([
  ["/subscribe", "订阅"],
  ["/membership/plans", "订阅"],
  ["/membership/plans/yearly", "订阅"],
  ["/membership", "我的会员"],
  ["/membership/orders", "我的会员"],
  ["/mentors/teacher", "订阅"],
  ["/courses", "订阅"],
  ["/courses/", "订阅"],
])("selects just one section at %s", (pathname, expected) => {
  const active = [...PUBLIC_ACADEMY_NAVIGATION, MY_MEMBERSHIP].filter((item) => academyNavigationCurrent(item, pathname));
  expect(active.map(({ label }) => label)).toEqual([expected]);
});
