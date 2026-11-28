"use client";

/* eslint-disable @next/next/no-img-element -- Course covers are mentor-managed Supabase URLs with a local runtime fallback. */
import { useState } from "react";
import Link from "next/link";
import { ArrowLeft, ArrowRight, CalendarBlank, ChatsCircle } from "@phosphor-icons/react";
import { formatMentorPrice, type MentorCatalogItem, type MentorOffer } from "@wavekb/domain";
import { Button } from "@wavekb/ui";
import { COURSE_COVER_FALLBACK, courseCoverSrc } from "@/lib/mentor/course-images";
import { isPurchasableMentorOffer } from "@/lib/mentor/offer-eligibility";

export type CatalogCourse = {
  mentor: Pick<MentorCatalogItem, "mentor_id" | "display_name" | "headline">;
  offer: MentorOffer;
};

export function flattenActiveCourses(catalog: MentorCatalogItem[]): CatalogCourse[] {
  return catalog.flatMap((mentor) => mentor.offers
    .filter(isPurchasableMentorOffer)
    .map((offer) => ({
      mentor: { mentor_id: mentor.mentor_id, display_name: mentor.display_name, headline: mentor.headline },
      offer,
    })));
}

function CourseCover({ mentorId, offer }: { mentorId: string; offer: MentorOffer }) {
  const [failed, setFailed] = useState(false);
  return (
    <img
      src={failed ? COURSE_COVER_FALLBACK : courseCoverSrc(offer.image_url, mentorId, offer.id)}
      alt={`${offer.name}课程封面`}
      className="academy-course-panel__image"
      loading="eager"
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
    />
  );
}

export function CourseCatalog({ catalog }: { catalog: MentorCatalogItem[] }) {
  const courses = flattenActiveCourses(catalog);
  const [index, setIndex] = useState(0);
  const course = courses[index];
  if (!course) return null;

  const previous = () => setIndex((current) => Math.max(0, current - 1));
  const next = () => setIndex((current) => Math.min(courses.length - 1, current + 1));
  const position = `${String(index + 1).padStart(2, "0")} / ${String(courses.length).padStart(2, "0")}`;

  return (
    <section className="academy-course-catalog" aria-label="可购买课程">
      <div className="academy-course-switcher" role="group" aria-label="课程切换">
        <Button type="button" variant="outline" size="icon" aria-label="上一门课程" disabled={index === 0} onClick={previous}>
          <ArrowLeft aria-hidden size={19} />
        </Button>
        <span aria-live="polite" className="academy-course-switcher__position">{position}</span>
        <Button type="button" variant="outline" size="icon" aria-label="下一门课程" disabled={index === courses.length - 1} onClick={next}>
          <ArrowRight aria-hidden size={19} />
        </Button>
      </div>

      <article className="academy-course-panel" key={course.offer.id}>
        <div className="academy-course-panel__cover">
          <CourseCover key={course.offer.image_url ?? ""} mentorId={course.mentor.mentor_id} offer={course.offer} />
          <div className="academy-course-panel__cover-copy">
            <h2>{course.offer.name}</h2>
          </div>
        </div>
        <div className="academy-course-panel__content">
          <header className="academy-course-panel__heading">
            <h3>课程内容</h3>
          </header>
          <p className="academy-course-panel__description">
            {course.offer.description || "导师暂未填写课程说明，请在购买前查看方案周期与每周提问次数。"}
          </p>
          <dl className="academy-course-panel__facts">
            <div><dt><CalendarBlank aria-hidden size={17} />服务周期</dt><dd>{course.offer.duration_days} 天</dd></div>
            <div><dt><ChatsCircle aria-hidden size={17} />每周提问</dt><dd>{course.offer.weekly_questions} 次</dd></div>
          </dl>
          <p className="academy-course-panel__mentor"><span>授课导师</span><strong>{course.mentor.display_name}</strong>{course.mentor.headline ? <small>{course.mentor.headline}</small> : null}</p>
          <footer className="academy-course-panel__purchase">
            <strong>{formatMentorPrice(course.offer.price_cents, course.offer.currency)}</strong>
            <Button asChild size="large" className="rounded-full">
              <Link href={`/mentors/${encodeURIComponent(course.mentor.mentor_id)}?offer=${encodeURIComponent(course.offer.id)}`}>立即查看并购买</Link>
            </Button>
          </footer>
        </div>
      </article>
    </section>
  );
}
