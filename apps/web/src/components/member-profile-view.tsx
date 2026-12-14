import { Books, ChartLine, ClockCounterClockwise, LockSimple, Notebook, NotePencil } from "@phosphor-icons/react/dist/ssr";
import type { CommunityPost, MemberProfile } from "@wavekb/domain";
import type { MemberSocialState, PersonalSpaceSummary } from "@/lib/member/server-repository";
import { LearningShelf } from "./reading-shelf";
import { StartPost } from "./home-community";
import { MemberProfileActions } from "./member-profile-actions";
import { Pagination } from "./pagination";
import { PersonalCenterShortcuts } from "./personal-center-shortcuts";
import { PostCard } from "./post-card";
import { ProfileCard } from "./profile-card";
import styles from "./member-profile.module.css";

type Props = {
  profile: MemberProfile;
  actorId: string | null;
  social: MemberSocialState;
  personal: PersonalSpaceSummary | null;
  published: { items: CommunityPost[]; total: number; boardCount: number; hasNext: boolean };
  page: number;
};

function ResearchStats({ summary }: { summary: PersonalSpaceSummary | null }) {
  return (
    <section className={styles.stats} id="personal-research" aria-label="个人研究统计" tabIndex={-1}>
      <div className={styles.row}>
        <h2 className="type-editorial text-xl">研究记录</h2>
        <span className={styles.private}><LockSimple aria-hidden size={15} />仅自己可见</span>
      </div>
      {summary ? <>
        <dl className={styles.numbers}>
          {([
            ["复盘", summary.reviews, ClockCounterClockwise],
            ["交易日记", summary.journals, Notebook],
            ["研究草稿", summary.drafts, NotePencil],
            ["交易分析", summary.analyses, ChartLine],
          ] as const).map(([label, value, Icon]) =>
            <div key={label}><dt><Icon size={17} aria-hidden />{label}</dt><dd>{value.toLocaleString("zh-CN")}</dd></div>)}
        </dl>
        <dl className={styles.points}><dt>研究积分</dt><dd>{summary.points.toLocaleString("zh-CN")}</dd></dl>
      </> : <p className="text-sm text-muted-foreground">暂时无法读取研究统计，请稍后刷新。</p>}
    </section>
  );
}

export function MemberProfileView({ profile, actorId, personal, published, social, page }: Props) {
  const owner = actorId === profile.id;
  return (
    <div className={styles.page}>
      <ProfileCard profile={profile} actions={
        <MemberProfileActions actorId={actorId} profileId={profile.id} initialFollowing={social.following} initialConnection={social.connection} profile={profile} />
      } />
      {owner && <PersonalCenterShortcuts includeOrders />}
      <div className={owner ? styles.columns : undefined}>
        <section className={styles.feed} aria-labelledby="member-posts-title">
          <div className={styles.row}>
            <div className={styles.summary}>
              <h2 id="member-posts-title" className="type-editorial text-heading">{owner ? "我的公开研究" : "公开研究"}</h2>
              <p>{published.total.toLocaleString("zh-CN")} 篇 · {published.boardCount} 个板块</p>
            </div>
            {owner ? <div className="flex flex-wrap items-center gap-3">
              <a href="#personal-learning" className={styles.jump}><Books size={16} aria-hidden />我的学习</a>
              <a href="#personal-research" className={styles.jump}><LockSimple size={15} aria-hidden />研究记录</a>
              <StartPost />
            </div> : null}
          </div>
          {published.items.length ? <div className={styles.publications}>
            {published.items.map((post) => <PostCard key={post.id} post={post} profileEntry />)}
          </div> :
            <p className={styles.empty}>{page > 1 ? "这一页没有更多内容。" : owner ? "还没有公开帖子。发帖后，已发布的内容会显示在这里。" : "这位研究者还没有公开内容。"}</p>}
          {(published.hasNext || page > 1) && <Pagination page={page} hasNext={published.hasNext} pathname={`/member/${profile.public_uid}`} fragment="member-posts-title" />}
        </section>
        {owner ? <aside className={styles.aside} aria-label="我的个人空间">
          <LearningShelf />
          <ResearchStats summary={personal} />
        </aside> : null}
      </div>
    </div>
  );
}
