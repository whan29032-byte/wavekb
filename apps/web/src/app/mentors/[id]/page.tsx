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
import { catalogPath } from "@/lib/mentor/course-selection";
import { isPurchasableMentorOffer } from "@/lib/mentor/offer-eligibility";
import { getMentorDetail, isAcademyCourseOfferAvailable, listMentorPaymentMethods, listMyMentorAccess, mentorAvailability } from "@/lib/mentor/server-repository";
import { publicMetadata } from "@/lib/seo";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const mentor = await getMentorDetail(id);
  return publicMetadata({ title: mentor ? `${mentor.display_name}导师` : "导师详情", description: mentor?.headline || "查看导师辅导方案。", path: `/mentors/${id}` });
}

export default async function MentorDetailPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams?: Promise<{ offer?: string | string[]; course?: string | string[] }> }) {
  const { id } = await params;
  const query = await searchParams;
  const requestedOffer = query?.offer;
  const requestedCourse = query?.course;
  const isCourseCheckout = requestedCourse !== undefined;
  const courseId = typeof requestedCourse === "string" && /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(requestedCourse) ? requestedCourse : undefined;
  const mentor = await getMentorDetail(id);
  if (!mentor) notFound();
  const listedOffers = mentor.offers.filter(isPurchasableMentorOffer);
  const selectedOffer = typeof requestedOffer === "string" ? listedOffers.find((offer) => offer.id === requestedOffer) : undefined;
  const courseStatus = isCourseCheckout && courseId && selectedOffer
    ? await isAcademyCourseOfferAvailable(courseId, id, selectedOffer.id).then((available) => available ? "available" : "unavailable", () => "failed")
    : isCourseCheckout ? "unavailable" : "standalone";
  const actor = await getCurrentUser();
  const [accessList, payment, guestStatus] = await Promise.all([
    actor ? listMyMentorAccess() : Promise.resolve([]),
    actor ? listMentorPaymentMethods(id).then(
      (methods) => ({ methods, error: undefined }),
      () => ({ methods: [], error: "暂时无法核实导师的收款方式，请稍后重试。" }),
    ) : Promise.resolve({ methods: [], error: undefined }),
    !actor && listedOffers.length ? mentorAvailability([id]).then((result) => result[id]) : undefined,
  ]);
  const access = accessList.find((item) => item.mentor_id === id && ["active", "completion_requested", "disputed"].includes(item.status));
  const offers = isCourseCheckout ? courseStatus === "available" && selectedOffer ? [selectedOffer] : [] : listedOffers;
  const requestedOfferId = courseStatus === "standalone" || courseStatus === "available" ? selectedOffer?.id : undefined;

  const fromCourses = isCourseCheckout || Boolean(requestedOfferId);
  // Preserve the original reference for re-selection, even when it can no longer be purchased.
  const returnOffer = typeof requestedOffer === "string" && requestedOffer.length <= 64 ? requestedOffer : undefined;
  const backTo = fromCourses ? catalogPath({ course: courseId, offer: returnOffer }) : "/subscribe?tab=mentors";
  const showOffers = (!actor || !payment.methods.length) && offers.length > 0 && !access;
  const specialties = mentor.specialties.filter(item => item && item !== "全部");

  return (
    <AcademyPageShell title={mentor.display_name} description={mentor.headline || undefined}
      actions={<Button asChild variant="secondary"><Link href={backTo}><ArrowLeft aria-hidden size={17} />{fromCourses ? "返回课程目录" : "返回导师目录"}</Link></Button>}
      footerRail={<MentorSettlementRail />}
    >
      <div className={`grid min-w-0 grid-cols-1 items-start gap-6 ${showOffers ? "lg:grid-cols-[minmax(0,1fr)_minmax(0,1.8fr)]" : ""}`}>
        {courseStatus === "unavailable" || courseStatus === "failed" ? <Card padding="md" role="alert" className="text-sm">
          {courseStatus === "failed" ? "暂时无法核实所选导师，请稍后再试。" : "该导师已不可选，请返回课程重新选择。"}
          {" "}若已转账，请核对原付款声明，不要重复转账。
        </Card> : null}
        <Card padding="md" className="grid min-w-0 gap-4 [overflow-wrap:anywhere]">
          <div className="flex flex-wrap items-center gap-4">
            <MentorAvatar name={mentor.display_name} url={mentor.avatar_url} size="large" />
            <div className="grid min-w-0 flex-1 basis-32 gap-2">
              {mentor.verification_label ? <p className="w-fit rounded-full border border-academy-border px-3 py-1 text-sm">{mentor.verification_label}</p> : null}
              {specialties.length ? <p className="break-words text-sm">{specialties.join(" · ")}</p> : null}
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
          <div className="grid min-w-0 grid-cols-1 gap-5">
            {showOffers ? (
              <section aria-labelledby="mentor-public-offers" className="grid gap-3">
                <h2 id="mentor-public-offers" className="text-xl font-semibold">辅导方案</h2>
                <ul className="grid min-w-0 grid-cols-1 gap-3">
                  {offers.map((offer) => (
                    <li key={offer.id}>
                      <Card padding="md" className={`grid min-w-0 gap-2 [overflow-wrap:anywhere] ${offer.id === requestedOfferId ? "border-primary bg-primary-selected" : ""}`}>
                        <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                          <h3 className="text-lg font-semibold">{offer.name}</h3>
                          <strong className="text-xl tabular-nums">{formatMentorPrice(offer.price_cents)}</strong>
                        </div>
                        {offer.description ? <p className="break-words text-sm text-academy-muted">{offer.description}</p> : null}
                        <p className="text-sm tabular-nums">服务 {offer.duration_days} 天 · 每周 {offer.weekly_questions} 次提问</p>
                      </Card>
                    </li>
                  ))}
                </ul>
              </section>
            ) : null}
            {payment.error ? <p role="alert" className="text-sm text-academy-muted">{payment.error}</p> : null}
            {!actor && guestStatus === "closed" && offers.length > 0 ? (
              <p className="rounded-panel border border-academy-border p-4 text-sm font-medium">暂未开放下单，已购服务可在<Link className="inline-flex min-h-11 items-center px-1 text-primary underline" href="/tutoring" prefetch={false}>我的辅导</Link>查看。</p>
            ) : actor || !isCourseCheckout || courseStatus === "available" ? <MentorCheckout actorId={actor?.id ?? null} mentorName={mentor.display_name} offers={offers}
              paymentMethods={payment.methods} paymentMethodsError={payment.error} returnPath={`/mentors/${id}`} initialOfferId={requestedOfferId} courseId={courseId} /> : null}
          </div>
        )}
      </div>
    </AcademyPageShell>
  );
}
