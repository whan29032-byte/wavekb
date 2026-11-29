import { afterEach, expect, it, vi } from "vitest";
import { cleanup, render, screen, within } from "@testing-library/react";
import { SiteHeader } from "./site-header";

const navigationState = vi.hoisted(() => ({ pathname: "/tools" }));

vi.mock("next/navigation", () => ({ usePathname: () => navigationState.pathname }));
vi.mock("@/components/account-navigation", () => ({ AccountNavigation: () => <span>账户</span> }));
vi.mock("@/components/appearance-settings", () => ({ AppearanceSettings: () => <button type="button">网站外观</button> }));

afterEach(() => {
  cleanup();
  navigationState.pathname = "/tools";
});

it("keeps direct knowledge and community links in the shared desktop navigation", () => {
  render(<SiteHeader />);

  expect(screen.getAllByRole("img", { name: "学园都市 / ACADEMY CITY" }).length).toBeGreaterThan(0);
  const navigation = screen.getByRole("navigation", { name: "主导航" });
  const links = within(navigation).getAllByRole("link");
  expect(links.map((link) => [link.textContent, link.getAttribute("href")])).toEqual([
    ["知识库", "/knowledge"],
    ["社区", "/community/idea_sharing"],
    ["工具", "/tools"],
    ["订阅", "/courses"],
  ]);
  expect(within(navigation).getByRole("link", { name: "工具" }).getAttribute("aria-current")).toBe("page");
});

it("keeps account and appearance controls in the responsive site shell", () => {
  render(<SiteHeader />);
  expect(screen.getAllByText("账户").length).toBeGreaterThan(0);
  expect(screen.getAllByRole("button", { name: "网站外观" }).length).toBeGreaterThan(0);
});

it.each([
  ["/membership/plans", "订阅", "location"],
  ["/mentors/one", "订阅", "location"],
  ["/knowledge/unit-ewp-method-nominal-vs-real", "知识库"],
  ["/community/post/demo", "社区"],
])("marks exactly one desktop item current at %s", (pathname, expectedLabel, current = "page") => {
  navigationState.pathname = pathname;
  render(<SiteHeader />);

  const navigation = screen.getByRole("navigation", { name: "主导航" });
  const currentLinks = within(navigation).getAllByRole("link").filter((link) => link.getAttribute("aria-current") === current);
  expect(currentLinks).toHaveLength(1);
  expect(currentLinks[0]?.textContent).toBe(expectedLabel);
});

it("keeps the five commerce section links on the course workspace only", () => {
  navigationState.pathname = "/courses";
  render(<SiteHeader />);
  const navigation = screen.getByRole("navigation", { name: "主导航" });
  expect(within(navigation).getAllByRole("link").map((link) => [link.textContent, link.getAttribute("href")])).toEqual([
    ["订阅", "/membership/plans"], ["课程", "/courses"], ["导师", "/mentors"], ["工具", "/tools"], ["我的会员", "/membership"],
  ]);
  expect(screen.getByRole("banner").getAttribute("data-academy-chrome")).toBe("courses");
});
