import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowRight, DiscordLogo, XLogo } from "@phosphor-icons/react/dist/ssr";
import { Button } from "@wavekb/ui";
import { HomeGlyph } from "./home-glyph";
import scene from "./home-scene.module.css";
import styles from "./home-resources.module.css";

const subscriptionSections = [
  { label: "会员方案", detail: "比较年度权益与价格。", href: "/subscribe", glyph: "membership" },
  { label: "导师辅导", detail: "选择导师，查看一对一辅导方案。", href: "/subscribe?tab=mentors", glyph: "mentor" },
  { label: "课程", detail: "浏览课程内容与授课导师。", href: "/subscribe?tab=courses", glyph: "course" },
] as const;

export function HomeSubscription() {
  return (
    <section className={`${scene.scene} ${styles.learning}`} aria-labelledby="learning-title" data-nyatwa-scene="learning">
      <div className={`${scene.frame} ${styles.frame}`}>
        <nav className={`${scene.art} ${styles.art} ${styles.learningArt}`} aria-labelledby="learning-title">
          <div className={styles.workbook}>
            {subscriptionSections.map(({ label, detail, href, glyph }) => (
              <Link key={href} href={href} prefetch={false} className={styles.workbookLink}>
                <HomeGlyph kind={glyph} size={24} />
                <span><strong>{label}</strong><span>{detail}</span></span>
                <ArrowRight size={17} aria-hidden />
              </Link>
            ))}
          </div>
          <Link href="/tutoring" prefetch={false} className={`${styles.bubble} ${styles.left}`}>
            <HomeGlyph kind="mentor" size={20} />
            <span><strong>我的辅导</strong><span>查看会话与提问次数。</span></span>
          </Link>
          <Link href="/membership" prefetch={false} className={`${styles.bubble} ${styles.right}`}>
            <HomeGlyph kind="account" size={20} />
            <span><strong>我的会员</strong><span>查看权益与订单。</span></span>
          </Link>
        </nav>
        <header className={`${scene.copy} ${styles.copy}`}>
          <h2 id="learning-title">订阅</h2>
        </header>
      </div>
    </section>
  );
}

export function HomeResources({ directory }: { directory?: ReactNode }) {
  return (
    <>
      <section className={`${scene.scene} ${styles.tools}`} aria-labelledby="home-tools-title" data-nyatwa-scene="tools">
        <div className={`${scene.frame} ${styles.frame}`}>
          <nav className={`${scene.art} ${styles.art} ${styles.toolArt}`} aria-label="常用工具">
            <span className={styles.toolEmblem} aria-hidden="true">
              <span><HomeGlyph kind="analysis" size="56%" /></span>
            </span>
            <Link href="/workbench" prefetch={false} className={`${styles.bubble} ${styles.left}`}>
              <HomeGlyph kind="analysis" size={20} />
              <span><strong>交易工作台</strong><span>私人交易记录与复盘。需登录并激活 UID。</span></span>
            </Link>
            <Link href="/research" prefetch={false} className={`${styles.bubble} ${styles.right}`}>
              <HomeGlyph kind="report" size={20} />
              <span><strong>机构研报</strong><span>检索和阅读已同步的机构研究。</span></span>
            </Link>
          </nav>
          <header className={`${scene.copy} ${styles.copy}`}>
            <h2 id="home-tools-title">工具</h2>
            <Button asChild>
              <Link href="/tools" prefetch={false}>浏览工具<ArrowRight aria-hidden size={16} /></Link>
            </Button>
          </header>
        </div>
      </section>

      <HomeSubscription />

      {directory ? (
        <section className={`${scene.scene} ${styles.external}`} aria-labelledby="external-directory-title" data-nyatwa-scene="resources">
          <div className={`${scene.frame} ${styles.frame}`}>
            <div className={`${scene.art} ${styles.art} ${styles.externalArt}`} aria-hidden="true">
              <span className={`${styles.platform} ${styles.left}`}><XLogo size="42%" /></span>
              <div className={styles.communityDevice}>
                <div className={styles.communityPicture}>
                  <Image src="/images/academy/academy-city-landscape.png" alt="" fill sizes="(max-width: 759px) 166px, 276px" />
                </div>
                <span><HomeGlyph kind="discussion" size={22} />学园都市</span>
              </div>
              <span className={`${styles.platform} ${styles.right}`}><DiscordLogo size="47%" weight="fill" /></span>
            </div>
            <div className={`${scene.copy} ${styles.copy}`}>
              <h2 id="external-directory-title">站外资源</h2>
              <div className={styles.directory}>{directory}</div>
            </div>
          </div>
        </section>
      ) : null}
    </>
  );
}
