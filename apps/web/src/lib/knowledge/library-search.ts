import type { LibrarySearchItem } from "./library-search-index";
import { normalizeForSearch, type SearchQuery } from "./search-text";

function normalizeQuestion(text: string) {
  return normalizeForSearch(text).replace(/[?？!！。]+$/, "").trim();
}

export function parseLibraryQuery(query: string) {
  const phrase = normalizeQuestion(query);
  // Keep words such as “参与度” intact unless the query explicitly asks for a comparison.
  const comparison = phrase.replace(/^(?:怎么区分|如何区分)|(?:有什么区别|的区别|怎么区分|如何区分)$/g, "");
  const terms = comparison === phrase
    ? phrase.split(/[\s,，、]+/).filter(Boolean)
    : comparison.split(/(?:[\s,，、]+|还是|和|与|对比)/).filter(Boolean);
  return { phrase, terms: terms.length >= 2 ? terms : [] };
}

// Normalize the full collection once when its lazy request completes.
export function prepareLibrarySearch(items: LibrarySearchItem[]) {
  return items.map((item) => {
    const title = normalizeQuestion(item.title);
    const alias = normalizeQuestion(item.alias ?? "");
    return {
      item, title, alias,
      text: `${title} ${alias} ${normalizeForSearch(item.searchText)} ${normalizeForSearch(item.keywords ?? "")}`,
    };
  });
}

export function searchLibraryGroups(index: ReturnType<typeof prepareLibrarySearch>, query: SearchQuery) {
  const { phrase, terms } = typeof query === "string" ? parseLibraryQuery(query) : query;
  if (!phrase) return [];
  const matches = (text: string) => text.includes(phrase) || (terms.length > 0 && terms.every((term) => text.includes(term)));
  const top: { item: LibrarySearchItem; rank: number }[] = [];
  const pages: LibrarySearchItem[] = [];
  const reading: LibrarySearchItem[] = [];
  for (const { item, title, alias, text } of index) {
    // Ties preserve catalog order, including edition priority for full-text matches.
    if (title === phrase || alias === phrase) top.push({ item, rank: 0 });
    else if (item.kind !== "generated" && (matches(title) || matches(alias))) {
      const rank = item.id.startsWith("book-") ? 1
        : item.kind === "question" ? 2
        : item.id.startsWith("unit-ewp-rule-") ? 3 : 4;
      top.push({ item, rank });
    } else if (matches(text)) {
      (item.originalPage ? pages : reading).push(item);
    }
  }
  return [
    { name: "优先匹配", items: top.sort((a, b) => a.rank - b.rank).map(({ item }) => item) },
    { name: "原书页", items: pages },
    { name: "延伸阅读", items: reading },
  ].filter((group) => group.items.length > 0);
}

export function searchLibrary(index: ReturnType<typeof prepareLibrarySearch>, query: string) {
  return searchLibraryGroups(index, query).flatMap((group) => group.items);
}
