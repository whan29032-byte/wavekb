import { wedgeRuleNote } from "@wavekb/domain/wave-terms";
import type { KnowledgeChunk } from "./index.ts";

export const WEDGE_TERMINOLOGY = "Use 楔形, 引导楔形 and 终结楔形 for Diagonal, Leading Diagonal and Ending Diagonal in Chinese explanations. Preserve literal quotes and pattern IDs.";

// Keep editorial corrections outside the text used for quotes and citations.
export function promptExcerpt(item: KnowledgeChunk) {
  return {
    knowledge_id: item.chunkId,
    book_id: item.bookId,
    title: item.title,
    pages: item.pdfPages,
    text: item.text,
    ...(item.sourceId === "ewp-11-zh-2021" && item.pdfPages.includes(112) ? { editorial_note: wedgeRuleNote } : {}),
  };
}
