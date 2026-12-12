
import type { Metadata } from "next";
import Image from "next/image";
import { ReadingPriorityLink as Link } from "@/components/reading-priority-link";
import { ArrowDown, ArrowRight } from "@phosphor-icons/react/dist/ssr";
import { knowledgeData } from "@wavekb/knowledge";
import { Button, PageHeader } from "@wavekb/ui";
import { SiteGlyph } from "@/components/home-glyph";
import { KnowledgeExplorer } from "@/components/knowledge-explorer";
import { getKnowledgeBookCatalog, UNIT_BOOK_ID } from "@/lib/knowledge/book-catalog";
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
    <main className="mx-auto grid max-w-5xl gap-6 px-4 py-8 md:px-6 md:py-12">
      <PageHeader
        title="知识库"
        description="检索波浪理论的规则与案例，按原书版次和页码核对证据。"
        actions={<Button asChild><Link href="/knowledge/ask"><SiteGlyph kind="question" size={18} />知识问答<ArrowRight aria-hidden size={16} /></Link></Button>}
        className="pb-4 md:pb-5"
      />

      <nav aria-label="知识库索引" className="-mt-3 flex flex-wrap gap-x-2">
        <Button asChild variant="ghost"><a href="#book-shelf">按书查阅 <ArrowDown aria-hidden size={16} /></a></Button>
        <Button asChild variant="ghost"><a href={`${unitBook}?section=questions#core-questions`}><SiteGlyph kind="question" size={17} />按问题查阅</a></Button>
        <Button asChild variant="ghost"><a href={`${unitBook}?section=chapters#core-chapters`}><SiteGlyph kind="source" size={17} />按章节查阅</a></Button>
      </nav>

      <KnowledgeExplorer />

      <section id="book-shelf" tabIndex={-1} className="grid min-w-0 scroll-mt-24 gap-3" aria-labelledby="book-shelf-title">
        <header className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="book-shelf-title" className="type-editorial text-heading">选择一本书</h2>
          <Button asChild variant="outline"><Link href="/knowledge/books"><SiteGlyph kind="library" size={17} />浏览图书馆</Link></Button>
        </header>
        <ul role="list" className="divide-y divide-border border-y border-border">
          {books.map((book) => (
            <li key={book.id}>
              <Link href={book.href} className="group grid min-w-0 grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-[clamp(.5rem,2vw,1rem)] rounded-control px-2 py-3 hover:bg-surface-subtle">
                <div className="relative aspect-[.71] w-[min(3rem,15vw)] overflow-hidden rounded-control border border-border bg-surface-subtle">
                  <Image src={assetUrl(book.coverPath)} alt={`${book.title}封面`} fill sizes="(max-width: 319px) 15vw, 3rem" className="object-contain" />
                </div>
                <div className="grid min-w-0 gap-1 [overflow-wrap:anywhere]">
                  <h3 className="type-editorial text-base group-hover:text-primary sm:text-lg">{book.title}</h3>
                  <p className="text-sm leading-relaxed text-muted-foreground tabular-nums">
                    {book.edition} · {book.itemCount} {book.itemLabel}
                  </p>
                </div>
                <ArrowRight aria-hidden size={16} className="text-muted-foreground group-hover:text-primary" />
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </main>
  );
}
