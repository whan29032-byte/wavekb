import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";
import { compileStructuredPost } from "@/lib/community/research-catalog";
import { ResearchBody } from "./research-body";

afterEach(cleanup);

it("keeps intentional line breaks, decimal prices, and original list numbering", () => {
  const body = "第一行\r\n  第二行\r\n61.8% 与 38.2%\n\n3. 比较**两种**路径\n5、核对前低\n\n> 仍需确认\n\n<script>示例</script>";
  const { container } = render(<ResearchBody body={body} />);
  expect(container.querySelector("p")?.textContent).toBe("第一行\n  第二行\n61.8% 与 38.2%");
  expect(screen.getAllByRole("listitem").map((item) => item.getAttribute("value"))).toEqual(["3", "5"]);
  expect(container.querySelector("strong")?.textContent).toBe("两种");
  expect(container.querySelector("blockquote")?.textContent).toBe("仍需确认");
  expect(container.querySelector("script")).toBeNull();
  expect(screen.getByText("<script>示例</script>")).toBeTruthy();
});

it("keeps authored context and both paths and conditions in reading order", () => {
  const body = compileStructuredPost({
    market: "indices", instrument: "示例指数", timeframe: "日线", pattern: "zigzag", position: "浪B", direction: "down",
    thesis: "先看前低。", primaryCount: "第一种解释", alternateCount: "第二种解释",
    evidence: "理由一\n理由二", confirmation: "突破再确认", invalidation: "跌破即撤销",
    question: "起点在哪里？", application: "", notes: "原始补充\n\n【额外说明】\n未定义字段也要保留。",
  }, "case_submission");
  const { container } = render(<ResearchBody body={body} />);
  expect(Array.from(container.querySelectorAll("dd"), (entry) => entry.textContent)).toEqual(["示例指数", "股指", "日线", "单锯齿", "浪B", "下跌"]);
  expect(screen.getAllByRole("heading").map((heading) => heading.textContent)).toEqual([
    "分析对象", "分析背景", "首选计数", "备选计数", "规则与指南依据", "成立条件", "失效条件", "需要讨论的问题", "补充说明", "额外说明",
  ]);
  for (const text of ["第一种解释", "第二种解释", "突破再确认", "跌破即撤销", "原始补充", "未定义字段也要保留。"]) {
    expect(screen.getByText(text)).toBeTruthy();
  }
});

it("does not infer fields, drop duplicates or replace imported free text", () => {
  const body = "前言\n\n【分析对象】\n旧分类：未知　日期：已有\n\n【观点】\n保留第一段\n\n【观点】\n保留第二段";
  const { container } = render(<ResearchBody body={body} compact />);
  expect(container.querySelector("dl")).toBeNull();
  expect(within(container).getAllByRole("heading", { name: "观点" })).toHaveLength(2);
  for (const text of ["前言", "旧分类：未知　日期：已有", "保留第一段", "保留第二段"]) expect(container.textContent).toContain(text);
});
