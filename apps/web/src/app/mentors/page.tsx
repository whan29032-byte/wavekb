import type { Metadata } from "next";
import Link from "next/link";
import { ArrowUpRight } from "@phosphor-icons/react/dist/ssr";
import { remainingMentorQuota } from "@wavekb/domain";
import { Button } from "@wavekb/ui";
import { AcademyPageShell } from "@/components/academy-page-shell";
import { MentorAcademyCatalog, MentorSettlementRail } from "@/components/mentor-academy-catalog";
import { MentorAvatar } from "@/components/mentor-avatar";
import { getCurrentUser } from "@/lib/auth/dal";
import { getMentorCatalogDiscountPlans, getMyMentorSettings, listMentorCatalog, listMyMentorAccess } from "@/lib/mentor/server-repository";
import { publicPageMetadata } from "@/lib/public-page-metadata";

export const metadata: Metadata = publicPageMetadata("mentors");

export default async function MentorsPage() {
  const actor = await getCurrentUser();
  const [catalog, plans, accessList, settings] = await Promise.all([
    listMentorCatalog().catch(() => null),
    getMentorCatalogDiscountPlans().catch(() => []),
    actor ? listMyMentorAccess().catch(() => []) : [],
    actor ? getMyMentorSettings().catch(() => null) : null,
  ]);
  const currentAccess = accessList.filter((item) => ["active", "completion_requested", "disputed"].includes(item.status));

  return (
    <AcademyPageShell title="导师" description="选择导师，查看课程与一对一服务方案。"
      actions={<>
        <Button asChild variant="secondary"><Link href={actor ? "/tutoring" : "/login?next=%2Ftutoring"}>我的辅导 <ArrowUpRight aria-hidden size={16} /></Link></Button>
        {settings?.profile ? <Button asChild variant="secondary"><Link href="/mentor/manage">管理导师服务</Link></Button> : null}
      </>}
      footerRail={<MentorSettlementRail />}
    >
      <div className="grid gap-8">
        <MentorAcademyCatalog catalog={catalog} plans={plans} hideHeading />
        {currentAccess.length ? (
          <section className="grid max-w-[42rem] gap-3" aria-labelledby="active-tutoring-title">
            <h2 id="active-tutoring-title" className="text-xl font-semibold">正在进行的辅导</h2>
            <ul className="grid gap-3 sm:grid-cols-2">
              {currentAccess.map((access) => (
                <li key={access.entitlement_id}>
                  <Link href={`/tutoring/${access.thread_id}`} className="flex items-center gap-3 rounded-xl border border-academy-border bg-academy-surface p-3 hover:border-academy-accent focus-visible:ring-2 focus-visible:ring-ring">
                    <MentorAvatar name={access.mentor_name} url={access.mentor_avatar_url} />
                    <span className="min-w-0 flex-1">
                      <strong className="block break-words">{access.mentor_name}</strong>
                      <span className="text-sm text-academy-muted">本周剩余 {remainingMentorQuota(access)} 次</span>
                    </span>
                    <ArrowUpRight aria-hidden size={16} className="shrink-0 text-academy-accent" />
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ) : null}
      </div>
    </AcademyPageShell>
  );
}
