import { knowledgeData } from "@wavekb/knowledge";
import { describe, expect, it } from "vitest";
import { GET } from "@/app/api/knowledge/books/[id]/spread/[index]/route";
import { SOURCE_BOOK_ID, UNIT_BOOK_ID, getKnowledgeBook } from "@/lib/knowledge/book-catalog";
import { getBookPreviewSpread, getShelfBook } from "./book-preview-data";

const data = knowledgeData();

describe("book preview spreads", () => {
  it("keeps the closed cover separate and reaches the last original PDF page", () => {
    const book = getKnowledgeBook(SOURCE_BOOK_ID, data)!;
    const shelf = getShelfBook(book, data);
    expect(shelf.totalSpreads).toBe(160);
    expect(shelf.firstPageNumber).toBe(2);
    expect(shelf.totalPages).toBe(320);
    expect(shelf.pages.map((page) => page.label)).toEqual(["第 2 页", "第 3 页"]);
    expect(shelf.pages).toEqual(getBookPreviewSpread(book, data, 0));

    const finalSpread = getBookPreviewSpread(book, data, shelf.totalSpreads - 1);
    expect(finalSpread?.map((page) => page.href)).toEqual([`${book.href}#page-320`, `${book.href}#page-321`]);
    expect(finalSpread?.every((page) => !!page.image && page.text.length <= 280)).toBe(true);
    expect(getBookPreviewSpread(book, data, shelf.totalSpreads)).toBeNull();
  });

  it("includes all verified canonical supplement units and leaves the last right leaf blank", () => {
    const book = getKnowledgeBook(UNIT_BOOK_ID, data)!;
    const shelf = getShelfBook(book, data);
    expect(shelf.pages).toHaveLength(2);
    expect(shelf.totalSpreads).toBe(59);
    expect(shelf.totalPages).toBe(117);
    expect(shelf.firstPageNumber).toBeUndefined();
    const finalSpread = getBookPreviewSpread(book, data, 58);
    expect(finalSpread).toHaveLength(1);
    expect(finalSpread?.[0]?.href).toMatch(/^\/knowledge\/unit-/);
    expect(getBookPreviewSpread(book, data, 59)).toBeNull();
  });

  it("serves two actual pages beyond the original six-page preview", async () => {
    const result = await GET(new Request("http://localhost"), { params: Promise.resolve({ id: SOURCE_BOOK_ID, index: "3" }) });
    expect(result.status).toBe(200);
    expect(result.headers.get("cache-control")).toContain("public");
    const { pages } = await result.json();
    expect(pages.map((page: { label: string }) => page.label)).toEqual(["第 8 页", "第 9 页"]);
  });

  it.each([
    [SOURCE_BOOK_ID, "-1"], [SOURCE_BOOK_ID, "1e0"], [SOURCE_BOOK_ID, "1.5"],
    [SOURCE_BOOK_ID, "160"], [SOURCE_BOOK_ID, "9007199254740992"], ["unknown-book", "0"],
  ])("returns 404 for unavailable spread %s/%s", async (id, index) => {
    const result = await GET(new Request("http://localhost"), { params: Promise.resolve({ id, index }) });
    expect(result.status).toBe(404);
  });
});
