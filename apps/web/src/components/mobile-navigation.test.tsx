import type { ComponentProps } from "react";
import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { MobileNavigation } from "./mobile-navigation";

const navigationState = vi.hoisted(() => ({ pathname: "/courses" }));

vi.mock("next/navigation", () => ({ usePathname: () => navigationState.pathname }));
vi.mock("next/link", () => ({ default: ({ prefetch, ...props }: ComponentProps<"a"> & { prefetch?: boolean | null }) => { void prefetch; return <a {...props} />; } }));
afterEach(() => {
  cleanup();
  navigationState.pathname = "/courses";
});

it("shows the public menu with subscriptions active on the legacy course URL", () => {
  render(<MobileNavigation />);
  fireEvent.click(screen.getByRole("button", { name: "展开主导航" }));

  const navigation = screen.getByRole("navigation", { name: "移动主导航" });
  expect(within(navigation).getAllByRole("link").map((link) => link.textContent)).toEqual([
    "知识库",
    "社区",
    "工具",
    "订阅",
  ]);
  expect(within(navigation).getByRole("link", { name: "订阅" }).getAttribute("aria-current")).toBe("location");
});

it("closes on Escape and returns focus to the menu trigger", () => {
  render(<MobileNavigation />);
  const trigger = screen.getByRole("button", { name: "展开主导航" });
  trigger.focus();
  fireEvent.click(trigger);
  fireEvent.keyDown(document, { key: "Escape" });

  expect(screen.queryByRole("navigation", { name: "移动主导航" })).toBeNull();
  expect(document.activeElement).toBe(trigger);
});

it.each(["社区", "订阅"])("closes after choosing %s", (name) => {
  render(<MobileNavigation />);
  fireEvent.click(screen.getByRole("button", { name: "展开主导航" }));
  const destination = screen.getByRole("link", { name });
  destination.addEventListener("click", (event) => event.preventDefault());
  fireEvent.click(destination);
  expect(screen.queryByRole("navigation", { name: "移动主导航" })).toBeNull();
});

it.each([
  ["/subscribe", "订阅"],
  ["/courses", "订阅", "location"],
  ["/courses/", "订阅", "location"],
  ["/membership/plans", "订阅", "location"],
  ["/mentors", "订阅", "location"],
  ["/mentors/one", "订阅", "location"],
  ["/tutoring", "订阅", "location"],
  ["/mentor/manage", "订阅", "location"],
  ["/knowledge/unit-ewp-method-nominal-vs-real", "知识库"],
  ["/community/idea_sharing", "社区"],
])("marks exactly one mobile item current at %s", (pathname, expectedLabel, current = "page") => {
  navigationState.pathname = pathname;
  render(<MobileNavigation />);
  fireEvent.click(screen.getByRole("button", { name: "展开主导航" }));

  const navigation = screen.getByRole("navigation", { name: "移动主导航" });
  const currentLinks = within(navigation).getAllByRole("link").filter((link) => link.hasAttribute("aria-current"));
  expect(currentLinks).toHaveLength(1);
  expect(currentLinks[0]?.getAttribute("aria-current")).toBe(current);
  expect(currentLinks[0]?.textContent).toBe(expectedLabel);
});

it("links directly to subscriptions from the public menu", () => {
  navigationState.pathname = "/tools";
  render(<MobileNavigation />);
  fireEvent.click(screen.getByRole("button", { name: "展开主导航" }));
  const navigation = screen.getByRole("navigation", { name: "移动主导航" });
  expect(within(navigation).getAllByRole("link").map((link) => [link.textContent, link.getAttribute("href")])).toEqual([
    ["知识库", "/knowledge"], ["社区", "/community/idea_sharing"], ["工具", "/tools"],
    ["订阅", "/subscribe"],
  ]);
  expect(within(navigation).queryByRole("group")).toBeNull();
});
