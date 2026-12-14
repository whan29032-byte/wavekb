import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowRight, ArrowUpRight } from "@phosphor-icons/react/dist/ssr";
import { BOARDS, COMMUNITY_NAV_BOARD_SLUGS } from "@wavekb/domain";
import { HomeGlyph } from "./home-glyph";
import { HomePostLink } from "./home-post-link";
import styles from "./home-community.module.css";

const boards = {
  case_submission: { detail: "贴一张图，标出浪形和判断依据。", glyph: "analysis" },
  idea_sharing: { detail: "分享你对行情或规则的理解。", glyph: "discussion" },
  video_sharing: { detail: "回看当时的判断和实际走势。", glyph: "replay" },
  question_answers: { detail: "说说卡在哪一步，请大家一起看。", glyph: "question" },
} as const;

function BoardLinks({ posting = false }: { posting?: boolean }) {
  return (
    <ul role="list" className={styles.boards}>
      {COMMUNITY_NAV_BOARD_SLUGS.map((slug) => {
        const { detail, glyph } = boards[slug];
        return (
          <li key={slug}>
            <Link href={`/community/${slug}${posting ? "/new" : ""}`} prefetch={false}>
              <HomeGlyph kind={glyph} size={25} />
              <span><strong>{BOARDS[slug].title}</strong><span>{detail}</span></span>
              <ArrowUpRight size={16} aria-hidden />
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

export function StartPost({ className }: { className?: string }) {
  return <HomePostLink className={className}><BoardLinks posting /></HomePostLink>;
}

export function HomeCommunity({ children, guest }: { children: ReactNode; guest?: boolean }) {
  return (
    <section id="home-community" tabIndex={-1} className={styles.community} aria-labelledby="home-community-title" data-nyatwa-scene="community">
      <div className={styles.inner}>
        <div className={styles.feed}>
          <header className={styles.heading}>
            <h2 id="home-community-title">{guest ? "公开练习" : "最近讨论"}</h2>
            <div className={styles.actions}>
              <Link href="/community/idea_sharing" prefetch={false} className={styles.ask}>进入社区 <ArrowRight size={16} aria-hidden /></Link>
              <StartPost />
            </div>
          </header>
          {children}
        </div>
        <div className={styles.directory}>
          <nav aria-label="社区板块">
            <h3>社区板块</h3>
            <BoardLinks />
          </nav>
          <Link href="/knowledge/ask" prefetch={false} className={styles.ask}>
            查波浪规则 <ArrowRight size={16} aria-hidden />
          </Link>
        </div>
      </div>
    </section>
  );
}
