
import type { Metadata } from "next";
import Image from "next/image";
import { ReadingPriorityLink as Link } from "@/components/reading-priority-link";
import { ArrowDown, ArrowRight, ArrowUpRight } from "@phosphor-icons/react/dist/ssr";
import { knowledgeData } from "@wavekb/knowledge";
import { Button } from "@wavekb/ui";
import { SiteGlyph } from "@/components/home-glyph";
import { KnowledgeExplorer } from "@/components/knowledge-explorer";
import { originalBookGuide } from "@/lib/knowledge/reading-guide";
import { featuredQuestions } from "@/lib/knowledge/featured-questions";
import styles from "./knowledge.module.css";
import { getKnowledgeBookCatalog, SOURCE_BOOK_ID, UNIT_BOOK_ID } from "@/lib/knowledge/book-catalog";
import { publicMetadata } from "@/lib/seo";

export const metadata: Metadata = publicMetadata({
  title: "知识库",
  description: "搜索波浪理论的规则和整理条目，或按书查阅原页、图表与扩展资料。",
  path: "/knowledge",
});

function assetUrl(assetPath: string) {
  const base = (process.env.NEXT_PUBLIC_KNOWLEDGE_ASSET_BASE_URL || "").replace(/\/$/, "");
  return `${base}/${assetPath.replace(/^\//, "")}`;
}

export default function KnowledgePage() {
  const books = getKnowledgeBookCatalog(knowledgeData());
  const unitBook = `/knowledge/books/${UNIT_BOOK_ID}`;

  return (
    <main className={styles.page}>
      <header className={styles.heading}>
        <h1 className="type-editorial text-title">知识库</h1>
        <nav aria-label="知识库索引">
          <a href="#book-shelf">按书查阅 <ArrowDown aria-hidden size={15} /></a>
          <Link prefetch={false} href={`${unitBook}?section=questions#core-questions`}>按问题查阅</Link>
          <Link prefetch={false} href={`${unitBook}?section=chapters#core-chapters`}>按章节查阅</Link>
        </nav>
        <Button asChild variant="outline"><Link href="/knowledge/ask"><SiteGlyph kind="question" size={18} />知识问答</Link></Button>
      </header>

      <KnowledgeExplorer />

      <section id="book-shelf" tabIndex={-1} className={styles.shelf} aria-labelledby="book-shelf-title">
        <header>
          <h2 id="book-shelf-title" className="type-editorial text-heading">选择一本书</h2>
          <Link href="/knowledge/books" prefetch={false}>浏览图书馆 <ArrowUpRight aria-hidden size={16} /></Link>
        </header>
        <ul role="list">
          {books.map((book) => (
            <li key={book.id}>
              <Link href={book.href} prefetch={false} className={styles.book}>
                <div className={styles.cover}>
                  <Image src={assetUrl(book.coverPath)} alt={`${book.title}封面`} fill sizes="(max-width: 640px) 15vw, 68px" className="object-contain" />
                </div>
                <div>
                  <p className={styles.meta}>{book.label} <span>·</span> {book.itemCount} {book.kind === "core" ? book.itemLabel : "页"}</p>
                  <h3 className="type-editorial">{book.title}</h3>
                </div>
                <ArrowRight aria-hidden size={17} />
              </Link>
            </li>
          ))}
        </ul>
      </section>

      <aside className={styles.guide} aria-label="阅读推荐">
        <section>
          <h2 className="type-editorial text-heading">从问题学起</h2>
          {featuredQuestions.map((question, i) => (
            <Link key={question.id} prefetch={false} href={`/knowledge/questions/${question.id}`}>
              <span className={styles.number}>{String(i + 1).padStart(2, "0")}</span>
              <span>{question.title}<small>{question.detail}</small></span>
              <ArrowUpRight size={16} aria-hidden />
            </Link>
          ))}
        </section>
        <nav aria-label="原书重点页">
          <h2 className="type-editorial text-heading">原书导读 <small>第 11 版</small></h2>
          {originalBookGuide.map(entry => (
            <Link prefetch={false} key={entry.page} href={`/knowledge/books/${SOURCE_BOOK_ID}#page-${entry.page}`}>
              <span>{entry.title}</span><small>{entry.page} 页</small>
            </Link>
          ))}
        </nav>
      </aside>
    </main>
  );
}
