import Image from "next/image";
import Link from "next/link";
import { Suspense } from "react";
import { ArrowRight, ArrowUpRight, DiscordLogo, XLogo } from "@phosphor-icons/react/dist/ssr";
import { BOARDS } from "@wavekb/domain";
import { Button, Card } from "@wavekb/ui";
import { DirectoryAvatar } from "@/components/directory-avatar";
import { HomeFeatureScenes } from "@/components/home-feature-scenes";
import { HomeGlyphBadge } from "@/components/home-glyph";
import { getCurrentUser } from "@/lib/auth/dal";
import { authContinuationPath } from "@/lib/auth/return-path";
import { listRecentPublishedPosts } from "@/lib/community/server-repository";
import { listPublicDirectory, type DirectoryResource } from "@/lib/directory/server-repository";
import styles from "./home.module.css";

const HERO_ICONS = ["library", "discussion", "analysis"] as const;
const CLOUDS = [1, 2, 3, 4] as const;
const discussionDate = new Intl.DateTimeFormat("zh-CN", { dateStyle: "medium", timeStyle: "short" });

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
  if (!user) return <p className={styles.discussionNote}>登录后可以看帖子。 <Link className="font-medium text-primary underline underline-offset-4" href={authContinuationPath("/login", "/#home-community")} prefetch={false}>登录</Link></p>;

  const posts = await listRecentPublishedPosts().catch(() => null);
  if (!posts) return <p className={styles.discussionNote}>暂时读不到帖子，可以先逛板块。</p>;
  if (!posts.length) return <p className={styles.discussionNote}>还没有帖子。</p>;

  return (
    <Card asChild padding="none" className={styles.discussions}>
      <ul role="list" aria-label="最近发布的帖子">
        {posts.map(({ id, board, title, created_at }) => (
          <li key={id}>
            <Link href={`/community/post/${id}`} prefetch={false}>
              <strong>{title}</strong>
              <span>{BOARDS[board].title} <time dateTime={created_at}>{discussionDate.format(new Date(created_at))}</time></span>
              <ArrowRight aria-hidden size={16} />
            </Link>
          </li>
        ))}
      </ul>
    </Card>
  );
}

export default function HomePage() {
  return (
    <main className={`nyatwa-landing ${styles.home}`}>
      <section className={styles.hero} aria-labelledby="home-title" data-nyatwa-hero>
        <div className={styles.icons} aria-hidden="true">
          {HERO_ICONS.map((kind) => <HomeGlyphBadge key={kind} kind={kind} />)}
        </div>
        <div className={styles.cloudField} aria-hidden="true">
          <div className={styles.cloudTrack}>
            {[0, 1].map((tile) => (
              <div key={tile} className={styles.cloudTile}>
                {CLOUDS.map((cloud) => (
                  <picture key={cloud}>
                    <source media="(max-width: 759px)" srcSet={`/images/nyatwa/cloud-${cloud}-mobile.webp`} />
                    <Image src={`/images/nyatwa/cloud-${cloud}.webp`} alt="" width={800} height={400} unoptimized loading="eager" />
                  </picture>
                ))}
              </div>
            ))}
          </div>
        </div>
        <div className={styles.heroContent}>
          <h1 id="home-title" className={styles.title}>艾略特波浪理论社区</h1>
          <p className={styles.lede}>同一张走势图，你从哪儿开始数？来看看别人怎么标，也可以贴一张自己的图，聊聊哪里拿不准。</p>
          <nav className={styles.heroExplore} aria-label="首页入口">
            <Button asChild className={styles.heroAction}>
              <a href="#home-community" data-analytics-event="community_open"><span>逛社区</span></a>
            </Button>
            <Button asChild variant="secondary" className={`${styles.heroAction} ${styles.heroSecondary}`}>
              <Link href="/community/idea_sharing/new" prefetch={false}><span>发帖</span></Link>
            </Button>
          </nav>
        </div>
      </section>

      <HomeFeatureScenes
        recentDiscussions={<Suspense fallback={null}><RecentDiscussions /></Suspense>}
        directory={<Suspense fallback={<p className="text-sm text-muted-foreground">正在加载外部资源…</p>}><PublicDirectory /></Suspense>}
      />

      <details className={styles.epigraph}>
        <summary>关于市场的循环</summary>
        <blockquote><q>一代过去，一代又来。地却永远长存。日头出来，日头落下，急归所出之地。风往南刮，又向北转，不住地旋转，而且返回转行原道。江河都往海里流，海却不满。江河从何处流，仍归还何处……已有的事，后必再有。已行的事，后必再行。日光之下并无新事。</q></blockquote>
      </details>
    </main>
  );
}
