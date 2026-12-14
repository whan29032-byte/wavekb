import Image from "next/image";
import Link from "next/link";
import { getKnowledgeBookCatalog } from "@/lib/knowledge/book-catalog";
import { readingImageUrl } from "@/lib/knowledge/reading-image-url";
import styles from "./home-featured-book.module.css";

export function HomeFeaturedBook() {
  const [book] = getKnowledgeBookCatalog();
  if (!book) return null;

  const cover = `/${book.coverPath.replace(/^\/+/, "")}`;
  const original = book.source?.source_kind === "original_pdf";
  const source = original ? `${book.itemCount} 页` : `${book.itemCount} ${book.itemLabel}`;
  return (
    <Link href={book.href} prefetch={false} className={styles.stage} aria-labelledby="home-featured-book-title" aria-describedby="home-featured-book-source">
      <Image src={readingImageUrl(cover) ?? cover} alt="" fill unoptimized loading="lazy" fetchPriority="low" />
      <span id="home-featured-book-title" className="sr-only">{book.title}</span>
      <span id="home-featured-book-source" className="sr-only">{source}</span>
    </Link>
  );
}
