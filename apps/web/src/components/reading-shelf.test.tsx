import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { installBrowserStorage } from "@/test/browser-storage";
import { LearningShelf, ReadingPin, ReadingShelf, rememberPinnedPage } from "./reading-shelf";

const key = "wavekb:reading-shelf:v1";
const book = "/knowledge/books/test";
const area = () => within(screen.getByRole("region", { name: "我的学习" }));

beforeEach(installBrowserStorage);
afterEach(() => {
  cleanup();
  window.history.replaceState({}, "", "/");
  vi.unstubAllGlobals();
});

it("shares only explicit saves with the homepage and updates the selected page in both places", () => {
  window.history.replaceState({}, "", book + "#page-3");
  render(<>
    <div id="page-3" />
    <ReadingPin title="测试原书" href={book} pageCount={8} />
    <ReadingShelf />
    <LearningShelf />
  </>);
  act(() => rememberPinnedPage("test", 4, 8));
  expect(localStorage.getItem(key)).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "存到首页" }));
  expect(area().getByRole("link", { name: /继续阅读/ }).getAttribute("href")).toBe(book + "#page-3");
  act(() => rememberPinnedPage("test", 5, 8));
  expect(area().getByText("第 5 页 / 共 8 页")).toBeDefined();
  expect(screen.getByRole("navigation", { name: "我的阅读清单" }).textContent).toContain("测试原书 · 第 5 页");
  fireEvent.click(screen.getByRole("button", { name: /已存到首页/ }));
  expect(area().queryByRole("link", { name: /继续阅读/ })).toBeNull();
  expect(screen.queryByRole("navigation", { name: "我的阅读清单" })).toBeNull();
});

it("supports bookmarks without a page total and rejects untrusted and private destinations", () => {
  localStorage.setItem(key, JSON.stringify([
    { title: "站外页面", href: "https://example.test" },
    { title: "个人资料", href: "/member/profile" },
    { title: "旧书签 · 第 5 页", href: book + "#page-5" },
    { title: "问题", href: "/knowledge/questions/q-zigzag-flat" },
    { title: "条目", href: "/knowledge/unit-ewp-method-scale" },
    { title: "第四条", href: "/knowledge/extra" },
  ]));
  render(<LearningShelf />);
  expect(area().getAllByRole("listitem")).toHaveLength(3);
  expect(area().getByRole("link", { name: /继续阅读/ }).getAttribute("href")).toBe(book + "#page-5");
  expect(area().queryByText(/站外页面|个人资料|第四条|共 8 页/)).toBeNull();
  act(() => rememberPinnedPage("test", 5, 8));
  expect(area().getByText("第 5 页 / 共 8 页")).toBeDefined();
});

it("shows a usable library link if local storage is inaccessible", () => {
  vi.spyOn(localStorage, "getItem").mockImplementation(() => { throw new Error("storage unavailable"); });
  render(<LearningShelf />);
  expect(area().getByRole("link", { name: "浏览知识库" }).getAttribute("href")).toBe("/knowledge");
  expect(area().queryByRole("list")).toBeNull();
});
