"use client";

/* eslint-disable @next/next/no-img-element -- Course covers are managed Supabase URLs with a local runtime fallback. */
import { useId, useState } from "react";
import Link from "next/link";
import { ArrowLeft, ArrowRight, CalendarBlank, ChatsCircle } from "@phosphor-icons/react";
import { formatMentorPrice } from "@wavekb/domain";
import { Button, Field, Label, Select } from "@wavekb/ui";
import type { CatalogCourse } from "@/lib/mentor/academy-courses";
import { COURSE_COVER_FALLBACK } from "@/lib/mentor/course-images";

function CourseCover({ src, title }: { src: string; title: string }) {
  const [failed, setFailed] = useState(false);
  return (
    <img
      src={failed ? COURSE_COVER_FALLBACK : src}
      alt={`${title}课程封面`}
      className="academy-course-panel__image"
      loading="eager"
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
    />
  );
}

function CoursePanel({ course }: { course: CatalogCourse }) {
  const selectId = useId();
  const [selectedOfferId, setSelectedOfferId] = useState<string>();
  const { instructors } = course;
  const instructor = instructors.find((option) => option.offer_id === selectedOfferId) ?? instructors[0];
  const price = instructor ? formatMentorPrice(instructor.price_cents, "USDT") : "";
  const courseQuery = course.courseId ? `&course=${encodeURIComponent(course.courseId)}` : "";

  return (
    <article className="academy-course-panel">
      <div className="academy-course-panel__cover">
        <CourseCover key={course.coverSrc} src={course.coverSrc} title={course.title} />
        <div className="academy-course-panel__cover-copy text-academy-text [color-scheme:only_dark]">
          <h2 className="w-fit rounded-control bg-academy-canvas/70 px-2 py-1">{course.title}</h2>
        </div>
      </div>
      <div className="academy-course-panel__content">
        <header className="academy-course-panel__heading"><h3>课程内容</h3></header>
        <p className="academy-course-panel__description">
          {course.description || (course.courseId
            ? "暂未填写课程说明。"
            : "导师暂未填写课程说明，请在购买前查看方案周期与每周提问次数。")}
        </p>
        {instructor ? <>
          <dl className="academy-course-panel__facts">
            <div><dt><CalendarBlank aria-hidden size={17} />服务周期</dt><dd>{instructor.duration_days} 天</dd></div>
            <div><dt><ChatsCircle aria-hidden size={17} />每周提问</dt><dd>{instructor.weekly_question_limit} 次</dd></div>
          </dl>
          {instructors.length > 1 ? (
            <Field className="academy-course-panel__mentor items-center">
              <Label htmlFor={selectId} className="shrink-0 text-academy-muted">授课导师</Label>
              <Select id={selectId} className="max-w-full min-w-0 flex-[1_1_8rem] truncate border-border-strong" value={instructor.offer_id}
                title={instructor.mentor_name} onChange={(event) => setSelectedOfferId(event.target.value)}>
                {instructors.map((option) => <option key={option.offer_id} value={option.offer_id}>{option.mentor_name}</option>)}
              </Select>
              {instructor.mentor_headline ? <small>{instructor.mentor_headline}</small> : null}
              <p role="status" aria-live="polite" aria-atomic="true" className="sr-only">
                {selectedOfferId ? `已选择${instructor.mentor_name}，基础价格 ${price}，服务周期 ${instructor.duration_days} 天，每周可提问 ${instructor.weekly_question_limit} 次。` : ""}
              </p>
            </Field>
          ) : (
            <p className="academy-course-panel__mentor">
              <span>授课导师</span><strong>{instructor.mentor_name}</strong>
              {instructor.mentor_headline ? <small>{instructor.mentor_headline}</small> : null}
            </p>
          )}
          <footer className="academy-course-panel__purchase">
            <strong>{price}</strong>
            <Button asChild size="large" className="rounded-full">
              <Link href={`/mentors/${encodeURIComponent(instructor.mentor_id)}?offer=${encodeURIComponent(instructor.offer_id)}${courseQuery}`}>立即查看并购买</Link>
            </Button>
          </footer>
        </> : (
          <p className="academy-course-panel__mentor"><span>授课导师</span><strong>暂无可选导师</strong></p>
        )}
      </div>
    </article>
  );
}

export function CourseCatalog({ courses }: { courses: CatalogCourse[] }) {
  const [index, setIndex] = useState(0);
  const visibleIndex = Math.min(index, courses.length - 1);
  const course = courses[visibleIndex];
  if (!course) return null;

  const position = `${String(visibleIndex + 1).padStart(2, "0")} / ${String(courses.length).padStart(2, "0")}`;

  return (
    <section className="academy-course-catalog" aria-label="课程目录">
      <div className="academy-course-switcher" role="group" aria-label="课程切换">
        <Button type="button" variant="outline" size="icon" aria-label="上一门课程" disabled={visibleIndex === 0} onClick={() => setIndex(visibleIndex - 1)}>
          <ArrowLeft aria-hidden size={19} />
        </Button>
        <span aria-live="polite" className="academy-course-switcher__position">{position}</span>
        <Button type="button" variant="outline" size="icon" aria-label="下一门课程" disabled={visibleIndex === courses.length - 1} onClick={() => setIndex(visibleIndex + 1)}>
          <ArrowRight aria-hidden size={19} />
        </Button>
      </div>

      <CoursePanel key={course.key} course={course} />
    </section>
  );
}
