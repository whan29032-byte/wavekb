import Link from "next/link";
import { ArrowUpRight } from "@phosphor-icons/react/dist/ssr";
import { formatMentorPrice, type MentorCatalogItem, type MentorOffer } from "@wavekb/domain";
import { Badge, Button, Card } from "@wavekb/ui";
import type { CommercePlan, EffectiveMembershipEntitlements } from "@/lib/membership/commerce-types";
import { isPurchasableMentorOffer, type MentorAvailability } from "@/lib/mentor/offer-eligibility";
import { MentorAvatar } from "./mentor-avatar";
import { AcademyNetworkBadges } from "./academy-payment-rail";
import styles from "./membership-plans-catalog.module.css";

type CatalogDiscountPlan = Pick<CommercePlan, "key" | "mentor_discount_bps">;

function mentorDiscounts(plans: readonly CatalogDiscountPlan[], effective?: EffectiveMembershipEntitlements) {
  if (effective?.eligible && effective.has_vip && effective.mentor_discount_bps > 0) {
    return `当前会员 ${(10000 - effective.mentor_discount_bps) / 1000} 折`;
  }
  return ["vip", "svip"].flatMap((tier) => {
    const discount = plans.find((plan) => plan.key === tier)?.mentor_discount_bps ?? 0;
    return discount > 0 ? [`${tier.toUpperCase()} ${(10000 - discount) / 1000} 折`] : [];
  }).join(" · ");
}

export function MentorSettlementRail() {
  return (
    <div className="flex flex-wrap items-center gap-x-5 gap-y-3 text-sm text-academy-muted">
      <p>导师服务直接结算，到账后由导师确认</p>
      <AcademyNetworkBadges label="导师收款网络" />
    </div>
  );
}

export function MentorAcademyCatalog({ catalog, availability = {}, plans = [], effective, hideHeading = false }: {
  catalog: MentorCatalogItem[] | null;
  availability?: MentorAvailability;
  plans?: readonly CatalogDiscountPlan[];
  effective?: EffectiveMembershipEntitlements;
  hideHeading?: boolean;
}) {
  const discount = mentorDiscounts(plans, effective);
  const directory = (
    <section aria-labelledby="mentor-directory-title" className="grid gap-4">
      <h2 id="mentor-directory-title" className={hideHeading ? "sr-only" : "text-2xl font-semibold text-academy-text"}>导师目录</h2>
      {catalog?.length ? (
        <ul aria-label="导师列表" className="grid w-full max-w-[42rem] gap-3 sm:grid-cols-2">
          {catalog.map((mentor) => {
            const status = availability[mentor.mentor_id];
            const startingOffer = mentor.offers.filter(isPurchasableMentorOffer)
              .reduce<MentorOffer | null>((best, offer) => !best || offer.price_cents < best.price_cents ? offer : best, null);
            return (
              <li key={mentor.mentor_id} className="min-w-0">
                <Card asChild radius="panel" variant="interactive" className="academy-mentor-card grid h-full grid-rows-[auto_1fr_auto] gap-4 focus-within:border-primary">
                  <article>
                    <header className="grid justify-items-start gap-2">
                      {mentor.verification_label ? <Badge variant="outline">{mentor.verification_label}</Badge> : null}
                      <h3 className="type-heading text-2xl [overflow-wrap:anywhere]">{mentor.display_name}</h3>
                      {mentor.headline ? <p className="text-sm text-academy-muted">{mentor.headline}</p> : null}
                      {mentor.specialties.length ? <p className="break-words text-sm">{mentor.specialties.join(" · ")}</p> : null}
                    </header>
                    <div className="grid min-h-28 place-items-center self-center">
                      <MentorAvatar name={mentor.display_name} url={mentor.avatar_url} size="portrait" />
                    </div>
                    <div className="grid gap-2">
                      {startingOffer && (
                        <p className={`text-sm font-semibold ${status === "closed" ? "text-warning" : "text-academy-muted"}`}>
                          {status === "closed" ? "暂未开放下单" : status === "open" ? "已开放下单" : "请在详情页核实下单状态"}
                        </p>
                      )}
                      {startingOffer !== null ? (
                        <>
                          <p className="text-2xl font-semibold tabular-nums">{formatMentorPrice(startingOffer.price_cents)} 起</p>
                          <p className="text-sm tabular-nums">服务 {startingOffer.duration_days} 天 · 每周可提问 {startingOffer.weekly_questions} 次</p>
                          {discount && status !== "closed" ? <p className="text-sm text-academy-muted">{discount}，以结算报价为准</p> : null}
                        </>
                      ) : <p className="text-sm text-academy-muted">暂未上架 USDT 方案</p>}
                      <Button asChild variant="secondary">
                        <Link href={`/mentors/${mentor.mentor_id}`} aria-label={`查看方案 · ${mentor.display_name}`}>
                          查看方案 <ArrowUpRight aria-hidden size={16} />
                        </Link>
                      </Button>
                    </div>
                  </article>
                </Card>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="max-w-[42rem] rounded-xl border border-academy-border bg-academy-surface p-5 text-sm text-academy-muted">
          {catalog === null ? "暂时无法读取导师目录，请稍后刷新页面。" : "暂无已上架的导师。"}
        </p>
      )}
      {!hideHeading && catalog?.length ? <MentorSettlementRail /> : null}
    </section>
  );
  if (!hideHeading || !catalog?.length) return directory;
  return (
    <div className={styles.layout}>
      {directory}
      <aside aria-labelledby="tutoring-guide-title" className={styles.guide}>
        <h2 id="tutoring-guide-title" className="text-xl font-semibold">一对一辅导说明</h2>
        <section>
          <h3 className="font-semibold">如何选方案？</h3>
          <p>卡片显示起价对应的服务天数和每周提问次数。点击「查看方案」可比较这位导师的全部方案。</p>
        </section>
        <section>
          <h3 className="font-semibold">会员有哪些优惠？</h3>
          <p>辅导单独购买。可先<Link href="/subscribe" className="font-semibold text-academy-accent underline underline-offset-4">对照会员权益</Link>，再查看新订单的实际报价。</p>
        </section>
        <section>
          <h3 className="font-semibold">在哪里提问？</h3>
          <p>导师确认收款后，在「我的辅导」中打开专属会话，提问或查看回复。</p>
          <p>平台未统一规定回复时限，请查看导师的服务说明。</p>
        </section>
      </aside>
    </div>
  );
}
