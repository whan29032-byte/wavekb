import { afterEach, expect, it, vi } from "vitest";
import { cleanup, render, screen, within } from "@testing-library/react";
import { SiteHeader } from "./site-header";

vi.mock("next/navigation", () => ({ usePathname: () => "/tools" }));
vi.mock("@/components/account-navigation", () => ({ AccountNavigation: () => <span>账户</span> }));
vi.mock("@/components/appearance-settings", () => ({ AppearanceSettings: () => <button type="button">网站外观</button> }));

afterEach(cleanup);

it("renders the official brand and the shared five-item desktop navigation", () => {
  render(<SiteHeader />);

  expect(screen.getAllByRole("img", { name: "学园都市 / ACADEMY CITY" }).length).toBeGreaterThan(0);
  const navigation = screen.getByRole("navigation", { name: "主导航" });
  const links = within(navigation).getAllByRole("link");
  expect(links.map((link) => [link.textContent, link.getAttribute("href")])).toEqual([
    ["订阅", "/membership/plans"],
    ["课程", "/courses"],
    ["导师", "/mentors"],
    ["工具", "/tools"],
    ["我的会员", "/membership"],
  ]);
  expect(within(navigation).getByRole("link", { name: "工具" }).getAttribute("aria-current")).toBe("page");
});

it("keeps account and appearance controls in the responsive site shell", () => {
  render(<SiteHeader />);
  expect(screen.getAllByText("账户").length).toBeGreaterThan(0);
  expect(screen.getAllByRole("button", { name: "网站外观" }).length).toBeGreaterThan(0);
});
