import type { Metadata } from "next";
import Image from "next/image";
import { ReadingPriorityLink as Link } from "@/components/reading-priority-link";
import { ArrowLeft, ArrowRight } from "@phosphor-icons/react/dist/ssr";
import { knowledgeData } from "@wavekb/knowledge";
import { Card } from "@wavekb/ui";
import { getKnowledgeBookCatalog } from "@/lib/knowledge/book-catalog";
import { publicMetadata } from "@/lib/seo";
import { AnimatedBookshelf } from "./animated-bookshelf";
import { getShelfBook } from "./book-preview-data";
import styles from "./books.module.css";

export const metadata: Metadata = publicMetadata({
  title: "图书",
  description: "阅读学园都市的核心主书与扩展研究资料。",
  path: "/knowledge/books",
});

export default function KnowledgeBooksPage() {
  const data = knowledgeData();
  const books = getKnowledgeBookCatalog(data);
  const previews = books.map((book) => getShelfBook(book, data));

  return (
    <main className={styles.catalog}>
      <h1 className="sr-only">知识库图书</h1>
      <AnimatedBookshelf books={previews} />

      <section id="book-catalog" tabIndex={-1} className={styles.shelf} aria-labelledby="book-catalog-title">
        <header className={styles.shelfHeader}>
          <h2 id="book-catalog-title" className={styles.title}>全部图书</h2>
          <Link href="/knowledge" className={styles.breadcrumbLink}><ArrowLeft aria-hidden size={16} />返回知识库</Link>
        </header>
        <ul className={styles.bookList} role="list">
          {books.map((book, index) => (
            <li key={book.id}>
              <Card asChild variant="interactive" padding="none">
                <Link href={book.href} prefetch={false} className={styles.book} data-book-role={book.role} aria-labelledby={`book-title-${book.id}`}>
                  <div className={styles.cover}>
                    <Image src={previews[index]!.cover} alt="" fill unoptimized />
                  </div>
                  <div className={styles.bookCopy}>
                    <h3 id={`book-title-${book.id}`}>{book.title}</h3>
                    <p className={styles.bookRole}><strong>{book.label}</strong><span>{book.edition}</span></p>
                    <p className={styles.summary}>{book.description}</p>
                  </div>
                  <ArrowRight aria-hidden className={styles.bookAction} size={17} />
                </Link>
              </Card>
            </li>
          ))}
        </ul>
      </section>
    </main>
  );
}
