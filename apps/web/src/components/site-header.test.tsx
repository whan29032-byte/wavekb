import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { SiteHeader } from "./site-header";

const navigationState = vi.hoisted(() => ({ pathname: "/tools" }));

vi.mock("next/navigation", () => ({ usePathname: () => navigationState.pathname }));
vi.mock("@/components/account-navigation", () => ({ AccountNavigation: () => <span>账户</span> }));
vi.mock("@/components/appearance-settings", () => ({ AppearanceSettings: () => <button type="button">网站外观</button> }));

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  navigationState.pathname = "/tools";
});

const publicLinks = [
  ["知识库", "/knowledge"], ["社区", "/community/idea_sharing"], ["工具", "/tools"],
  ["订阅", "/subscribe"],
];

function destinations(navigation: HTMLElement) {
  return within(navigation).getAllByRole("link").map((link) => [link.getAttribute("aria-label") ?? link.textContent, link.getAttribute("href")]);
}

it("keeps four direct desktop links with a single subscription entry", () => {
  render(<SiteHeader />);
  const home = screen.getByRole("link", { name: "学园都市首页" });
  expect(within(home).getByRole("img", { name: "学园都市 / ACADEMY CITY" })).toBeDefined();
  const navigation = screen.getByRole("navigation", { name: "主导航" });
  expect(destinations(navigation)).toEqual(publicLinks);
  expect(within(navigation).getByRole("link", { name: "工具" }).getAttribute("aria-current")).toBe("page");
  expect(within(navigation).queryByRole("button")).toBeNull();
});

it("uses the in-page community shortcut and keeps the same four labels in the landing dialog", () => {
  navigationState.pathname = "/";
  vi.stubGlobal("requestAnimationFrame", () => 1);
  vi.stubGlobal("cancelAnimationFrame", () => {});
  render(<SiteHeader />);
  const shortcuts = screen.getByRole("navigation", { name: "首页快捷导航" });
  expect(destinations(shortcuts)).toEqual(publicLinks.map(([label, href]) => [label, label === "社区" ? "#home-community" : href]));
  const dialog = screen.getByRole("banner").querySelector("dialog")!;
  dialog.showModal = () => { dialog.open = true; };
  fireEvent.click(screen.getByRole("button", { name: "展开主导航" }));
  const navigation = within(dialog).getByRole("navigation", { name: "主导航" });
  expect(destinations(navigation)).toEqual(publicLinks);
  expect(document.activeElement).toBe(within(navigation).getByRole("link", { name: "知识库" }));
  expect(within(navigation).getByRole("link", { name: "订阅" }).textContent).toBe("SUBSCRIBE订阅");
});

it("keeps account and appearance controls in the responsive site shell", () => {
  render(<SiteHeader />);
  expect(screen.getAllByText("账户").length).toBeGreaterThan(0);
  expect(screen.getAllByRole("button", { name: "网站外观" }).length).toBeGreaterThan(0);
});

it.each([
  ["/subscribe", "订阅"],
  ["/subscribe/", "订阅"],
  ["/courses", "订阅", "location"],
  ["/courses/", "订阅", "location"],
  ["/membership/plans", "订阅", "location"],
  ["/mentors", "订阅", "location"],
  ["/mentors/one", "订阅", "location"],
  ["/mentor/manage", "订阅", "location"],
  ["/tutoring/one", "订阅", "location"],
  ["/knowledge/unit-ewp-method-nominal-vs-real", "知识库"],
  ["/community/post/demo", "社区"],
])("marks exactly one desktop item current at %s", (pathname, expectedLabel, current = "page") => {
  navigationState.pathname = pathname;
  render(<SiteHeader />);
  const navigation = screen.getByRole("navigation", { name: "主导航" });
  const currentLinks = navigation.querySelectorAll("[aria-current]");
  expect(currentLinks).toHaveLength(1);
  expect(currentLinks[0]?.getAttribute("aria-current")).toBe(current);
  expect(currentLinks[0]?.textContent).toBe(expectedLabel);
});

it("keeps the private account separate from the subscription landing page", () => {
  navigationState.pathname = "/membership";
  render(<SiteHeader />);
  const navigation = screen.getByRole("navigation", { name: "主导航" });
  expect(within(navigation).getByRole("link", { name: "订阅" }).hasAttribute("aria-current")).toBe(false);
});

it("keeps the shared top navigation on the legacy course URL", () => {
  navigationState.pathname = "/courses";
  render(<SiteHeader />);
  const navigation = screen.getByRole("navigation", { name: "主导航" });
  expect(destinations(navigation)).toEqual(publicLinks);
  expect(screen.getByRole("banner").getAttribute("data-academy-chrome")).toBe("top");
});
