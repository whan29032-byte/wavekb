import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import { KnowledgeExplorer } from "./knowledge-explorer";

afterEach(() => {
  cleanup();
  window.history.replaceState({}, "", "/knowledge");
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

it.each(["锯齿和平台有什么区别？", "锯齿 平台"])("marks both terms in titles and locates the first text match for %s", async (value) => {
  const index = [
    { id: "q-zigzag-flat", kind: "question", title: "当前调整是锯齿还是平台？", label: "问题路线", searchText: "先数 A 浪。" },
    { id: "source", kind: "generated", title: "第 57 页", label: "原书", searchText: "引言".repeat(80) + "平台与锯齿的比较。" },
    { id: "direct", kind: "core", title: "完整匹配", label: "条目", searchText: "平台" + "背景".repeat(80) + value },
  ];
  vi.stubGlobal("fetch", vi.fn(async () => Response.json(index)));
  render(<KnowledgeExplorer />);
  fireEvent.change(screen.getByRole("searchbox"), { target: { value } });
  const marks = (link: HTMLElement) => Array.from(link.querySelectorAll("mark"), (tag) => tag.textContent);
  const first = await screen.findByRole("link", { name: /当前调整/ });
  expect(marks(first)).toEqual(["锯齿", "平台"]);
  const source = screen.getByRole("link", { name: /第 57 页/ });
  expect(marks(source)).toEqual(["平台", "锯齿"]);
  expect(source.textContent).toContain("平台与锯齿的比较。");
  expect(marks(screen.getByRole("link", { name: /完整匹配/ }))).toEqual([value.replace("？", "")]);
});

it("preserves the original text when split search terms overlap", async () => {
  const index = [{ id: "rule", kind: "core", title: "锯齿形调整浪", label: "规则", searchText: "调整浪的结构。" }];
  vi.stubGlobal("fetch", vi.fn(async () => Response.json(index)));
  render(<KnowledgeExplorer />);
  fireEvent.change(screen.getByRole("searchbox"), { target: { value: "锯齿 齿形" } });
  const link = await screen.findByRole("link");
  expect(link.querySelector("strong")?.textContent).toBe("锯齿形调整浪");
  expect(link.querySelector("mark")?.textContent).toBe("锯齿形");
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
  const more = screen.getByRole("button", { name: /查看更多/ });
  const previousCount = screen.getAllByRole("link").length;
  fireEvent.click(more);
  const links = screen.getAllByRole("link");
  expect(links.length).toBeGreaterThan(previousCount);
  expect(document.activeElement).toBe(links[previousCount]);
  fireEvent.change(screen.getByRole("searchbox"), { target: { value: "未命中" } });
  expect(screen.getByRole("status").textContent).toContain("没有匹配");
  expect(screen.getByRole("link", { name: "按问题查阅" }).getAttribute("href")).toBe("/knowledge/books/elliott-wave-principle-tenth-edition?section=questions#core-questions");
  expect(screen.queryByRole("button", { name: /查看更多/ })).toBeNull();
  fireEvent.change(screen.getByRole("searchbox"), { target: { value: "艾略特波浪理论" } });
  expect(screen.getAllByRole("link")).toHaveLength(previousCount);
});

it("opens shared searches but only puts new terms in links when the visitor chooses to share", async () => {
  window.history.replaceState({}, "", "/knowledge?q=第3浪#knowledge-search");
  const fetchIndex = vi.fn().mockResolvedValue(Response.json([{
    id: "wave-rule", title: "推动浪", kind: "core", label: "规则", searchText: "第三浪不能是最短浪。",
  }]));
  vi.stubGlobal("fetch", fetchIndex);
  render(<KnowledgeExplorer />);
  const result = await screen.findByRole("link", { name: /推动浪/ });
  expect(result.querySelector("mark")?.textContent).toBe("第三浪");
  expect(result.textContent).toContain("第三浪不能是最短浪。");
  expect((screen.getByRole("searchbox") as HTMLInputElement).value).toBe("第3浪");
  fireEvent.change(screen.getByRole("searchbox"), { target: { value: "推动" } });
  expect(window.location.search).toBe("");
  expect(fetchIndex.mock.calls[0][1]).toMatchObject({ referrerPolicy: "no-referrer", credentials: "omit" });
  expect(result.getAttribute("href")).toBe("/knowledge/wave-rule");
  const writeText = vi.fn().mockResolvedValue(undefined);
  vi.stubGlobal("navigator", { clipboard: { writeText } });
  expect(writeText).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "复制搜索链接" }));
  expect(await screen.findByText("已复制含搜索词的链接。")).toBeTruthy();
  expect(new URL(writeText.mock.calls[0][0]).searchParams.get("q")).toBe("推动");
  fireEvent.change(screen.getByRole("searchbox"), { target: { value: "" } });
  expect(window.location.search).toBe("");
  expect(window.location.hash).toBe("#knowledge-search");
  expect(fetchIndex).toHaveBeenCalledTimes(1);
});

it("restores the selected group, expanded batch and result focus on remount", async () => {
  window.history.replaceState({ router: 42 }, "", "/knowledge#knowledge-search");
  const index = Array.from({ length: 32 }, (_, id) => ({
    id: `p${id}`, title: `第 ${id} 页`, kind: "generated", originalPage: id < 30,
    label: id < 30 ? "第11版原书文字层提取" : "蒸馏生成页面", searchText: "锯齿",
  }));
  vi.stubGlobal("fetch", vi.fn(async () => Response.json(index)));
  const view = render(<KnowledgeExplorer />);
  fireEvent.change(screen.getByRole("searchbox"), { target: { value: "锯齿" } });
  fireEvent.click(await screen.findByRole("button", { name: /延伸阅读/ }));
  expect(screen.getAllByRole("link")).toHaveLength(2);
  fireEvent.click(screen.getByRole("button", { name: /原书页/ }));
  fireEvent.click(screen.getByRole("button", { name: /查看更多/ }));
  const link = screen.getByRole("link", { name: /第 18 页/ });
  link.addEventListener("click", (event) => event.preventDefault());
  fireEvent.click(link);
  expect(window.history.state.router).toBe(42);
  view.unmount();
  render(<KnowledgeExplorer />);
  const restored = await screen.findByRole("link", { name: /第 18 页/ });
  // The link mounts before the effect that restores focus after the index loads.
  await waitFor(() => expect(document.activeElement).toBe(restored));
  expect(screen.getByRole("button", { name: /原书页/ }).getAttribute("aria-pressed")).toBe("true");
  expect(screen.getAllByRole("link")).toHaveLength(24);
});
