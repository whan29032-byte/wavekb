import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { SOURCE_BOOK_ID } from "@/lib/knowledge/book-catalog";
import AskPage from "./page";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

it("extracts both rules with edition-specific citations, keeping the input in memory", () => {
  const fetchMock = vi.fn();
  vi.stubGlobal("fetch", fetchMock);
  const url = window.location.href;
  render(<AskPage />);
  fireEvent.click(screen.getByRole("button", { name: "这段回调算锯齿还是平台？" }));
  const answer = screen.getByRole("region", { name: "匹配结果" });
  expect(document.activeElement).toBe(answer);
  expect(answer.textContent).toContain("5-3-5");
  expect(answer.textContent).toContain("90%");
  expect(answer.textContent).toContain("第10版 · 第一章 · PDF 第 48、49、98 页");
  expect(within(answer).getByRole("link", { name: "锯齿形调整浪规则" }).getAttribute("href")).toBe("/knowledge/unit-ewp-rule-zigzag#knowledge-section-0");
  expect(within(answer).getByRole("link", { name: "第 57 页" }).getAttribute("href")).toBe(`/knowledge/books/${SOURCE_BOOK_ID}#page-57`);
  expect(within(answer).getByRole("link", { name: "查看完整判断步骤" }).getAttribute("href")).toBe("/knowledge/questions/q-zigzag-flat");
  const related = screen.getByRole("navigation", { name: "相关问题" });
  expect(within(related).getByRole("link", { name: "调整浪大致会到哪里？" }).getAttribute("href")).toBe("/knowledge/questions/q-correction-target");
  const input = screen.getByRole("textbox");
  fireEvent.change(input, { target: { value: "查一下今天的天气" } });
  expect(screen.queryByRole("region", { name: "匹配结果" })).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "查找答案" }));
  expect(screen.getByText("没有找到有充分依据的答案")).toBeTruthy();
  expect(screen.queryByRole("article")).toBeNull();
  expect(fetchMock).not.toHaveBeenCalled();
  expect(window.location.href).toBe(url);
});
