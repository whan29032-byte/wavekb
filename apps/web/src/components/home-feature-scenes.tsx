import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowRight, MagnifyingGlass } from "@phosphor-icons/react/dist/ssr";
import { HomeCommunity } from "./home-community";
import { Button } from "@wavekb/ui";
import { SOURCE_BOOK_ID, UNIT_BOOK_ID } from "@/lib/knowledge/book-catalog";
import { featuredQuestions as questions } from "@/lib/knowledge/featured-questions";
import { HomeFeaturedBook } from "./home-featured-book";
import { HomeGlyph } from "./home-glyph";
import { HomeResources } from "./home-resources";
import scene from "./home-scene.module.css";
import styles from "./home-feature-scenes.module.css";

const readings = [
  { id: "core-impulse", title: "推动浪规则" },
  { id: "core-zigzag", title: "锯齿与多重锯齿" },
  { id: "core-extension-truncation", title: "延长浪与第五浪缩短" },
];

export function HomeFeatureScenes({ directory, recentDiscussions }: { directory?: ReactNode; recentDiscussions?: ReactNode }) {
  return (
    <div>
      <HomeCommunity>{recentDiscussions}</HomeCommunity>

      <section id="home-questions" className={`${scene.scene} ${styles.questions}`} aria-labelledby="home-question-title" data-nyatwa-scene="questions">
        <div className={scene.frame}>
          <div className={`${scene.art} ${styles.questionArt}`}>
            <div className={styles.questionMark}><HomeGlyph kind="question" /></div>
            <ul role="list" className={styles.questionLinks} aria-label="波浪理论常见问题">
              {questions.map(({ id, title, detail }) => (
                <li key={id}>
                  <Link href={`/knowledge/questions/${id}`} prefetch={false} className={styles.island}>
                    <span><strong>{title}</strong><span>{detail}</span></span>
                    <ArrowRight aria-hidden size={16} />
                  </Link>
                </li>
              ))}
            </ul>
          </div>
          <header className={scene.copy}>
            <h2 id="home-question-title">问答</h2>
            <p>先用规则排除错误数法，再回到图表找证据。</p>
            <Button asChild><Link href="/community/question_answers/new" prefetch={false}>去提问</Link></Button>
          </header>
        </div>
      </section>

      <section id="research-start" className={`${scene.scene} ${styles.library}`} aria-labelledby="research-title" data-nyatwa-scene="library">
        <div className={scene.frame}>
          <div className={`${scene.art} ${styles.libraryArt}`}>
            <HomeFeaturedBook />
            <nav aria-label="原书阅读方式" className={styles.bookRoutes}>
              <Link href={`/knowledge/books/${SOURCE_BOOK_ID}#book-text`} prefetch={false} className={styles.island}>
                <span><strong>按页读原书</strong><span>打开第 11 版网页正文。</span></span><ArrowRight aria-hidden size={16} />
              </Link>
              <Link href={`/knowledge/books/${UNIT_BOOK_ID}?section=chapters#core-chapters`} prefetch={false} className={styles.island}>
                <span><strong>按章节查阅</strong><span>找章节与版本对照。</span></span><ArrowRight aria-hidden size={16} />
              </Link>
            </nav>
          </div>
          <header className={scene.copy}>
            <h2 id="research-title">图书馆</h2>
            <p>翻原书，核对图表和出处。</p>
            <Button asChild><Link href="/knowledge/books" prefetch={false}>全部图书<ArrowRight aria-hidden size={16} /></Link></Button>
          </header>
        </div>
      </section>

      <section className={`${scene.scene} ${styles.knowledge}`} aria-labelledby="home-research-cta" data-nyatwa-scene="library">
        <div className={styles.knowledgeInner}>
          <header className={styles.knowledgeTitle}>
            <h2 id="home-research-cta" className="type-editorial">知识库</h2>
            <Link className="inline-flex min-h-11 items-center font-semibold hover:underline" href="/knowledge/ask" prefetch={false}>知识问答 · 查原文依据 <ArrowRight size={16} aria-hidden /></Link>
            <Button asChild variant="secondary">
              <Link href="/knowledge#knowledge-search" prefetch={false}><MagnifyingGlass aria-hidden size={16} />搜索知识库</Link>
            </Button>
          </header>
          <ul role="list" aria-label="波浪理论条目">
            {readings.map(({ id, title }) => (
              <li key={id}><Link href={`/knowledge/${id}`} prefetch={false}>{title}<ArrowRight aria-hidden size={16} /></Link></li>
            ))}
          </ul>
        </div>
      </section>

      <HomeResources directory={directory} />
    </div>
  );
}
