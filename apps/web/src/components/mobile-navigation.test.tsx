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

it("uses the original Academy section links in the course menu", () => {
  render(<MobileNavigation />);
  fireEvent.click(screen.getByRole("button", { name: "展开主导航" }));

  const navigation = screen.getByRole("navigation", { name: "移动主导航" });
  expect(within(navigation).getAllByRole("link").map((link) => link.textContent)).toEqual([
    "订阅",
    "课程",
    "导师",
    "工具",
    "我的会员",
  ]);
  expect(within(navigation).getByRole("link", { name: "课程" }).getAttribute("aria-current")).toBe("page");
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
  const mentor = screen.getByRole("link", { name: "导师" });
  mentor.addEventListener("click", (event) => event.preventDefault());
  fireEvent.click(mentor);
  expect(screen.queryByRole("navigation", { name: "移动主导航" })).toBeNull();
});

it.each([
  ["/membership/plans", "订阅", "location"],
  ["/mentors/one", "订阅", "location"],
  ["/membership/profile", "我的会员"],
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
