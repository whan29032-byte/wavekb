import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { MobileNavigation } from "./mobile-navigation";
import { SiteHeader } from "./site-header";

const route = vi.hoisted(() => ({ pathname: "/" }));
vi.mock("next/navigation", () => ({ usePathname: () => route.pathname }));
vi.mock("@/components/account-navigation", () => ({ AccountNavigation: () => <span>账户</span> }));
vi.mock("@/components/appearance-settings", () => ({ AppearanceSettings: () => <button type="button">网站外观</button> }));

afterEach(() => { cleanup(); route.pathname = "/"; });

it("uses the approved Academy City wordmark as the site home link", () => {
  render(<SiteHeader />);
  const brand = screen.getByRole("link", { name: "学园都市首页" });
  expect(brand.getAttribute("href")).toBe("/");
  expect(within(brand).getByRole("img", { name: "学园都市 / ACADEMY CITY" }).getAttribute("src")).toContain("academy-city-neon-logo.png");
});

const approvedLinks = [
  ["知识库", "/knowledge"], ["社区", "/community/idea_sharing"], ["工具", "/tools"], ["订阅", "/membership/plans"],
];

it("offers exactly the four approved destinations on desktop", () => {
  render(<SiteHeader />);
  const navigation = screen.getByRole("navigation", { name: "主导航" });
  expect(within(navigation).getAllByRole("link").map((link) => [link.textContent, link.getAttribute("href")])).toEqual(approvedLinks);
});

it("offers the same four approved destinations in the same order on mobile", () => {
  render(<MobileNavigation />);
  fireEvent.click(screen.getByRole("button", { name: "展开主导航" }));
  const navigation = screen.getByRole("navigation", { name: "移动主导航" });
  expect(within(navigation).getAllByRole("link").map((link) => [link.textContent, link.getAttribute("href")])).toEqual(approvedLinks);
});

it("marks the subscription group on mentor pages without treating them as the plans page", () => {
  route.pathname = "/mentors/example";
  render(<SiteHeader />);
  expect(within(screen.getByRole("navigation", { name: "主导航" })).getByRole("link", { name: "订阅" }).getAttribute("aria-current")).toBe("location");
});
