"use client";

/* eslint-disable @next/next/no-img-element -- Course covers are managed Supabase URLs with a local runtime fallback. */
import { useId, useState } from "react";
import Link from "next/link";
import { ArrowLeft, ArrowRight, CalendarBlank, ChatsCircle } from "@phosphor-icons/react";
import { formatMentorPrice } from "@wavekb/domain";
import { Button, Field, Label, Select } from "@wavekb/ui";
import type { MentorAvailability } from "@/lib/mentor/offer-eligibility";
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

function TutoringGuide() {
  return (
    <dl className="academy-course-panel__guide" aria-label="辅导说明">
      <div>
        <dt>提问</dt>
        <dd>用文字说明品种、周期、数浪思路和疑问。每发一条计 1 次，周一重置。</dd>
      </div>
      <div>
        <dt>反馈</dt>
        <dd>导师确认收款后，在「我的课程与辅导」的专属会话里提问并查看导师回复。</dd>
      </div>
      <div>
        <dt>时限</dt>
        <dd>平台未统一规定回复时限。</dd>
      </div>
    </dl>
  );
}

function CoursePanel({ course, availability }: { course: CatalogCourse; availability: MentorAvailability }) {
  const selectId = useId();
  const [selectedOfferId, setSelectedOfferId] = useState<string>();
  const { instructors } = course;
  const instructor = instructors.find((option) => option.offer_id === selectedOfferId) ?? instructors[0];
  const status = instructor && availability[instructor.mentor_id];
  const availabilityMessage = status === "open" ? "已开放下单" : status === "closed" ? "该导师暂未开放下单" : "请在详情页核实下单状态";
  const price = instructor ? formatMentorPrice(instructor.price_cents, "USDT") : "";
  const courseQuery = course.courseId ? `&course=${encodeURIComponent(course.courseId)}` : "";

  return (
    <article className="academy-course-panel">
      <div className="academy-course-panel__cover">
        <CourseCover key={course.coverSrc} src={course.coverSrc} title={course.title} />
        <div className="academy-course-panel__cover-copy">
          <h2>{course.title}</h2>
        </div>
      </div>
      <div className="academy-course-panel__content">
        <header className="academy-course-panel__heading">
          <h3>{instructor ? "导师一对一辅导" : "课程内容"}</h3>
          {instructor ? <p className="text-sm leading-6 text-academy-muted">课程单独购买，年度会员不含辅导。</p> : null}
        </header>
        {course.description?.trim() ? <p className="academy-course-panel__description">{course.description}</p> : null}
        {instructor ? <>
          {!course.description?.trim() && <p className="text-sm leading-6">适合想和导师讨论数浪分歧、复盘思路的学员。</p>}
          {instructors.length > 1 ? (
            <Field className="academy-course-panel__mentor items-center">
              <Label htmlFor={selectId} className="shrink-0 text-academy-muted">授课导师</Label>
              <Select id={selectId} className="max-w-full min-w-0 flex-[1_1_8rem] truncate border-border-strong" value={instructor.offer_id}
                title={instructor.mentor_name} onChange={(event) => setSelectedOfferId(event.target.value)}>
                {instructors.map((option) => <option key={option.offer_id} value={option.offer_id}>{option.mentor_name}</option>)}
              </Select>
              {instructor.mentor_headline && instructor.mentor_headline !== course.title ? <small>{instructor.mentor_headline}</small> : null}
            </Field>
          ) : (
            <p className="academy-course-panel__mentor">
              <span>授课导师</span><strong>{instructor.mentor_name}</strong>
              {instructor.mentor_headline && instructor.mentor_headline !== course.title ? <small>{instructor.mentor_headline}</small> : null}
            </p>
          )}
          <dl className="academy-course-panel__facts">
            <div><dt><CalendarBlank aria-hidden size={17} />服务周期</dt><dd>{instructor.duration_days} 天</dd></div>
            <div><dt><ChatsCircle aria-hidden size={17} />每周提问</dt><dd>{instructor.weekly_question_limit} 次</dd></div>
          </dl>
          <footer className="academy-course-panel__purchase">
            <div role="status" aria-live="polite" aria-atomic="true">
              {instructors.length > 1 && <span className="sr-only">
                已选择{instructor.mentor_name}，服务周期 {instructor.duration_days} 天，每周可提问 {instructor.weekly_question_limit} 次。基础价格
              </span>}
              <strong>{price}</strong>
              <p className="academy-course-panel__availability" data-state={status}>
                {availabilityMessage}
              </p>
            </div>
            <Button asChild size="large" variant={status === "open" ? "primary" : "secondary"}>
              <Link href={`/mentors/${encodeURIComponent(instructor.mentor_id)}?offer=${encodeURIComponent(instructor.offer_id)}${courseQuery}`}>{status === "open" ? "立即查看并购买" : "查看方案"}</Link>
            </Button>
          </footer>
        </> : (
          <p className="academy-course-panel__mentor"><span>授课导师</span><strong>暂无可选导师</strong></p>
        )}
      </div>
      {instructor && <TutoringGuide />}
    </article>
  );
}

export function CourseCatalog({ courses, availability = {} }: { courses: CatalogCourse[]; availability?: MentorAvailability }) {
  const coursePickerId = useId();
  const [index, setIndex] = useState(0);
  const visibleIndex = Math.min(index, courses.length - 1);
  const course = courses[visibleIndex];
  if (!course) return null;

  const position = `${String(visibleIndex + 1).padStart(2, "0")} / ${String(courses.length).padStart(2, "0")}`;

  return (
    <section className="academy-course-catalog" aria-label="课程目录">
      {courses.length > 1 ? (
        <div className="academy-course-switcher" role="group" aria-label="课程切换">
          <Label htmlFor={coursePickerId}>选择课程</Label>
          <Select id={coursePickerId} value={course.key} title={course.title} onChange={event => setIndex(event.currentTarget.selectedIndex)}>
            {courses.map((item, position) => (
              <option key={item.key} value={item.key}>{String(position + 1).padStart(2, "0")}　{item.title}</option>
            ))}
          </Select>
          <Button type="button" variant="outline" size="icon" aria-label="上一门课程" disabled={visibleIndex === 0} onClick={() => setIndex(visibleIndex - 1)}>
            <ArrowLeft aria-hidden size={19} />
          </Button>
          <span aria-live="polite" className="academy-course-switcher__position">{position}</span>
          <Button type="button" variant="outline" size="icon" aria-label="下一门课程" disabled={visibleIndex === courses.length - 1} onClick={() => setIndex(visibleIndex + 1)}>
            <ArrowRight aria-hidden size={19} />
          </Button>
        </div>
      ) : null}

      <CoursePanel key={course.key} course={course} availability={availability} />
    </section>
  );
}
