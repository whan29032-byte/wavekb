import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import { KnowledgeExplorer } from "./knowledge-explorer";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

it("keeps SSR search disabled and offers native book links until the interactive search takes over", () => {
  const ssr = new DOMParser().parseFromString(renderToString(<KnowledgeExplorer />), "text/html");
  expect(ssr.querySelector<HTMLInputElement>('input[type="search"]')?.disabled).toBe(true);
  expect(ssr.getElementById("knowledge-search-hint")?.textContent).toContain("仍可从下方书架选择图书");
  expect(ssr.querySelector("noscript")?.textContent).toContain("图书链接仍可直接使用");
  render(<KnowledgeExplorer />);
  expect((screen.getByRole("searchbox", { name: "搜索知识标题和正文" }) as HTMLInputElement).disabled).toBe(false);
});

it("recovers from a failed index request and uses the published label for distilled pages", async () => {
  const index = [{
    id: "chan-theory-complete::page::p0001",
    title: "缠中说禅 CHM 整本文集蒸馏 · 第 1 页",
    kind: "generated",
    label: "蒸馏生成页面",
    href: "/knowledge/books/chan-theory-complete#page-1",
    searchText: "只在蒸馏网页正文中出现的检索词",
  }];
  const fetchIndex = vi.fn()
    .mockResolvedValueOnce(new Response(null, { status: 503 }))
    .mockResolvedValueOnce(Response.json(index));
  vi.stubGlobal("fetch", fetchIndex);
  render(<KnowledgeExplorer />);

  const search = screen.getByRole("searchbox", { name: "搜索知识标题和正文" });
  fireEvent.change(search, { target: { value: "检索词" } });

  const retry = await screen.findByRole("button", { name: "重试搜索" });
  retry.focus();
  fireEvent.click(retry);
  expect(document.activeElement).toBe(search);
  expect(await screen.findByRole("link", { name: /缠中说禅.*蒸馏生成页面/ })).toBeTruthy();
  expect(screen.queryByText("已核验辅助资料")).toBeNull();
  expect(fetchIndex).toHaveBeenCalledTimes(2);
});

it("keeps matching book titles visible above the first page of source matches", async () => {
  const index = Array.from({ length: 30 }, (_, page) => ({
    id: `main::page::${page + 1}`,
    title: `艾略特波浪理论 · 第 ${page + 1} 页`,
    label: "第11版原书文字层提取",
    searchText: "艾略特波浪理论",
  }));
  index.push({ id: "book-natural-law", title: "艾略特波浪理论：自然法则", label: "扩展资料", searchText: "艾略特波浪理论：自然法则" });
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json(index)));
  render(<KnowledgeExplorer />);

  fireEvent.change(screen.getByRole("searchbox"), { target: { value: "艾略特波浪理论" } });
  const [first, second] = await screen.findAllByRole("link");
  expect(first.textContent).toContain("自然法则");
  expect(second.textContent).toContain("第 1 页");
  expect(screen.getByRole("status").textContent).toContain("共 31 条");
});
