import Image from "next/image";
import Link from "next/link";
import { Suspense } from "react";
import { ArrowUpRight, ArrowRight, DiscordLogo, XLogo } from "@phosphor-icons/react/dist/ssr";
import { SOURCE_BOOK_ID } from "@/lib/knowledge/book-catalog";
import { DirectoryAvatar } from "@/components/directory-avatar";
import { HomeFeatureScenes } from "@/components/home-feature-scenes";
import { HomeGlyph } from "@/components/home-glyph";
import { WaveCaseLink } from "@/components/wave-case";
import { PostCard } from "@/components/post-card";
import { boardPostPreviews } from "@/lib/community/post-previews";
import { casePath, exampleCount, prices } from "@/lib/knowledge/wave-example";
import { ReadingShelf, ReadingShortcut } from "@/components/reading-shelf";
import { getCurrentUser } from "@/lib/auth/dal";
import { authContinuationPath } from "@/lib/auth/return-path";
import { listRecentPublishedPosts } from "@/lib/community/server-repository";
import { listPublicDirectory, type DirectoryResource } from "@/lib/directory/server-repository";
import styles from "./home.module.css";

function DirectoryGroup({ platform, resources }: { platform: "x" | "discord"; resources: DirectoryResource[] }) {
  if (resources.length === 0) return null;

  const isX = platform === "x";
  return (
    <section className="grid min-w-0 self-start gap-2" aria-labelledby={`directory-${platform}`}>
      <header className="flex items-center gap-2 border-b border-border-subtle pb-2">
        {isX ? <XLogo aria-hidden size={17} className="shrink-0 text-primary" /> : <DiscordLogo aria-hidden size={18} className="shrink-0 text-primary" weight="fill" />}
        <h3 id={`directory-${platform}`} className="min-w-0 font-semibold [overflow-wrap:anywhere]">{isX ? "X 波浪理论研究者" : "Discord 波浪理论社区"}</h3>
      </header>
      <ul role="list" className="divide-y divide-border-subtle">
        {resources.map((resource) => (
          <li key={resource.id}>
            <a href={resource.url} target="_blank" rel="noopener noreferrer" className="group grid min-h-11 grid-cols-[auto_minmax(0,1fr)_auto] items-start gap-3 rounded-control p-2 hover:bg-surface-sunken focus-visible:outline-offset-[-3px]">
              <DirectoryAvatar src={resource.avatar_url} fallback={isX ? "X" : "D"} name={resource.name} />
              <span className="min-w-0 [overflow-wrap:anywhere]">
                <strong className="block font-semibold group-hover:underline">{resource.name}</strong>
                {resource.description ? <span className="block text-sm leading-relaxed text-muted-foreground">{resource.description}</span> : null}
              </span>
              <ArrowUpRight aria-hidden size={16} className="mt-1 text-muted-foreground" />
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}

async function PublicDirectory() {
  const directory = await listPublicDirectory();
  if (directory.length === 0) return <p className="text-sm text-muted-foreground">暂无站外推荐。</p>;

  const researchers = directory.filter((item) => item.platform === "x");
  const communities = directory.filter((item) => item.platform === "discord");
  return (
    <div className={`grid items-start gap-x-6 gap-y-4 ${researchers.length && communities.length ? "sm:grid-cols-2" : "max-w-xl"}`}>
      <DirectoryGroup platform="x" resources={researchers} />
      <DirectoryGroup platform="discord" resources={communities} />
    </div>
  );
}

async function RecentDiscussions() {
  const user = await getCurrentUser().catch(() => undefined);
  if (user === undefined) return <p className={styles.discussionNote}>暂时读不到帖子，可以先逛板块。</p>;
  if (!user) return (
    <>
      <a className={styles.openTopic} href={casePath + "#compare-counts"}>
        <div>
          <span>公开练习 · 同图不同数浪</span>
          <strong>A 浪止于 70 还是 60？</strong>
          <p>换一个转折点，比较两种标法的 B 浪回撤。</p>
          <span>试试两种标法 <ArrowRight size={16} aria-hidden /></span>
        </div>
        <div className={styles.retracements} aria-hidden="true">
          <small>B 浪回撤</small>
          {[prices[3], prices[exampleCount.a]].map((a) => {
            const percent = Number((100 * (prices[exampleCount.b] - a) / (prices[0] - a)).toFixed(1));
            return <div key={a}>
              <span>A {a}</span>
              <i><i style={{ width: percent + "%" }} /></i>
              <b>{percent}%</b>
            </div>;
          })}
        </div>
      </a>
      <p className={styles.discussionNote}>登录后可以看帖子。 <Link className="font-medium text-primary underline underline-offset-4" href={authContinuationPath("/login", "/#home-community")} prefetch={false}>登录</Link></p>
    </>
  );

  const posts = await listRecentPublishedPosts().catch(() => null);
  if (!posts) return <p className={styles.discussionNote}>暂时读不到帖子，可以先逛板块。</p>;
  if (!posts.length) return <p className={styles.discussionNote}>还没有帖子。发一张图，分享你的数浪思路。</p>;

  return (
    <ul role="list" aria-label="最近发布的帖子" className={styles.discussions}>
      {posts.map((post) => (
        <li key={post.id}>
          <PostCard post={post} compact previews={boardPostPreviews(post)} />
        </li>
      ))}
    </ul>
  );
}

export default function HomePage() {
  return (
    <main className={`nyatwa-landing ${styles.home}`}>
      <section className={styles.hero} aria-labelledby="home-title" data-nyatwa-hero>
        <picture className={styles.landscape}>
          <source media="(min-width: 960px)" srcSet="/images/academy/academy-city-landscape.webp" />
          <Image src="/images/nyatwa/cloud-3-mobile.webp" alt="" width={800} height={400} unoptimized loading="eager" />
        </picture>
        <div className={styles.heroContent}>
          <div className={styles.intro}>
            <p className={styles.kicker} lang="en">Elliott Wave Principle</p>
            <h1 id="home-title" aria-label="艾略特波浪理论社区" className={styles.title}>艾略特波浪理论社区</h1>
            <p className={styles.lede}>同一张走势图，你从哪儿开始数？</p>
            <nav className={styles.heroExplore} aria-label="首页入口">
              <ReadingShortcut defaultHref={`/knowledge/books/${SOURCE_BOOK_ID}#book-text`}>
                <HomeGlyph kind="library" />
              </ReadingShortcut>
              <Link href="/knowledge#knowledge-search" prefetch={false}>
                <HomeGlyph kind="search" /><span>查规则</span>
              </Link>
              <a href="#home-community"><HomeGlyph kind="discussion" /><span>逛社区</span><ArrowRight aria-hidden size={15} /></a>
              <Link href="/tutoring" prefetch={false}><HomeGlyph kind="mentor" /><span>我的辅导</span><ArrowRight aria-hidden size={15} /></Link>
            </nav>
          </div>
          <WaveCaseLink />
        </div>
      </section>

      <ReadingShelf />
      <HomeFeatureScenes
        recentDiscussions={<Suspense fallback={<p className={styles.discussionNote}>正在加载讨论…</p>}><RecentDiscussions /></Suspense>}
        directory={<Suspense fallback={<p className="text-sm text-muted-foreground">正在加载外部资源…</p>}><PublicDirectory /></Suspense>}
      />

      <details className={styles.epigraph}>
        <summary>关于市场的循环</summary>
        <blockquote><q>一代过去，一代又来。地却永远长存。日头出来，日头落下，急归所出之地。风往南刮，又向北转，不住地旋转，而且返回转行原道。江河都往海里流，海却不满。江河从何处流，仍归还何处……已有的事，后必再有。已行的事，后必再行。日光之下并无新事。</q></blockquote>
      </details>
    </main>
  );
}
