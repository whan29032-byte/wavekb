import { canonicalWaveTerms } from "@wavekb/domain/wave-terms";

const numeralAliases: Record<string, string> = { 一: "1", 二: "2", 三: "3", 四: "4", 五: "5", 六: "6", 七: "7", 八: "8", 九: "9" };

export function normalizeForSearch(value: string) {
  return canonicalWaveTerms(value)
    .toLocaleLowerCase("zh-CN")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/第([一二三四五六七八九])(?=[浪章节])/g, (_, numeral: string) => `第${numeralAliases[numeral] || numeral}`);
}

// Book search passes a literal phrase. Library search can also supply fallback terms.
export type SearchQuery = string | { phrase: string; terms: string[] };

export function searchRanges(text: string, query: SearchQuery) {
  const normalized = normalizeForSearch(text);
  const phrase = typeof query === "string" ? normalizeForSearch(query) : query.phrase;
  if (!phrase) return [];
  const index = normalized.indexOf(phrase);
  if (index >= 0) return [{ start: index, end: index + phrase.length }];
  if (typeof query === "string") return [];

  const matches = query.terms.flatMap((term) => {
    const start = normalized.indexOf(term);
    return start < 0 ? [] : [{ start, end: start + term.length }];
  }).sort((a, b) => a.start - b.start);
  const ranges: typeof matches = [];
  for (const match of matches) {
    const previous = ranges.at(-1);
    if (previous && previous.end > match.start) previous.end = Math.max(previous.end, match.end);
    else ranges.push(match);
  }
  return ranges;
}

export function resultSnippet(text: string, query: SearchQuery) {
  const compact = text.replace(/\s+/g, " ").trim();
  const [first] = searchRanges(compact, query);
  if (!first) return compact.length > 116 ? `${compact.slice(0, 116)}…` : compact;
  const start = Math.max(0, first.start - 38);
  const end = Math.min(compact.length, first.end + 72);
  return `${start ? "…" : ""}${compact.slice(start, end)}${end < compact.length ? "…" : ""}`;
}
