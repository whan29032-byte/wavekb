import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";
import { ACADEMY_BRAND_NAME, AcademyBrand } from "./academy-brand";
import { MY_MEMBERSHIP, PUBLIC_ACADEMY_NAVIGATION, academyNavigationCurrent } from "./academy-navigation";

afterEach(cleanup);

it("renders a bilingual wordmark with a scalable crystal and keeps the accessible home link", () => {
  render(<AcademyBrand />);
  const brand = screen.getByRole("link", { name: "学园都市首页" });
  expect(brand.getAttribute("href")).toBe("/");
  const logo = screen.getByRole("img", { name: ACADEMY_BRAND_NAME });
  expect(brand.contains(logo)).toBe(true);
  expect(logo.tagName.toLowerCase()).toBe("svg");
  expect(logo.getAttribute("viewBox")).toBe("0 0 40 40");
  expect(brand.querySelector("img")).toBeNull();
  expect(brand.querySelector("[lang=en]")?.textContent).toBe("ACADEMY CITY");
  expect(brand.querySelector(".academy-brand__name")?.textContent).toBe("学园都市");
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
