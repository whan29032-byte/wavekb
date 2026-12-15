import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { isValidElement, type ReactElement } from "react";
import { knowledgeData } from "@wavekb/knowledge";
import { KnowledgeExplorer } from "@/components/knowledge-explorer";
import { GET } from "@/app/api/knowledge/library-index/route";
import { SOURCE_BOOK_ID, UNIT_BOOK_ID } from "@/lib/knowledge/book-catalog";
import { featuredQuestions } from "@/lib/knowledge/featured-questions";
import { prepareLibrarySearch, searchLibrary } from "@/lib/knowledge/library-search";
import type { LibrarySearchItem } from "@/lib/knowledge/library-search-index";
import KnowledgePage from "./page";

afterEach(() => {
  cleanup();
  window.history.replaceState({}, "", "/knowledge");
  vi.unstubAllGlobals();
});

describe("knowledge library landing page", () => {
  it("keeps full-text search data out of the initial page", () => {
    const explorer = KnowledgePage().props.children.find((child: unknown) => isValidElement(child) && child.type === KnowledgeExplorer) as ReactElement;
    expect(explorer.props).not.toHaveProperty("items");
  });

  it("serves every migrated article and searchable source page in catalog priority order", async () => {
    const response = GET();
    expect(response.headers.get("content-type")).toContain("application/json");
    expect(response.headers.get("cache-control")).toBe("public, max-age=300, s-maxage=300, must-revalidate");
    const items = (await response.json()) as LibrarySearchItem[];
    const data = knowledgeData();
    const ids = new Set(items.map((item) => item.id));
    expect(ids.size).toBe(items.length);
    expect(items).toHaveLength(data.pages.length + data.questions.length + 4 + 315 + 36 + 25);
    for (const page of data.pages) expect(ids.has(page.id)).toBe(true);
    expect(items[0].id).toBe(`book-${SOURCE_BOOK_ID}`);
    expect(items[1].href).toBe(`/knowledge/books/${SOURCE_BOOK_ID}#page-4`);
    expect(items[1].label).toBe("第11版原书文字层提取 · 未逐页核验");
    const lastOriginal = items.findIndex((item) => item.href === `/knowledge/books/${SOURCE_BOOK_ID}#page-319`);
    expect(items[lastOriginal + 1].id).toBe("book-elliott-wave-principle-tenth-edition");
    for (const book of data.library.books) for (const page of book.text_pages) {
      const found = items.find((item) => item.href === `/knowledge/books/${book.id}#page-${page.page}`);
      expect(Boolean(found)).toBe(page.extraction?.status !== "image_only");
    }
  });

  it("opens every existing question and every home wording as the first result", async () => {
    const index = prepareLibrarySearch(await GET().json());
    const questions = knowledgeData().questions;
    expect(questions).toHaveLength(18);
    for (const { id, question } of questions) {
      expect(searchLibrary(index, question)[0]?.href).toBe(`/knowledge/questions/${id}`);
    }
    for (const { id, title } of featuredQuestions) {
      const hits = searchLibrary(index, title.replace("？", " ? "));
      expect(hits[0]?.href).toBe(`/knowledge/questions/${id}`);
      expect(hits.filter((item) => item.href === hits[0].href)).toHaveLength(1);
    }
    for (const text of ["锯齿 平台", "锯齿和平台有什么区别？", "如何区分锯齿与平台？", "锯齿还是平台"]) {
      expect(searchLibrary(index, text)[0]?.id).toBe("q-zigzag-flat");
    }
  });

  it("finds the same lessons and source pages by both wedge names", async () => {
    const index = prepareLibrarySearch(await GET().json());
    for (const [legacy, term, page] of [["斜纹浪", "楔形", 49], ["引导斜纹浪", "引导楔形", 54], ["终结斜纹浪", "终结楔形", 51]] as const) {
      const results = searchLibrary(index, term);
      expect(searchLibrary(index, legacy)).toEqual(results);
      expect(results.some((item) => item.id === "core-diagonal")).toBe(true);
      expect(results.some((item) => item.href === `/knowledge/books/${SOURCE_BOOK_ID}#page-${page}`)).toBe(true);
      for (const item of results) expect(item.title + item.searchText).not.toMatch(/斜\s*纹/);
    }
  });

  it("does not split conjunctions inside ordinary keywords", () => {
    const item = { id: "rule", kind: "core" as const, title: "参考指标", label: "规则", searchText: "成交量和市场宽度" };
    const index = prepareLibrarySearch([item]);
    expect(searchLibrary(index, "参与度")).toEqual([]);
    expect(searchLibrary(index, "参 宽度")).toEqual([item]);
  });

  it("puts question and structural rule titles above source pages without losing the pages", async () => {
    const index = prepareLibrarySearch(await GET().json());
    for (const [term, rule] of [["锯齿", "zigzag"], ["平台", "flat"]]) {
      const items = searchLibrary(index, term);
      expect(items.slice(0, 3).map((item) => item.id)).toEqual(expect.arrayContaining(["q-zigzag-flat", `unit-ewp-rule-${rule}`]));
      expect(items.some((item) => item.href?.startsWith(`/knowledge/books/${SOURCE_BOOK_ID}#page-`))).toBe(true);
    }
    expect(searchLibrary(index, "第3浪")).toEqual(searchLibrary(index, "第三浪"));
    expect(searchLibrary(index, "第3浪").length).toBeGreaterThan(0);
  });

  it("returns original-book text first and keeps the real sources of migrated entries", async () => {
    const fetchIndex = vi.fn(async () => GET());
    vi.stubGlobal("fetch", fetchIndex);
    render(<KnowledgePage />);
    const search = screen.getByRole("region", { name: "搜索全部知识库" });
    const input = within(search).getByRole("searchbox", { name: "搜索知识标题和正文" });
    expect(fetchIndex).not.toHaveBeenCalled();
    fireEvent.change(input, { target: { value: "浪二" } });
    const [first] = await within(search).findAllByRole("link");
    expect(first.getAttribute("href")).toContain(`/knowledge/books/${SOURCE_BOOK_ID}#page-`);
    expect(first.textContent).toContain("第11版原书文字层提取 · 未逐页核验");
    expect(first.textContent).not.toContain("蒸馏生成页面");
    expect(first.textContent).not.toContain("已核验核心知识");
    fireEvent.change(input, { target: { value: "名义价格与定值价格应并行检查" } });
    const oldUnit = within(search).getByRole("link", { name: /名义价格与定值价格应并行检查/ });
    expect(oldUnit.getAttribute("href")).toBe("/knowledge/unit-ewp-method-nominal-vs-real");
    expect(oldUnit.textContent).toContain("补充与版本对照 · 第10版");
    fireEvent.change(input, { target: { value: "词汇表：双重锯齿、等同、平台、推动与驱动" } });
    const mixed = within(search).getByRole("link", { name: /词汇表：双重锯齿、等同、平台、推动与驱动/ });
    expect(mixed.getAttribute("href")).toBe("/knowledge/unit-ewp-glossary-283");
    expect(mixed.textContent).toContain("补充与版本对照 · 第11版 / 第10版");
    fireEvent.change(input, { target: { value: "购买力指数" } });
    expect(within(search).getByRole("link", { name: /名义价格与定值价格应并行检查/ })).toBeTruthy();
    fireEvent.change(input, { target: { value: "单锯齿形调整浪" } });
    expect(search.querySelector(`a[href="/knowledge/books/${SOURCE_BOOK_ID}#page-57"]`)?.textContent).toContain("单锯齿形调整浪");
    fireEvent.change(input, { target: { value: "这段回调算锯齿还是平台？" } });
    const [question] = within(search).getAllByRole("link");
    expect(question.getAttribute("href")).toBe("/knowledge/questions/q-zigzag-flat");
    expect(question.textContent).toContain("先数 A 浪");
    expect(fetchIndex).toHaveBeenCalledTimes(1);
  });

  it("keeps discovery focused on search and the four edition-aware books", () => {
    render(<KnowledgePage />);

    expect(screen.getByRole("region", { name: "搜索全部知识库" })).toBeTruthy();
    expect(screen.getByRole("heading", { name: "选择一本书" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "浏览图书馆" }).getAttribute("href")).toBe("/knowledge/books");
    expect(screen.getByRole("link", { name: "知识问答" }).getAttribute("href")).toBe("/knowledge/ask");
    expect(screen.getAllByRole("link", { name: /封面/ })).toHaveLength(4);
    const guide = within(screen.getByRole("navigation", { name: "原书重点页" }));
    expect(guide.getAllByRole("link").map(link => link.getAttribute("href"))).toEqual(
      [31, 57, 60].map(page => `/knowledge/books/${SOURCE_BOOK_ID}#page-${page}`),
    );
    const browse = within(screen.getByRole("navigation", { name: "知识库索引" }));
    expect(browse.getByRole("link", { name: "按书查阅" }).getAttribute("href")).toBe("#book-shelf");
    expect(browse.getByRole("link", { name: "按问题查阅" }).getAttribute("href")).toBe(`/knowledge/books/${UNIT_BOOK_ID}?section=questions#core-questions`);
    expect(browse.getByRole("link", { name: "按章节查阅" }).getAttribute("href")).toBe(`/knowledge/books/${UNIT_BOOK_ID}?section=chapters#core-chapters`);

    expect(screen.queryByRole("navigation", { name: "知识库阅读方式" })).toBeNull();
    expect(screen.queryByRole("heading", { name: "知识来源" })).toBeNull();
    expect(screen.queryByRole("heading", { name: "按八大主题学习" })).toBeNull();
    expect(screen.queryByRole("heading", { name: "按问题查答案" })).toBeNull();
    expect(screen.queryByRole("heading", { name: "按原书章节阅读" })).toBeNull();
  });
});
