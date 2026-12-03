import Link from "next/link";
import { ArrowUpRight } from "@phosphor-icons/react/dist/ssr";
import { formatMentorPrice, type MentorCatalogItem } from "@wavekb/domain";
import { Badge, Button, Card } from "@wavekb/ui";
import type { CommercePlan, EffectiveMembershipEntitlements } from "@/lib/membership/commerce-types";
import { isPurchasableMentorOffer } from "@/lib/mentor/offer-eligibility";
import { MentorAvatar } from "./mentor-avatar";
import { AcademyNetworkBadges } from "./academy-payment-rail";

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

export function MentorAcademyCatalog({ catalog, plans = [], effective, hideHeading = false }: {
  catalog: MentorCatalogItem[] | null;
  plans?: readonly CatalogDiscountPlan[];
  effective?: EffectiveMembershipEntitlements;
  hideHeading?: boolean;
}) {
  const discount = mentorDiscounts(plans, effective);
  return (
    <section aria-labelledby="mentor-directory-title" className="grid gap-4">
      <h2 id="mentor-directory-title" className={hideHeading ? "sr-only" : "text-2xl font-semibold text-academy-text"}>导师目录</h2>
      {catalog?.length ? (
        <ul aria-label="导师列表" className="grid w-full max-w-[42rem] gap-3 sm:grid-cols-2">
          {catalog.map((mentor) => {
            const startingOffer = mentor.offers.filter(isPurchasableMentorOffer)
              .reduce<number | null>((price, offer) => price === null ? offer.price_cents : Math.min(price, offer.price_cents), null);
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
                      {startingOffer !== null ? (
                        <>
                          <p className="text-2xl font-semibold tabular-nums">{formatMentorPrice(startingOffer)} 起</p>
                          {discount ? <p className="text-sm text-academy-muted">{discount}，以结算报价为准</p> : null}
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
}
