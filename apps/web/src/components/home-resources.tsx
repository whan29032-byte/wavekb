import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowRight, DiscordLogo, XLogo } from "@phosphor-icons/react/dist/ssr";
import { Button } from "@wavekb/ui";
import { HomeGlyph } from "./home-glyph";
import scene from "./home-scene.module.css";
import styles from "./home-resources.module.css";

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

      <section className={`${scene.scene} ${styles.learning}`} aria-labelledby="learning-title" data-nyatwa-scene="learning">
        <div className={`${scene.frame} ${styles.frame}`}>
          <nav className={`${scene.art} ${styles.art} ${styles.learningArt}`} aria-label="学习和会员服务">
            <div className={styles.workbook}>
              <Link href="/courses" prefetch={false} className={styles.workbookLink}>
                <HomeGlyph kind="course" size={26} />
                <span><strong>课程</strong><span>看课程内容与授课导师。</span></span>
              </Link>
              <Link href="/mentors" prefetch={false} className={styles.workbookLink}>
                <HomeGlyph kind="mentor" size={26} />
                <span><strong>导师</strong><span>看导师介绍与服务。</span></span>
              </Link>
            </div>
            <Link href="/membership/plans" prefetch={false} className={`${styles.bubble} ${styles.left}`}>
              <HomeGlyph kind="membership" size={20} />
              <span><strong>订阅方案</strong><span>比较 VIP 和 SVIP 权益。</span></span>
            </Link>
            <Link href="/membership" prefetch={false} className={`${styles.bubble} ${styles.right}`}>
              <HomeGlyph kind="account" size={20} />
              <span><strong>我的会员</strong><span>查看权益与订单。</span></span>
            </Link>
          </nav>
          <header className={`${scene.copy} ${styles.copy}`}>
            <h2 id="learning-title">课程、导师和会员</h2>
          </header>
        </div>
      </section>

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
