import type { ComponentPropsWithRef } from "react";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { StartPost } from "./home-community";

// Reproduce a router adapter that consumes navigation before calling the user's handler.
vi.mock("next/link", () => ({
  default: ({ href, ref, onClick, children }: ComponentPropsWithRef<"a">) => (
    <a href={href} ref={ref} onClick={(event) => { event.preventDefault(); onClick?.(event); }}>{children}</a>
  ),
}));

afterEach(cleanup);

function setup() {
  const { container } = render(<StartPost />);
  const post = screen.getByRole("link", { name: "发帖" });
  const dialog = container.querySelector("dialog")!;
  dialog.showModal = () => { dialog.open = true; };
  dialog.close = () => { dialog.open = false; fireEvent(dialog, new Event("close")); };
  return { post, dialog };
}

// Observe the browser's default action after React has handled the click, without navigating jsdom.
function clickWouldNavigate(link: HTMLElement, options: MouseEventInit = {}) {
  let navigates = false;
  document.addEventListener("click", (event) => {
    navigates = !event.defaultPrevented;
    event.preventDefault();
  }, { once: true });
  fireEvent.click(link, options);
  return navigates;
}

it.each([0, 1])("opens all four board choices and restores focus for click detail %i", (detail) => {
  const { post, dialog } = setup();
  post.focus();
  expect(clickWouldNavigate(post, { detail })).toBe(false);
  expect(dialog.open).toBe(true);
  expect(post.getAttribute("aria-haspopup")).toBe("dialog");
  expect(post.getAttribute("aria-controls")).toBe(dialog.id);
  const sheet = screen.getByRole("dialog", { name: "选择发帖板块" });
  const links = within(sheet).getAllByRole("link");
  expect(links.map((link) => link.getAttribute("href"))).toEqual([
    "/community/case_submission/new", "/community/idea_sharing/new",
    "/community/video_sharing/new", "/community/question_answers/new",
  ]);
  expect(document.activeElement).toBe(links[0]);
  fireEvent.click(within(sheet).getByRole("button", { name: "关闭板块选择" }));
  expect(dialog.open).toBe(false);
  expect(document.activeElement).toBe(post);
});

it("preserves the default post destination for modified clicks and browsers without modal support", () => {
  const { post, dialog } = setup();
  expect(post.getAttribute("href")).toBe("/community/idea_sharing/new");
  for (const options of [{ ctrlKey: true }, { metaKey: true }, { shiftKey: true }, { altKey: true }, { button: 1 }]) {
    expect(clickWouldNavigate(post, options)).toBe(true);
  }
  Object.defineProperty(dialog, "showModal", { value: undefined });
  expect(clickWouldNavigate(post)).toBe(true);
  expect(dialog.open).toBe(false);
});

it("respects clicks canceled before the trigger handles them", () => {
  const { post, dialog } = setup();
  post.addEventListener("click", (event) => event.preventDefault(), { once: true });
  expect(clickWouldNavigate(post)).toBe(false);
  expect(dialog.open).toBe(false);
});
