import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ChatsCircle } from "@phosphor-icons/react/dist/ssr";
import { formatMentorPrice, remainingMentorQuota } from "@wavekb/domain";
import { Button, Card } from "@wavekb/ui";
import { AcademyPageShell } from "@/components/academy-page-shell";
import { MentorSettlementRail } from "@/components/mentor-academy-catalog";
import { MentorAvatar } from "@/components/mentor-avatar";
import { MentorCheckout } from "@/components/mentor-checkout";
import { getCurrentUser } from "@/lib/auth/dal";
import { isPurchasableMentorOffer } from "@/lib/mentor/offer-eligibility";
import { getMentorDetail, listMentorPaymentMethods, listMyMentorAccess } from "@/lib/mentor/server-repository";
import { publicMetadata } from "@/lib/seo";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const mentor = await getMentorDetail(id);
  return publicMetadata({ title: mentor ? `${mentor.display_name}导师` : "导师详情", description: mentor?.headline || "查看导师辅导方案。", path: `/mentors/${id}` });
}

export default async function MentorDetailPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams?: Promise<{ offer?: string | string[] }> }) {
  const { id } = await params;
  const requestedOffer = (await searchParams)?.offer;
  const mentor = await getMentorDetail(id);
  if (!mentor) notFound();
  const actor = await getCurrentUser();
  const [accessList, payment] = await Promise.all([
    actor ? listMyMentorAccess() : Promise.resolve([]),
    actor ? listMentorPaymentMethods(id).then(
      (methods) => ({ methods, error: undefined }),
      () => ({ methods: [], error: "暂时无法核实导师的收款方式，请稍后重试。" }),
    ) : Promise.resolve({ methods: [], error: undefined }),
  ]);
  const access = accessList.find((item) => item.mentor_id === id && ["active", "completion_requested", "disputed"].includes(item.status));
  const offers = mentor.offers.filter(isPurchasableMentorOffer);
  const requestedOfferId = typeof requestedOffer === "string" && offers.some((offer) => offer.id === requestedOffer) ? requestedOffer : undefined;

  return (
    <AcademyPageShell title={mentor.display_name} description={mentor.headline || undefined}
      actions={<Button asChild variant="secondary"><Link href="/mentors"><ArrowLeft aria-hidden size={17} />返回导师目录</Link></Button>}
      footerRail={<MentorSettlementRail />}
    >
      <div className="grid max-w-[52rem] gap-6">
        <Card padding="lg" className="grid gap-5">
          <div className="flex items-start gap-4">
            <MentorAvatar name={mentor.display_name} url={mentor.avatar_url} size="large" />
            <div className="grid min-w-0 gap-2">
              {mentor.verification_label ? <p className="w-fit rounded-full border border-academy-border px-3 py-1 text-sm">{mentor.verification_label}</p> : null}
              {mentor.specialties.length ? <p className="break-words text-sm">{mentor.specialties.join(" · ")}</p> : null}
              {mentor.languages.length ? <p className="text-sm text-academy-muted">语言：{mentor.languages.join("、")}</p> : null}
            </div>
          </div>
          {mentor.bio ? <p className="whitespace-pre-wrap break-words text-sm leading-7 text-academy-muted">{mentor.bio}</p> : null}
          {mentor.credentials.length ? <ul aria-label="导师凭证" className="grid list-disc gap-1 pl-5 text-sm text-academy-muted">{mentor.credentials.map((credential) => <li key={credential}>{credential}</li>)}</ul> : null}
        </Card>
        {access ? (
          <Card padding="lg" className="grid gap-3">
            <h2 className="text-xl font-semibold">已开通专属辅导</h2>
            <p className="text-sm text-academy-muted">本周剩余 {remainingMentorQuota(access)} 次</p>
            <Button asChild className="w-fit"><Link href={`/tutoring/${access.thread_id}`}><ChatsCircle aria-hidden size={18} />进入对话</Link></Button>
          </Card>
        ) : (
          <>
            {(!actor || !payment.methods.length) && offers.length ? (
              <section aria-labelledby="mentor-public-offers" className="grid gap-3">
                <h2 id="mentor-public-offers" className="text-xl font-semibold">辅导方案</h2>
                <ul className="grid gap-3 sm:grid-cols-2">
                  {offers.map((offer) => (
                    <li key={offer.id}>
                      <Card padding="md" className="grid h-full gap-2">
                        <h3 className="font-semibold">{offer.name}</h3>
                        {offer.description ? <p className="break-words text-sm text-academy-muted">{offer.description}</p> : null}
                        <p className="text-sm tabular-nums">{formatMentorPrice(offer.price_cents)} · {offer.duration_days} 天 · 每周 {offer.weekly_questions} 次</p>
                      </Card>
                    </li>
                  ))}
                </ul>
              </section>
            ) : null}
            {payment.error ? <p role="alert" className="text-sm text-academy-muted">{payment.error}</p> : null}
            <MentorCheckout actorId={actor?.id ?? null} mentorName={mentor.display_name} offers={offers}
              paymentMethods={payment.methods} paymentMethodsError={payment.error} returnPath={`/mentors/${id}`} initialOfferId={requestedOfferId} />
          </>
        )}
      </div>
    </AcademyPageShell>
  );
}
