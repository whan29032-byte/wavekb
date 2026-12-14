"use client";

/* eslint-disable @next/next/no-img-element -- Course covers are managed Supabase URLs with a local runtime fallback. */
import { useEffect, useId, useRef, useState, type MouseEvent } from "react";
import Link from "next/link";
import { useHydrated } from "@/hooks/use-hydrated";
import { usePathname, useSearchParams } from "next/navigation";
import { resolveSelection, type CourseSelection } from "@/lib/mentor/course-selection";
import styles from "./course-directory.module.css";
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

function TutoringGuide({ voice }: { voice: boolean }) {
  return (
    <dl className="academy-course-panel__guide" aria-label="辅导说明">
      <div>
        <dt>{voice ? "预约" : "提问"}</dt>
        <dd>{voice ? "预约方式、每次时长和可用次数以服务说明为准。下单前请先核实。" : "用文字说明品种、周期、数浪思路和疑问。每发一条计 1 次，周一重置。"}</dd>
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

const courseReturnKey = "wavekb:course-return";

function CoursePanel({ course, availability, instructor, onSelect }: {
  course: CatalogCourse;
  availability: MentorAvailability;
  instructor?: CatalogCourse["instructors"][number];
  onSelect: (id: string) => void;
}) {
  const hydrated = useHydrated();
  const selectId = useId();
  const { instructors } = course;
  const purchase = useRef<HTMLAnchorElement>(null);
  const offerId = instructor?.offer_id;
  // The URL restores the selection. Only a visit from this tab restores focus and scroll.
  function rememberPosition(event: MouseEvent<HTMLAnchorElement>) {
    // A modified click opens another tab or window. Keep this tab’s return position untouched.
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    try {
      sessionStorage.setItem(courseReturnKey, JSON.stringify({ offerId, y: window.scrollY }));
    } catch { /* Private browsing may disable session storage. */ }
  }
  useEffect(() => {
    if (typeof requestAnimationFrame === "undefined") return;
    const frame = requestAnimationFrame(() => {
      try {
        const saved = sessionStorage.getItem(courseReturnKey);
        if (!saved) return;
        sessionStorage.removeItem(courseReturnKey);
        const entry = JSON.parse(saved);
        if (entry?.offerId !== offerId || !purchase.current || !Number.isFinite(entry.y)) return;
        window.scrollTo({ top: entry.y, behavior: "instant" });
        purchase.current.focus({ preventScroll: true });
        const rect = purchase.current.getBoundingClientRect();
        if (rect.bottom > innerHeight || rect.top < 0) purchase.current.scrollIntoView({ block: "center", behavior: "instant" });
      } catch { /* The route remains usable without a stored position. */ }
    });
    return () => cancelAnimationFrame(frame);
  }, [offerId]);
  const voice = /语音|通话/.test(course.title);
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
          {!course.description?.trim() && <p className="text-sm leading-6">{voice ? "请先与导师确认语音时长和预约方式。" : "适合想和导师讨论数浪分歧、复盘思路的学员。"}</p>}
          {instructors.length > 1 ? (
            <Field className="academy-course-panel__mentor items-center">
              <Label htmlFor={selectId} className="shrink-0 text-academy-muted">授课导师</Label>
              <Select id={selectId} disabled={!hydrated} className="max-w-full min-w-0 flex-[1_1_8rem] truncate border-border-strong" value={instructor.offer_id}
                title={instructor.mentor_name} onChange={(event) => onSelect(event.target.value)}>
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
              <Link ref={purchase} onClick={rememberPosition} href={`/mentors/${encodeURIComponent(instructor.mentor_id)}?offer=${encodeURIComponent(instructor.offer_id)}${courseQuery}`}>{status === "open" ? "立即查看并购买" : "查看方案"}</Link>
            </Button>
          </footer>
        </> : (
          <p className="academy-course-panel__mentor"><span>授课导师</span><strong>暂无可选导师</strong></p>
        )}
      </div>
      {instructor && <TutoringGuide voice={voice} />}
    </article>
  );
}

function instructorLabel(course: CatalogCourse) {
  if (!course.instructors.length) return "暂未安排导师";
  if (course.instructors.length === 1) return course.instructors[0].mentor_name;
  return `${course.instructors.length} 位导师可选`;
}

export function CourseCatalog({ courses, availability = {} }: { courses: CatalogCourse[]; availability?: MentorAvailability }) {
  const hydrated = useHydrated();
  const coursePickerId = useId();
  const path = usePathname();
  const params = useSearchParams();
  const linked = path === "/courses" || (path === "/subscribe" && params?.get("tab") === "courses");
  const [local, setLocal] = useState<CourseSelection>({});
  const selection = linked ? {
    course: params?.get("course") ?? undefined,
    offer: params?.get("offer") ?? undefined,
  } : local;
  const current = resolveSelection(courses, selection);
  if (!courses.length) return null;

  function choose(item: CatalogCourse, offer = item.instructors[0]?.offer_id) {
    const next = { course: item.courseId ?? undefined, offer };
    if (!linked) { setLocal(next); return; }
    // Replace just this catalog entry. Back from detail must restore the same instructor.
    const url = new URL(window.location.href);
    for (const name of ["course", "offer"] as const) {
      if (next[name]) url.searchParams.set(name, next[name]);
      else url.searchParams.delete(name);
    }
    window.history.replaceState(null, "", url.href);
  }

  const index = current?.index ?? -1;
  const position = `${String(index + 1).padStart(2, "0")} / ${String(courses.length).padStart(2, "0")}`;
  return (
    <section className="academy-course-catalog" aria-label="课程目录">
      {courses.length > 1 && (
        <div className="academy-course-switcher" role="group" aria-label="课程切换">
          <Label htmlFor={coursePickerId}>选择课程</Label>
          <Select id={coursePickerId} disabled={!hydrated} value={current?.item.key ?? ""} title={current?.item.title}
            onChange={event => {
              const item = courses.find(option => option.key === event.target.value);
              if (item) choose(item);
            }}>
            {!current && <option disabled value="">请重新选择</option>}
            {courses.map((item, i) => (
              <option key={item.key} value={item.key}>{String(i + 1).padStart(2, "0")}　{item.title} · {instructorLabel(item)}</option>
            ))}
          </Select>
          <Button type="button" variant="outline" size="icon" aria-label="上一门课程" disabled={!hydrated || index <= 0} onClick={() => choose(courses[index - 1])}>
            <ArrowLeft aria-hidden size={19} />
          </Button>
          <span aria-live="polite" className="academy-course-switcher__position">{position}</span>
          <Button type="button" variant="outline" size="icon" aria-label="下一门课程" disabled={!hydrated || index >= courses.length - 1} onClick={() => choose(courses[index + 1])}>
            <ArrowRight aria-hidden size={19} />
          </Button>
        </div>
      )}
      <div className={courses.length > 1 ? styles.layout : undefined}>
        {courses.length > 1 && <ol className={styles.directory} aria-label="按课程和导师浏览">
          {courses.map((item, i) => {
            const offer = item.instructors.length === 1 ? item.instructors[0] : undefined;
            return <li key={item.key}>
              <button type="button" aria-pressed={index === i} disabled={!hydrated} onClick={() => { if (index !== i) choose(item); }}>
                <span className={styles.number}>{String(i + 1).padStart(2, "0")}</span>
                <span className={styles.info}>
                  <strong>{item.title}</strong>
                  <span>导师 · {instructorLabel(item)}</span>
                  {offer && <span>{offer.duration_days} 天 · {formatMentorPrice(offer.price_cents)}</span>}
                </span>
              </button>
            </li>;
          })}
        </ol>}
        {current ? <CoursePanel key={current.item.key} course={current.item} availability={availability}
          instructor={current.instructor} onSelect={id => choose(current.item, id)} /> :
          <div className="grid justify-items-start gap-4 rounded-panel border p-6">
            <p role="alert">原课程或导师方案已不可选，请重新选择。</p>
            <Button type="button" variant="secondary" disabled={!hydrated} onClick={() => choose(courses[0])}>查看第一门课程</Button>
          </div>}
      </div>
    </section>
  );
}
