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

it("keeps the public menu on phones even on the course page", () => {
  render(<MobileNavigation />);
  fireEvent.click(screen.getByRole("button", { name: "展开主导航" }));

  const navigation = screen.getByRole("navigation", { name: "移动主导航" });
  expect(within(navigation).getAllByRole("link").map((link) => link.textContent)).toEqual([
    "知识库",
    "社区",
    "工具",
    "订阅",
  ]);
  expect(within(navigation).getByRole("link", { name: "订阅" }).getAttribute("aria-current")).toBe("page");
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

it("closes after a navigation choice", () => {
  render(<MobileNavigation />);
  fireEvent.click(screen.getByRole("button", { name: "展开主导航" }));
  const community = screen.getByRole("link", { name: "社区" });
  community.addEventListener("click", (event) => event.preventDefault());
  fireEvent.click(community);
  expect(screen.queryByRole("navigation", { name: "移动主导航" })).toBeNull();
});

it.each([
  ["/membership/plans", "订阅", "location"],
  ["/mentors/one", "订阅", "location"],
  ["/knowledge/unit-ewp-method-nominal-vs-real", "知识库"],
  ["/community/idea_sharing", "社区"],
])("marks exactly one mobile item current at %s", (pathname, expectedLabel, current = "page") => {
  navigationState.pathname = pathname;
  render(<MobileNavigation />);
  fireEvent.click(screen.getByRole("button", { name: "展开主导航" }));

  const navigation = screen.getByRole("navigation", { name: "移动主导航" });
  const currentLinks = within(navigation).getAllByRole("link").filter((link) => link.getAttribute("aria-current") === current);
  expect(currentLinks).toHaveLength(1);
  expect(currentLinks[0]?.textContent).toBe(expectedLabel);
});

it("shows just the four public destinations outside of the course workspace", () => {
  navigationState.pathname = "/tools";
  render(<MobileNavigation />);
  fireEvent.click(screen.getByRole("button", { name: "展开主导航" }));
  const navigation = screen.getByRole("navigation", { name: "移动主导航" });
  expect(within(navigation).getAllByRole("link").map((link) => [link.textContent, link.getAttribute("href")])).toEqual([
    ["知识库", "/knowledge"], ["社区", "/community/idea_sharing"], ["工具", "/tools"], ["订阅", "/courses"],
  ]);
});
