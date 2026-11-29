import Link from "next/link";
import { ArrowRight, ArrowUpRight, BookOpenText, ChatsCircle, DiscordLogo, XLogo } from "@phosphor-icons/react/dist/ssr";
import { BOARDS, COMMUNITY_NAV_BOARD_SLUGS } from "@wavekb/domain";
import { Card } from "@wavekb/ui";
import { AcademyPageShell } from "@/components/academy-page-shell";
import { DirectoryAvatar } from "@/components/directory-avatar";
import { listPublicDirectory, type DirectoryResource } from "@/lib/directory/server-repository";

function DirectoryGroup({ platform, resources }: { platform: "x" | "discord"; resources: DirectoryResource[] }) {
  const isX = platform === "x";
  return (
    <section className="grid self-start content-start gap-4" aria-labelledby={`directory-${platform}`}>
      <header className="flex items-start gap-3 border-b border-border pb-3">
        <span className="mt-0.5 grid size-9 shrink-0 place-items-center rounded-[var(--radius-control)] bg-surface-subtle text-primary">{isX ? <XLogo aria-hidden size={18} /> : <DiscordLogo aria-hidden size={20} weight="fill" />}</span>
        <div>
          <h3 id={`directory-${platform}`} className="text-lg font-semibold">{isX ? "X 波浪理论研究者" : "Discord 波浪理论社区"}</h3>
          <p className="mt-1 text-sm leading-6 text-muted-foreground">{isX ? "关注公开的波浪分析、研究观点与市场图表。" : "进入波浪理论学习、讨论与复盘社区。"}</p>
        </div>
      </header>
      {resources.length ? (
        <div className="grid gap-px overflow-hidden rounded-[var(--radius-card)] border border-border bg-border shadow-[var(--shadow-xs)] sm:grid-cols-2">
          {resources.map((resource) => (
            <a key={resource.id} href={resource.url} target="_blank" rel="noopener noreferrer" className="group grid min-h-[6.5rem] grid-cols-[auto_1fr_auto] content-center items-center gap-3 bg-surface p-4 transition-colors hover:bg-surface-subtle focus-visible:z-10">
              <DirectoryAvatar src={resource.avatar_url} fallback={isX ? "X" : "D"} name={resource.name} />
              <span className="min-w-0">
                <strong className="block truncate text-sm font-semibold">{resource.name}</strong>
                <span className="mt-1 line-clamp-2 block text-xs leading-5 text-muted-foreground">{resource.description || (isX ? "X 波浪理论研究者" : "Discord 波浪理论社区")}</span>
              </span>
              <ArrowUpRight aria-hidden size={17} className="text-muted-foreground transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-primary" />
            </a>
          ))}
        </div>
      ) : <p className="rounded-[var(--radius-card)] border border-dashed border-border bg-surface px-4 py-5 text-sm text-muted-foreground">这一分区暂时没有已上架推荐。</p>}
    </section>
  );
}

export default async function HomePage() {
  const directory = await listPublicDirectory();

  return (
    <AcademyPageShell
      className="academy-home"
      eyebrow="Wave theory research"
      title="大约2000年前，有个人说过一些话，其真理响彻了几个世纪："
      description={<q className="academy-home__quote">一代过去，一代又来。地却永远长存。日头出来，日头落下，急归所出之地。风往南刮，又向北转，不住地旋转，而且返回转行原道。江河都往海里流，海却不满。江河从何处流，仍归还何处……已有的事，后必再有。已行的事，后必再行。日光之下并无新事。</q>}
    >
      <aside className="academy-home__boards" aria-labelledby="academy-home-boards">
        <h2 id="academy-home-boards" className="academy-home__section-title">社区板块</h2>
        {COMMUNITY_NAV_BOARD_SLUGS.map((slug, index) => (
          <Card asChild key={slug} variant="interactive" padding="sm" className="group">
            <Link href={`/community/${slug}`} className="grid grid-cols-[auto_1fr_auto] items-center gap-4">
              <span className="grid size-10 place-items-center rounded-[var(--radius-control)] bg-primary-selected text-primary">
                {index % 2 ? <ChatsCircle aria-hidden size={21} weight="duotone" /> : <BookOpenText aria-hidden size={21} weight="duotone" />}
              </span>
              <span className="min-w-0">
                <strong className="block text-sm font-semibold">{BOARDS[slug].title}</strong>
                <span className="mt-1 block text-xs leading-5 text-muted-foreground">{BOARDS[slug].description}</span>
              </span>
              <ArrowRight aria-hidden size={18} className="text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-primary" />
            </Link>
          </Card>
        ))}
      </aside>
      <section className="academy-home__directory" aria-labelledby="external-directory-title">
        <header className="grid max-w-2xl gap-2">
          <span className="eyebrow">External research</span>
          <h2 id="external-directory-title" className="text-title font-semibold tracking-[-0.03em]">外部研究与交流社区</h2>
          <p className="text-sm leading-6 text-muted-foreground">收录公开的波浪理论研究账号与交流社群，内容仅供参考，不代表本站观点。</p>
        </header>
        <div className="grid items-start gap-8 lg:grid-cols-2">
          <DirectoryGroup platform="x" resources={directory.filter((item) => item.platform === "x")} />
          <DirectoryGroup platform="discord" resources={directory.filter((item) => item.platform === "discord")} />
        </div>
      </section>
    </AcademyPageShell>
  );
}
