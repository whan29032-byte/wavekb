import Image from "next/image";
import Link from "next/link";
import { ArrowRight } from "@phosphor-icons/react/dist/ssr";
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
      <span className={styles.plate} aria-hidden="true">
        <span className={styles.book}>
          <Image src={readingImageUrl(cover) ?? cover} alt="" fill unoptimized loading="lazy" fetchPriority="low" />
        </span>
      </span>
      <span id="home-featured-book-title" className="sr-only">{book.title}</span>
      <span className={styles.caption}>
        <span className={styles.action} aria-hidden="true">{original ? "查看原书" : "查看图书"}<ArrowRight size={16} /></span>
        <span id="home-featured-book-source" className={styles.source}>{source}</span>
      </span>
    </Link>
  );
}
