import type { Metadata } from "next";
import { ArrowLeft } from "@phosphor-icons/react/dist/ssr";
import { PageHeader } from "@wavekb/ui";
import { ReadingPriorityLink as Link } from "@/components/reading-priority-link";
import { KnowledgeAsk } from "@/components/knowledge-ask";
import { buildAnswerIndex } from "@/lib/knowledge/answer-index";
import { SOURCE_BOOK_ID, UNIT_BOOK_ID } from "@/lib/knowledge/book-catalog";
import { publicMetadata } from "@/lib/seo";

export const metadata: Metadata = publicMetadata({
  title: "知识问答",
  description: "按常见波浪理论问题查找知识条目，核对答案出处和原书页码。",
  path: "/knowledge/ask",
});

export default function AskPage() {
  const topics = buildAnswerIndex();
  return (
    <main className="mx-auto grid min-w-0 max-w-3xl gap-6 px-4 py-6 [overflow-wrap:anywhere] md:px-6 md:py-10">
      <Link href="/knowledge" className="inline-flex min-h-11 w-fit items-center gap-2 text-sm font-semibold text-muted-foreground hover:text-primary hover:underline">
        <ArrowLeft aria-hidden size={17} />返回知识库
      </Link>
      <PageHeader
        title="知识问答"
        description={`在本机匹配 ${topics.length} 个常见问题，直接摘录知识条目中的「快速答案」。问题不会上传。`}
      />
      <KnowledgeAsk topics={topics} originalBook={`/knowledge/books/${SOURCE_BOOK_ID}`} />
      <nav aria-label="更多查阅方式" className="flex flex-wrap gap-x-5 border-t border-border pt-3 text-sm font-semibold text-primary">
        <Link className="inline-flex min-h-11 items-center hover:underline" href={`/knowledge/books/${UNIT_BOOK_ID}?section=questions#core-questions`}>浏览全部问题路线</Link>
        <Link className="inline-flex min-h-11 items-center hover:underline" href="/knowledge#knowledge-search">搜索全部知识库</Link>
      </nav>
    </main>
  );
}
