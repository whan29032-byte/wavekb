import "server-only";
import { knowledgeData, type KnowledgeData } from "@wavekb/knowledge";
import { SOURCE_BOOK_ID } from "./book-catalog";
import { featuredQuestions } from "./featured-questions";
import { sourceEditionLabel } from "./source-labels";

// These are retrieval examples only. The answer text always comes from a verified unit.
const examples: Record<string, string[]> = {
  "q-motive-or-corrective": ["怎么区分驱动浪和调整浪", "这段是顺势推动还是逆势回调", "调整浪能走五浪吗"],
  "q-impulse-valid": ["推动浪的三条铁律是什么", "第三浪能是最短的吗", "第四浪能进入第一浪的价格区域吗", "二浪能跌破一浪起点吗"],
  "q-diagonal-or-impulse": ["楔形和推动浪怎么区分", "一浪四浪重叠是楔形吗", "引导楔形和终结楔形有什么区别", "引导楔形出现在哪", "终结楔形出现在哪", "引导楔形", "终结楔形", "楔形"],
  "q-extension-next": ["怎样识别延长浪", "第三浪延长以后第五浪怎么走", "哪一浪会延伸"],
  "q-truncated-fifth": ["五浪不创新高是失败浪吗", "第五浪缩短怎么判断", "末浪没过第三浪的高点"],
  "q-zigzag-flat": ["锯齿和平台有什么区别", "平台形与锯齿形的区别", "平台的B浪至少回撤多少", "锯齿的内部结构是什么", "锯齿", "平台形"],
  "q-triangle-valid": ["怎么判断三角形调整浪", "三角形有几个子浪", "横盘收敛算三角形吗"],
  "q-combination-or-noise": ["联合形和多重锯齿怎么分", "复杂调整怎么数浪", "WXY里的X浪是什么"],
  "q-correction-target": ["调整浪一般回撤多少", "四浪回调的深度怎么估算", "回撤比例有哪些"],
  "q-ratio-targets": ["斐波那契比例怎么量目标位", "用比率分析如何确定起点和终点", "什么是正统端点"],
  "q-time-window": ["斐波那契时间窗口靠谱吗", "时间周期能预测反转吗", "能按时间推算顶底吗"],
  "q-count-unclear": ["看不清浪形怎么办", "数浪有多种方案怎么选", "如何选择首选和备选数浪"],
  "q-risk-invalidation": ["失效条件和止损有什么区别", "怎么判断数浪失效", "波浪理论能单独作为交易系统吗"],
  "q-wave-personality": ["成交量能帮助数浪吗", "指标背离和波浪冲突怎么办", "如何通过动量判断波浪位置"],
  "q-stock-or-index": ["个股和指数哪个更适合数浪", "能用波浪理论分析单只股票吗", "为什么要先看大盘"],
  "q-commodity-gold": ["黄金和股票数浪有什么不同", "商品牛市为什么常见五浪延长", "商品期货和股票可以一样数浪吗"],
  "q-news-economy": ["消息面会改变浪形吗", "利率和通胀对股市有什么影响", "应该根据新闻来数浪吗"],
  "q-historical-forecast": ["书上的长期预测还有效吗", "为什么原书预测后来被修订", "历史点位可以直接套用吗"],
};

export function buildAnswerIndex(data: KnowledgeData = knowledgeData()) {
  const original = data.library.books.find((book) => book.id === SOURCE_BOOK_ID && book.source_kind === "original_pdf");
  const available = new Set(original?.text_pages.map(({ page }) => page));
  const pages = new Map(data.pages.map((page) => [page.id, page]));

  return data.questions.map(({ id, question, required_unit_ids, optional_unit_ids }) => {
    const featured = featuredQuestions.find((item) => item.id === id);
    const route = new Set([...required_unit_ids, ...optional_unit_ids]);
    const adjacent = new Set(data.relations.filter((edge) => route.has(edge.source) || route.has(edge.target))
      .flatMap((edge) => [edge.source, edge.target]));
    const relatedIds = data.questions.filter((item) => item.id !== id
      && ([...item.required_unit_ids, ...item.optional_unit_ids].some((key) => route.has(key))
        || item.required_unit_ids.some((key) => adjacent.has(key)))).slice(0, 3).map((item) => item.id);
    const units = required_unit_ids.flatMap((unitId) => {
      const page = pages.get(`unit-${unitId}`);
      if (page?.kind !== "core" || page.status !== "verified") return [];
      const section = page.sections.findIndex((part) => part.title === "快速答案");
      const text = page.sections[section]?.paragraphs.join(" ").trim();
      const sources = page.source_refs
        .filter((ref) => ref.unit_id === unitId && ref.pdf_pages.length && ref.source_id)
        .map((ref) => `${sourceEditionLabel(ref.source_id)} · ${ref.chapter} · PDF 第 ${ref.pdf_pages.join("、")} 页`);
      if (!text || !sources.length) return [];
      // The original book is a separate comparison view. Its page numbers are not
      // interchangeable with the edition cited by the summarized unit above.
      const comparison = page.supplement_source_images.flatMap((asset) =>
        original && asset.source_id === original.source_id && asset.edition === original.edition
          && asset.pdf_page && available.has(asset.pdf_page) ? [asset.pdf_page] : []);
      return [{
        title: page.title, text, sources, href: `/knowledge/${page.id}#knowledge-section-${section}`,
        comparison: [...new Set(comparison)],
      }];
    });
    return {
      id, question, relatedIds,
      examples: [...(featured ? [featured.title] : []), ...(examples[id] ?? [])],
      units: units.length === required_unit_ids.length ? units : [],
    };
  });
}

export type AnswerTopic = ReturnType<typeof buildAnswerIndex>[number];
