import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, ArrowRight } from "@phosphor-icons/react/dist/ssr";
import { notFound } from "next/navigation";
import { getKnowledgePage, knowledgeData } from "@wavekb/knowledge";
import { Badge } from "@wavekb/ui";
import { WaveCaseStudy } from "@/components/wave-case";
import { ReadingPin } from "@/components/reading-shelf";
import { waveCaseId } from "@/lib/knowledge/wave-example";
import { UNIT_BOOK_ID } from "@/lib/knowledge/book-catalog";
import { publicMetadata } from "@/lib/seo";
import { ReadingContents } from "../../_components/reading-contents";
import styles from "../../reading.module.css";

type PageProps = { params: Promise<{ id: string }> };

const stageTitles = {
  rule_exclusion: "1. 规则排除",
  guideline_ranking: "2. 指南排序",
  evidence_confirmation: "3. 证据确认",
  invalidation_management: "4. 失效管理",
} as const;

export const dynamicParams = false;

export function generateStaticParams() {
  return knowledgeData().questions.map((question) => ({ id: question.id }));
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const id = (await params).id;
  const question = knowledgeData().questions.find((item) => item.id === id);
  return question ? publicMetadata({ title: question.question, description: "按规则、指南、证据与失效顺序回答的知识路线。", path: `/knowledge/questions/${question.id}` }) : {};
}

export default async function KnowledgeQuestionPage({ params }: PageProps) {
  const id = (await params).id;
  const question = knowledgeData().questions.find((item) => item.id === id);
  if (!question) notFound();
  const contents = [
    ...question.reasoning_route.map(({ stage }) => ({ id: `question-stage-${stage}`, label: stageTitles[stage] })),
    { id: "question-stop-conditions", label: "停止条件" },
  ];

  return (
    <main className={styles.reader}>
      <a href={`/knowledge/books/${UNIT_BOOK_ID}?section=questions#core-questions`} className={`${styles.back} min-h-11 focus-visible:outline-2`}><ArrowLeft aria-hidden size={17} />返回问题路线</a>
      <header className={styles.header}>
        <Badge>问题阅读路径</Badge>
        <h1>{question.question}</h1>
        <ReadingPin title={question.question} href={`/knowledge/questions/${id}`} />
        <p>四个阶段顺序固定；后一阶段不能推翻前一阶段发现的硬规则冲突。</p>
      </header>

      {id === waveCaseId && <WaveCaseStudy />}

      <div className={styles.layout}>
        <ReadingContents entries={contents} />
        <article className={styles.article}>
          <ol className={styles.stages}>
            {question.reasoning_route.map((stage) => (
              <li key={stage.stage} id={`question-stage-${stage.stage}`} tabIndex={-1} className={styles.section}>
                <h2>{stageTitles[stage.stage]}</h2>
                <p className={styles.prose}>{stage.instruction}</p>
                <div className={styles.stageLinks}>
                  {stage.unit_ids.map((unitId) => {
                    const page = getKnowledgePage(`unit-${unitId}`);
                    return page ? <Link key={unitId} href={`/knowledge/${page.id}`} prefetch={false} className={styles.relatedLink}><span>{page.title}</span><ArrowRight aria-hidden size={15} /></Link> : null;
                  })}
                </div>
              </li>
            ))}
          </ol>

          <section id="question-stop-conditions" tabIndex={-1} aria-labelledby="question-stop-title" className={styles.stopConditions}>
            <h2 id="question-stop-title">停止条件</h2>
            <ul className={styles.proseList}>{question.stop_conditions.map((condition) => <li key={condition}>{condition}</li>)}</ul>
          </section>
        </article>
      </div>
    </main>
  );
}
