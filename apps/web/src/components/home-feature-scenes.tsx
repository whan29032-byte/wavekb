import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowRight, ArrowUpRight } from "@phosphor-icons/react/dist/ssr";
import { HomeCommunity } from "./home-community";
import { Button } from "@wavekb/ui";
import { SOURCE_BOOK_ID, UNIT_BOOK_ID } from "@/lib/knowledge/book-catalog";
import { originalBookGuide } from "@/lib/knowledge/reading-guide";
import { featuredQuestions } from "@/lib/knowledge/featured-questions";
import { HomeFeaturedBook } from "./home-featured-book";
import { HomeResources } from "./home-resources";
import scene from "./home-scene.module.css";
import styles from "./home-feature-scenes.module.css";

// The interactive zigzag case is already visible in the hero.
const questions = [...featuredQuestions.slice(1), featuredQuestions[0]];

const readings = [
  { id: "core-impulse", title: "推动浪规则" },
  { id: "core-zigzag", title: "锯齿与多重锯齿" },
  { id: "core-extension-truncation", title: "延长浪与第五浪缩短" },
];

export function HomeFeatureScenes({ guest, directory, recentDiscussions }: { guest: boolean; directory?: ReactNode; recentDiscussions?: ReactNode }) {
  const community = <HomeCommunity guest={guest}>{recentDiscussions}</HomeCommunity>;
  return (
    <div>
      {!guest && community}
      <div className={styles.guides}>
        <section id="home-questions" aria-labelledby="home-question-title" data-nyatwa-scene="questions">
          <header>
            <h2 id="home-question-title">从问题学起</h2>
            <Link href={`/knowledge/books/${UNIT_BOOK_ID}?section=questions#core-questions`} prefetch={false}>更多问答 <ArrowRight aria-hidden size={16} /></Link>
          </header>
          <ol className={styles.questionLinks} aria-label="波浪理论常见问题">
            {questions.map(({ id, title, detail }, index) => (
              <li key={id}>
                <Link href={`/knowledge/questions/${id}`} prefetch={false} className={styles.island}>
                  <i aria-hidden="true">{String(index + 1).padStart(2, "0")}</i>
                  <span><strong>{title}</strong><span>{detail}</span></span>
                  <ArrowUpRight aria-hidden size={18} />
                </Link>
              </li>
            ))}
          </ol>
          <Link className={styles.more} href="/community/question_answers/new" prefetch={false}>去提问 <ArrowRight aria-hidden size={16} /></Link>
        </section>

        <section id="research-start" aria-labelledby="research-title" data-nyatwa-scene="library">
          <header>
            <h2 id="research-title">原书导读</h2>
            <Link href="/knowledge/books" prefetch={false}>图书馆 <ArrowRight aria-hidden size={16} /></Link>
          </header>
          <div className={styles.libraryArt}>
            <HomeFeaturedBook />
            <div>
              <span className={styles.edition}>原书第 11 版</span>
              <h3>艾略特波浪理论</h3>
              <nav aria-label="原书导读页码" className={styles.chapters}>
                {originalBookGuide.map(({ page, title }) => (
                  <Link key={page} href={`/knowledge/books/${SOURCE_BOOK_ID}#page-${page}`} prefetch={false}>
                    {title} <span>{page} 页</span>
                  </Link>
                ))}
              </nav>
            </div>
          </div>
          <nav aria-label="原书阅读方式" className={styles.bookRoutes}>
            <Link href={`/knowledge/books/${SOURCE_BOOK_ID}#book-text`} prefetch={false}>按页读原书</Link>
            <Link href={`/knowledge/books/${UNIT_BOOK_ID}?section=chapters#core-chapters`} prefetch={false}>按章节查阅</Link>
          </nav>
        </section>
      </div>
      {guest && community}

      <section className={scene.scene} aria-labelledby="home-research-cta" data-nyatwa-scene="library">
        <div className={scene.frame}>
          <header className={scene.copy}>
            <h2 id="home-research-cta" className="type-editorial">知识库</h2>
            <Button asChild variant="secondary">
              <Link href="/knowledge" prefetch={false}>浏览知识库<ArrowRight aria-hidden size={16} /></Link>
            </Button>
          </header>
          <ul role="list" className={styles.readings} aria-label="波浪理论条目">
            {readings.map(({ id, title }) => (
              <li key={id}><Link href={`/knowledge/${id}`} prefetch={false}>{title}<ArrowRight aria-hidden size={16} /></Link></li>
            ))}
            <li><Link href="/knowledge/ask" prefetch={false}>知识问答 · 查原文依据 <ArrowRight size={16} aria-hidden /></Link></li>
          </ul>
        </div>
      </section>

      <HomeResources directory={directory} />
    </div>
  );
}
