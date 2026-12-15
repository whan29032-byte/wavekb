import { expect, it } from "vitest";
import { knowledgeData } from "@wavekb/knowledge";
import { buildAnswerIndex } from "./answer-index";
import { featuredQuestions } from "./featured-questions";
import { createLocalMatcher } from "./local-answers";
import { SOURCE_BOOK_ID } from "./book-catalog";

const data = knowledgeData();
const topics = buildAnswerIndex(data);
const find = createLocalMatcher(topics);

it("distinguishes a complete C-wave wedge from a wedge in C-5 and separates truncation from throw-over", () => {
  const lesson = (id: string) => data.pages.find((page) => page.id === `unit-ewp-${id}`)!.sections
    .flatMap(({ paragraphs }) => paragraphs).join(" ");
  const rule = lesson("rule-diagonal");
  expect(rule).toContain("整个 C 浪");
  expect(rule).toContain("C-5");
  expect(rule).toContain("浪 3 必须越过浪 1 的终点");
  expect(lesson("rule-zigzag")).toContain("A 浪必须是推动浪或引导楔形");
  for (const id of ["rule-zigzag", "rule-flat"]) expect(lesson(id)).toContain("C 浪必须是推动浪或终结楔形");
  const guide = lesson("guide-diagonal");
  expect(guide).toContain("缩短则很少见");
  expect(guide).toContain("翻越指浪 5 短暂越过浪 1 与浪 3 终点的连线");
});

it("answers every canonical question and home wording with the right verified units", () => {
  expect(topics).toHaveLength(18);
  expect(JSON.stringify(topics).length).toBeLessThan(25000);
  const original = data.library.books.find((book) => book.id === SOURCE_BOOK_ID)!;
  for (const question of data.questions) {
    const { answer, related } = find(question.question);
    expect(related.length).toBeGreaterThan(0);
    expect(related.some((item) => item.id === question.id)).toBe(false);
    expect(answer?.id).toBe(question.id);
    expect(answer?.units).toHaveLength(question.required_unit_ids.length);
    for (const [i, id] of question.required_unit_ids.entries()) {
      const page = data.pages.find((item) => item.id === `unit-${id}`)!;
      const unit = answer!.units[i];
      expect(unit.href).toBe(`/knowledge/${page.id}#knowledge-section-0`);
      expect(unit.text).toBe(page.sections.find((section) => section.title === "快速答案")?.paragraphs.join(" "));
      expect(unit.sources).toHaveLength(page.source_refs.length);
      expect(unit.comparison.length).toBeGreaterThan(0);
      for (const n of unit.comparison) {
        expect(page.supplement_source_images.some((asset) => asset.pdf_page === n && asset.source_id === original.source_id)).toBe(true);
        expect(original.text_pages.some((item) => item.page === n)).toBe(true);
      }
    }
  }
  for (const item of featuredQuestions) expect(find(item.title).answer?.id).toBe(item.id);
});

it.each([
  ["锯齿与平台怎么区分？", "q-zigzag-flat"],
  ["怎么区分平台和锯齿", "q-zigzag-flat"],
  ["引导楔形与终结楔形有什么区别", "q-diagonal-or-impulse"],
  ["终结斜纹浪", "q-diagonal-or-impulse"],
  ["引导斜纹浪", "q-diagonal-or-impulse"],
  ["楔形", "q-diagonal-or-impulse"],
  ["平台形的 B 浪回撤有什么要求？", "q-zigzag-flat"],
  ["推动浪有哪三条铁律？", "q-impulse-valid"],
  ["第3浪可以是最短浪吗？", "q-impulse-valid"],
  ["第五浪没有创新高是不是缩短了？", "q-truncated-fifth"],
  ["调整浪一般回调多深？", "q-correction-target"],
  ["个股和指数哪个适合做波浪分析？", "q-stock-or-index"],
])("matches a natural question beyond the examples: %s", (query, id) => {
  expect(find(query).answer?.id).toBe(id);
});

it("abstains on unrelated or ambiguous questions, trade requests, and missing evidence", () => {
  for (const query of ["", "浪", "怎么办", "天气怎么样", "直播平台", "请推荐一本小说", "锯齿形调整浪规则，明天买入吗？"]) {
    expect(find(query).answer, query).toBeNull();
  }
  const missing = buildAnswerIndex({ ...data, pages: data.pages.map((page) => page.id === "unit-ewp-rule-flat" ? { ...page, source_refs: [] } : page) });
  expect(createLocalMatcher(missing)("锯齿和平台有什么区别").answer).toBeNull();
  expect(createLocalMatcher([topics[0], { ...topics[0], id: "tie" }])(topics[0].question).answer).toBeNull();
});
