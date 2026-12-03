import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowRight, MagnifyingGlass, WaveSine } from "@phosphor-icons/react/dist/ssr";
import { COMMUNITY_NAV_BOARD_SLUGS } from "@wavekb/domain";
import { Button } from "@wavekb/ui";
import { SOURCE_BOOK_ID, UNIT_BOOK_ID } from "@/lib/knowledge/book-catalog";
import { HomeFeaturedBook } from "./home-featured-book";
import { HomeGlyph } from "./home-glyph";
import { HomeResources } from "./home-resources";
import scene from "./home-scene.module.css";
import styles from "./home-feature-scenes.module.css";

const boardLabels = {
  case_submission: { title: "案例", description: "贴一张走势图，说说你怎么数的。", glyph: "analysis" },
  idea_sharing: { title: "思路", description: "拿不准的浪形，和大家对一对。", glyph: "discussion" },
  video_sharing: { title: "复盘", description: "回头看一笔交易，当时为什么这么做？", glyph: "replay" },
  question_answers: { title: "问答", description: "哪条规则没弄明白？在这里问。", glyph: "question" },
} as const;

const questions = [
  { id: "q-zigzag-flat", title: "这段回调算锯齿还是平台？", detail: "先数 A 浪，再量 B 浪回撤。" },
  { id: "q-motive-or-corrective", title: "现在是驱动浪还是调整浪？", detail: "先确定时间尺度和大一级趋势。" },
  { id: "q-impulse-valid", title: "这个五浪推动浪有效吗？", detail: "标出五浪，逐项核对硬规则。" },
];

const readings = [
  { id: "core-impulse", title: "推动浪规则" },
  { id: "core-zigzag", title: "锯齿与多重锯齿" },
  { id: "core-extension-truncation", title: "延长浪与第五浪缩短" },
];

export function HomeFeatureScenes({ directory, recentDiscussions }: { directory?: ReactNode; recentDiscussions?: ReactNode }) {
  return (
    <div>
      <section id="home-community" tabIndex={-1} className={`${scene.scene} ${styles.community}`} aria-labelledby="home-community-title" data-nyatwa-scene="community">
        <div className={scene.frame}>
          <div className={`${scene.art} ${styles.communityArt}`}>
            <div className={styles.conversation}>
              <HomeGlyph kind="discussion" className={styles.paperGlyph} />
              <span className={styles.conversationBadge}><WaveSine size={24} weight="bold" aria-hidden />学园都市</span>
              {recentDiscussions}
              <Button asChild variant="secondary">
                <Link href="/community/idea_sharing/new" prefetch={false}>发帖<ArrowRight aria-hidden size={16} /></Link>
              </Button>
            </div>
            <nav className={styles.boardLinks} aria-label="社区板块">
              {COMMUNITY_NAV_BOARD_SLUGS.map((slug) => {
                  const { title, description, glyph } = boardLabels[slug];
                return (
                  <Link key={slug} href={`/community/${slug}`} prefetch={false} className={styles.island}>
                      <HomeGlyph kind={glyph} size={20} />
                    <span><strong>{title}</strong><span>{description}</span></span>
                  </Link>
                );
              })}
            </nav>
          </div>
          <header className={scene.copy}>
            <h2 id="home-community-title">最近讨论</h2>
            <p>看别人怎么标浪，也可以贴自己的图来讨论。</p>
          </header>
        </div>
      </section>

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
