import Link from "next/link";
import { ArrowUpRight } from "@phosphor-icons/react/dist/ssr";
import { formatMentorPrice, MENTOR_USDT_NETWORKS, type MentorCatalogItem } from "@wavekb/domain";
import type { CommercePlan, EffectiveMembershipEntitlements } from "@/lib/membership/commerce-types";
import { MentorAvatar } from "./mentor-avatar";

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
      <ul aria-label="导师收款网络" className="flex flex-wrap gap-2">
        {MENTOR_USDT_NETWORKS.map((network) => (
          <li key={network} className="rounded-control border border-academy-border bg-academy-surface px-3 py-2 font-medium text-academy-text">
            USDT {network}
          </li>
        ))}
      </ul>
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
            const startingOffer = mentor.offers.filter((offer) => offer.active !== false && offer.currency === "USDT")
              .reduce<number | null>((price, offer) => price === null ? offer.price_cents : Math.min(price, offer.price_cents), null);
            return (
              <li key={mentor.mentor_id} className="min-w-0">
                <article className="grid h-full grid-rows-[auto_1fr_auto] gap-4 rounded-xl border border-academy-border bg-academy-surface p-5 text-academy-text transition-colors focus-within:border-academy-accent hover:border-academy-accent motion-reduce:transition-none">
                  <header className="grid justify-items-start gap-2">
                    {mentor.verification_label ? <span className="rounded-full border border-academy-border px-3 py-0.5 text-xs font-medium">{mentor.verification_label}</span> : null}
                    <h3 className="break-words text-2xl font-bold tracking-tight [overflow-wrap:anywhere]">{mentor.display_name}</h3>
                    {mentor.headline ? <p className="text-sm text-academy-muted">{mentor.headline}</p> : null}
                    {mentor.specialties.length ? <p className="break-words text-sm">{mentor.specialties.join(" · ")}</p> : null}
                  </header>
                  <div className="grid min-h-28 place-items-center self-center">
                    <MentorAvatar name={mentor.display_name} url={mentor.avatar_url} size="portrait" />
                  </div>
                  <div className="grid gap-2">
                    {startingOffer !== null ? (
                      <>
                        <p className="text-xl font-semibold tabular-nums">{formatMentorPrice(startingOffer)} 起</p>
                        {discount ? <p className="text-sm text-academy-muted">{discount}，以结算报价为准</p> : null}
                      </>
                    ) : <p className="text-sm text-academy-muted">暂未上架 USDT 方案</p>}
                    <Link href={`/mentors/${mentor.mentor_id}`} aria-label={`查看方案 · ${mentor.display_name}`}
                      className="flex min-h-11 items-center justify-center gap-2 rounded-full bg-academy-text px-4 text-center font-semibold text-academy-canvas hover:bg-white focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-academy-accent">
                      查看方案 <ArrowUpRight aria-hidden size={16} />
                    </Link>
                  </div>
                </article>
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
