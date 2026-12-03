import "server-only";
import { knowledgeData } from "@wavekb/knowledge";
import { getKnowledgeBookCatalog } from "./book-catalog";
import { buildLibrarySearchDocuments } from "./book-reading";
import { knowledgePageSourceLabels, sourceEditionLabel } from "./source-labels";

export type LibrarySearchItem = {
  id: string;
  title: string;
  kind: "core" | "candidate" | "generated";
  searchText: string;
  href?: string;
  label: string;
};

export function buildLibrarySearchIndex(): LibrarySearchItem[] {
  const data = knowledgeData();
  const books = getKnowledgeBookCatalog(data);
  const pageItems: LibrarySearchItem[] = data.pages.map(({ id, title, kind, sections, search_terms, source_refs }) => ({
    id,
    title,
    kind,
    label: kind === "core" ? `补充与版本对照 · ${knowledgePageSourceLabels({ source_refs }).join(" / ")}` : "辅助资料",
    searchText: [
      ...sections.flatMap((section) => [...section.paragraphs, ...section.items]),
      ...search_terms,
      ...source_refs.flatMap((source) => [source.chapter, source.section, source.source_id, ...source.figures]),
    ].join(" "),
  }));
  const corePages = pageItems.filter((item) => item.kind === "core");
  const documents = buildLibrarySearchDocuments(data);
  const items: LibrarySearchItem[] = [
    ...books.flatMap((book) => [{
      id: `book-${book.id}`,
      title: book.title,
      kind: book.role === "core" ? "core" as const : "candidate" as const,
      href: book.href,
      label: `${book.label} · ${book.edition}`,
      searchText: [book.edition, book.description, ...book.topics].join(" "),
    }, ...(book.kind === "core" ? corePages : documents.filter((document) => document.bookId === book.id).map((document) => ({
      id: document.id,
      title: `${document.bookTitle} · ${document.title}`,
      kind: "generated" as const,
      href: document.href,
      label: book.source.source_kind === "original_pdf" ? `${sourceEditionLabel(book.source.source_id, book.source.edition)}原书文字层提取 · 未逐页核验` : "蒸馏生成页面",
      searchText: document.text,
    })))]),
    ...pageItems.filter((item) => item.kind !== "core"),
  ];

  return items.map((item) => ({
    ...item,
    searchText: `${item.title} ${item.searchText}`.toLocaleLowerCase("zh-CN"),
  }));
}
