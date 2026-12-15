import type { KnowledgeData } from "@wavekb/knowledge";
import type { KnowledgeBookCatalogEntry } from "@/lib/knowledge/book-catalog";
import { readingImageUrl } from "@/lib/knowledge/reading-image-url";
import { readingEditionText, readingTextToPlainText } from "@/lib/knowledge/reading-text";
import type { PreviewPage, ShelfBook } from "./book-preview";

const PAGES_PER_SPREAD = 2;
const EXCERPT_LENGTH = 280;

function previewImage(path: string) {
  const base = (process.env.NEXT_PUBLIC_KNOWLEDGE_ASSET_BASE_URL || "").replace(/\/$/, "");
  const original = `${base}/${path.replace(/^\/+/, "")}`;
  return readingImageUrl(original) ?? original;
}

function previewSource(book: KnowledgeBookCatalogEntry, data: KnowledgeData): { count: number; firstPageNumber?: number; read: (start: number) => PreviewPage[] } {
  if (book.kind === "extension") {
    const pages = book.source.text_pages;
    // The original cover is already rendered by the closed book.
    const offset = book.role === "core" && pages[0]?.page === 1 ? 1 : 0;
    return {
      count: pages.length - offset,
      // Present printed page numbers only for consecutive pages. Units use their list position.
      firstPageNumber: pages.every((page, index) => page.page === pages[0].page + index) ? pages[offset]?.page : undefined,
      read(start) {
        return pages.slice(offset + start, offset + start + PAGES_PER_SPREAD).map((page) => ({
          label: `第 ${page.page} 页`,
          href: `${book.href}#page-${page.page}`,
          image: page.source_image ? previewImage(page.source_image.asset_path) : undefined,
          text: readingTextToPlainText(book.source.source_kind === "original_pdf" && book.source.edition === 11
            ? readingEditionText(page.text, page.page) : page.text).trim().slice(0, EXCERPT_LENGTH),
        }));
      },
    };
  }

  const units = data.pages.filter((page) => page.kind === "core"
    && page.status === "verified"
    && page.generation_source === "canonical_units"
    && page.source_unit_ids.length === 1
    && page.id === `unit-${page.source_unit_ids[0]}`);
  return {
    count: units.length,
    read(start) {
      return units.slice(start, start + PAGES_PER_SPREAD).map((page) => ({
        label: page.title,
        href: `/knowledge/${page.id}`,
        text: page.sections.flatMap((section) => section.paragraphs).join("\n\n").slice(0, EXCERPT_LENGTH),
      }));
    },
  };
}

export function getBookPreviewSpread(book: KnowledgeBookCatalogEntry, data: KnowledgeData, index: number): PreviewPage[] | null {
  if (!Number.isSafeInteger(index) || index < 0) return null;
  const source = previewSource(book, data);
  if (index >= Math.ceil(source.count / PAGES_PER_SPREAD)) return null;
  return source.read(index * PAGES_PER_SPREAD);
}

export function getShelfBook(book: KnowledgeBookCatalogEntry, data: KnowledgeData): ShelfBook {
  const source = previewSource(book, data);
  return {
    id: book.id,
    title: book.title,
    cover: previewImage(book.coverPath),
    edition: book.edition,
    href: book.href,
    totalPages: source.count,
    firstPageNumber: source.firstPageNumber,
    totalSpreads: Math.ceil(source.count / PAGES_PER_SPREAD),
    pages: source.read(0),
  };
}
