import { renderToStaticMarkup } from "react-dom/server";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { MentorCatalogItem } from "@wavekb/domain";
import { CourseCatalog } from "./course-catalog";
import { buildCourseCatalog, type AcademyCourseListing } from "@/lib/mentor/academy-courses";

const mentorId = "33333333-3333-4333-8333-333333333333";
const firstOfferId = "44444444-4444-4444-8444-444444444444";
const secondOfferId = "55555555-5555-4555-8555-555555555555";
const brokenCover = `/storage/v1/object/public/mentor-course-covers/${mentorId}/${secondOfferId}/broken.webp`;
const storageOrigin = "https://project.supabase.co";
const groupedId = "66666666-6666-4666-8666-666666666666";
const sameTitleCourseId = "77777777-7777-4777-8777-777777777777";
const secondInstructorId = "88888888-8888-4888-8888-888888888888";
const groupedCover = `/storage/v1/object/public/academy-course-covers/${groupedId}/wave.webp`;
const grouped: AcademyCourseListing = {
  courses: [
    { id: groupedId, title: "结构课", description: "课程固定文案", image_url: groupedCover, sort_order: 10, instructors: [
      { mentor_id: mentorId, mentor_name: "林澈", mentor_headline: "结构与风控", offer_id: firstOfferId, price_cents: 168800, duration_days: 30, weekly_question_limit: 4 },
      { mentor_id: secondInstructorId, mentor_name: "周宁", mentor_headline: "交易复盘", offer_id: secondOfferId, price_cents: 5200, duration_days: 7, weekly_question_limit: 1 },
    ] },
    { id: sameTitleCourseId, title: "结构课", description: "同名但独立的课程", image_url: null, sort_order: 20, instructors: [
      { mentor_id: secondInstructorId, mentor_name: "周宁", mentor_headline: "独立课程安排", offer_id: "grouped-offer-c", price_cents: 9900, duration_days: 14, weekly_question_limit: 2 },
    ] },
  ],
  standalone_excluded_offer_ids: [firstOfferId, secondOfferId, "grouped-offer-c"],
};
const ungrouped: AcademyCourseListing = { courses: [], standalone_excluded_offer_ids: [] };
const catalog: MentorCatalogItem[] = [
  {
    mentor_id: mentorId, display_name: "林澈", headline: "结构与风险", bio: "", avatar_url: null,
    specialties: [], credentials: [], languages: ["中文"], verification_label: "认证导师",
    offers: [
      { id: firstOfferId, mentor_id: mentorId, name: "服务器第一课", description: "第一项真实说明", image_url: null, price_cents: 168800, currency: "USDT", duration_days: 30, weekly_questions: 4, active: true, sort_order: 90 },
      { id: secondOfferId, mentor_id: mentorId, name: "服务器第二课", description: "第二项真实说明", image_url: brokenCover, price_cents: 5200, currency: "USDT", duration_days: 7, weekly_questions: 1, active: true, sort_order: 10 },
      { id: "offer-hidden", mentor_id: mentorId, name: "已下架", description: "", image_url: null, price_cents: 1, currency: "USDT", duration_days: 1, weekly_questions: 1, active: false },
      { id: "offer-fiat", mentor_id: mentorId, name: "旧 USD 方案", description: "", image_url: null, price_cents: 1, currency: "USD", duration_days: 1, weekly_questions: 1, active: true },
    ],
  },
  {
    mentor_id: "mentor-b", display_name: "周宁", headline: "复盘", bio: "", avatar_url: null,
    specialties: [], credentials: [], languages: [], verification_label: "认证导师",
    offers: [{ id: "offer-b", mentor_id: "mentor-b", name: "第三课", description: "第三项真实说明", image_url: null, price_cents: 9900, currency: "USDT", duration_days: 14, weekly_questions: 2, active: true }],
  },
];

beforeEach(() => { vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", storageOrigin); });
afterEach(() => { cleanup(); vi.unstubAllEnvs(); });

const open = { [mentorId]: "open", [secondInstructorId]: "open", "mentor-b": "open" } as const;

describe("CourseCatalog", () => {
  it.each(["grouped", "standalone"])("explains the actual service for a %s course without a description", (kind) => {
    const [course] = buildCourseCatalog(kind === "grouped" ? grouped : ungrouped, catalog);
    render(<CourseCatalog availability={open} courses={[{ ...course, description: "  " }]} />);
    const panel = screen.getByRole("article");
    expect(panel.textContent).toContain("导师一对一辅导");
    expect(panel.textContent).toContain("年度会员不含辅导");
    expect(panel.textContent).toContain("适合想和导师讨论数浪分歧");
    expect(panel.textContent).toContain("用文字说明品种、周期");
    expect(panel.textContent).toContain("每发一条计 1 次，周一重置");
    expect(panel.textContent).toContain("导师确认收款后");
    expect(panel.textContent).toContain("专属会话");
    expect(panel.textContent).toContain("未统一规定回复时限");
    expect(panel.textContent).not.toMatch(/未填写|小时|批改样例|上传截图/);
    expect(screen.getByRole("link", { name: "立即查看并购买" }).getAttribute("href")).toContain(firstOfferId);
  });

  it("does not suggest a purchase or promise a tutoring conversation without an instructor", () => {
    const [course] = buildCourseCatalog(grouped, catalog);
    render(<CourseCatalog availability={open} courses={[{ ...course, description: "", instructors: [] }]} />);
    expect(screen.getByText("暂无可选导师")).toBeDefined();
    expect(screen.queryByText(/专属会话/)).toBeNull();
    expect(screen.queryByRole("link", { name: "立即查看并购买" })).toBeNull();
  });

  it("updates ordering status together with the instructor and keeps the offer link for closed services", () => {
    render(<CourseCatalog courses={buildCourseCatalog(grouped, catalog)}
      availability={{ [mentorId]: "open", [secondInstructorId]: "closed" }} />);
    expect(screen.getByRole("link", { name: "立即查看并购买" })).toBeDefined();
    fireEvent.change(screen.getByRole("combobox", { name: "授课导师" }), { target: { value: secondOfferId } });
    expect(screen.getByText("该导师暂未开放下单")).toBeDefined();
    expect(screen.queryByRole("link", { name: "立即查看并购买" })).toBeNull();
    expect(screen.getByRole("link", { name: "查看方案" }).getAttribute("href")).toContain(secondOfferId);
  });

  it("keeps one fixed course card and announces the newly selected instructor's terms without taking focus", () => {
    render(<CourseCatalog availability={open} courses={buildCourseCatalog(grouped, catalog)} />);
    const selector = screen.getByRole<HTMLSelectElement>("combobox", { name: "授课导师" });
    expect(selector.value).toBe(firstOfferId);
    expect(within(selector).getAllByRole("option").map((option) => option.textContent)).toEqual(["林澈", "周宁"]);
    const panel = screen.getByRole("article");
    const title = within(panel).getByRole("heading", { name: "结构课" });
    const cover = within(panel).getByRole("img", { name: "结构课课程封面" });
    const description = within(panel).getByText("课程固定文案");
    expect(within(panel).getByText("结构与风控")).toBeDefined();
    expect(within(panel).getByText("1,688 USDT")).toBeDefined();
    expect(within(panel).getByRole("link", { name: "立即查看并购买" }).getAttribute("href")).toBe(`/mentors/${mentorId}?offer=${firstOfferId}&course=${groupedId}`);
    const live = within(panel).getByRole("status");
    expect(live.getAttribute("aria-live")).toBe("polite");
    selector.focus();
    fireEvent.change(selector, { target: { value: secondOfferId } });
    expect(document.activeElement).toBe(selector);
    expect(screen.getAllByRole("article")).toEqual([panel]);
    expect(within(panel).getByRole("heading", { name: "结构课" })).toBe(title);
    expect(within(panel).getByText("课程固定文案")).toBe(description);
    expect(within(panel).getByRole("img", { name: "结构课课程封面" })).toBe(cover);
    expect(cover.getAttribute("src")).toBe(`${storageOrigin}${groupedCover}`);
    expect(within(panel).getByText("交易复盘")).toBeDefined();
    expect(within(panel).getByText("7 天")).toBeDefined();
    expect(within(panel).getByText("1 次")).toBeDefined();
    expect(within(panel).getByText("52 USDT")).toBeDefined();
    expect(live.textContent).toContain("52 USDT");
    expect(within(panel).getByRole("link", { name: "立即查看并购买" }).getAttribute("href")).toBe(`/mentors/${secondInstructorId}?offer=${secondOfferId}&course=${groupedId}`);
    fireEvent.error(cover);
    expect(cover.getAttribute("src")).toBe("/images/academy/course-default.png");
  });

  it("lists groups by stable ID before unrelated legacy offers and resets the selection on a different course", () => {
    const repeated = { ...grouped, courses: [...grouped.courses, grouped.courses[0]] };
    render(<CourseCatalog availability={open} courses={buildCourseCatalog(repeated, catalog)} />);
    const next = screen.getByRole("button", { name: "下一门课程" });
    fireEvent.change(screen.getByRole("combobox", { name: "授课导师" }), { target: { value: secondOfferId } });
    expect(screen.getByText("01 / 03")).toBeDefined();
    fireEvent.click(next);
    expect(screen.getByText("同名但独立的课程")).toBeDefined();
    expect(screen.getByText("周宁")).toBeDefined();
    expect(screen.queryByRole("combobox", { name: "授课导师" })).toBeNull();
    expect(screen.getByRole("link", { name: "立即查看并购买" }).getAttribute("href")).toBe(`/mentors/${secondInstructorId}?offer=grouped-offer-c&course=${sameTitleCourseId}`);
    fireEvent.click(next);
    expect(screen.getByRole("heading", { name: "第三课" })).toBeDefined();
    expect(screen.getByRole("link", { name: "立即查看并购买" }).getAttribute("href")).toBe("/mentors/mentor-b?offer=offer-b");
    const previous = screen.getByRole("button", { name: "上一门课程" });
    fireEvent.click(previous);
    fireEvent.click(previous);
    expect(screen.getByRole<HTMLSelectElement>("combobox", { name: "授课导师" }).value).toBe(firstOfferId);
  });

  it("can directly select the second of two courses sharing a title, without reusing the first offer", () => {
    render(<CourseCatalog availability={open} courses={buildCourseCatalog(grouped, catalog)} />);
    const picker = screen.getByRole("combobox", { name: "选择课程" });
    fireEvent.change(picker, { target: { value: `course/${sameTitleCourseId}` } });
    expect(screen.getByText("同名但独立的课程")).toBeDefined();
    const purchase = screen.getByRole("link", { name: "立即查看并购买" });
    expect(purchase.getAttribute("href")).toBe(`/mentors/${secondInstructorId}?offer=grouped-offer-c&course=${sameTitleCourseId}`);
  });

  it("renders a grouped cover only from its own course storage path", () => {
    const foreignCover = { ...grouped.courses[0], image_url: `/storage/v1/object/public/academy-course-covers/${sameTitleCourseId}/wave.webp` };
    render(<CourseCatalog availability={open} courses={buildCourseCatalog({ ...grouped, courses: [foreignCover] }, [])} />);
    expect(screen.getByRole("img", { name: "结构课课程封面" }).getAttribute("src")).toBe("/images/academy/course-default.png");
  });

  it("keeps server order and removes inactive or non-USDT offers without sorting by price", () => {
    expect(buildCourseCatalog(ungrouped, catalog).map((course) => course.instructors[0].offer_id)).toEqual([firstOfferId, secondOfferId, "offer-b"]);
  });

  it("renders the real first offer with fallback art and a real mentor/offer checkout link", () => {
    render(<CourseCatalog availability={open} courses={buildCourseCatalog(ungrouped, catalog)} />);
    expect(screen.getByRole("heading", { name: "服务器第一课" })).toBeDefined();
    expect(screen.getByText("第一项真实说明")).toBeDefined();
    expect(screen.getByText("林澈")).toBeDefined();
    expect(screen.getByText("1,688 USDT")).toBeDefined();
    expect(screen.getByRole("link", { name: "立即查看并购买" }).getAttribute("href")).toBe(`/mentors/${mentorId}?offer=${firstOfferId}`);
    expect(screen.getByRole("img", { name: "服务器第一课课程封面" }).getAttribute("src")).toBe("/images/academy/course-default.png");
    expect(screen.queryByText("已下架")).toBeNull();
  });

  it("switches courses with labelled keyboard buttons and falls back when a remote cover breaks", () => {
    render(<CourseCatalog availability={open} courses={buildCourseCatalog(ungrouped, catalog)} />);
    const switcher = screen.getByRole("group", { name: "课程切换" });
    expect(within(switcher).getByText("01 / 03")).toBeDefined();
    fireEvent.click(within(switcher).getByRole("button", { name: "下一门课程" }));
    expect(screen.getByRole("heading", { name: "服务器第二课" })).toBeDefined();
    const image = screen.getByRole("img", { name: "服务器第二课课程封面" });
    expect(image.getAttribute("src")).toBe(`${storageOrigin}${brokenCover}`);
    fireEvent.error(image);
    expect(image.getAttribute("src")).toBe("/images/academy/course-default.png");
    fireEvent.click(within(switcher).getByRole("button", { name: "上一门课程" }));
    expect(screen.getByRole("heading", { name: "服务器第一课" })).toBeDefined();
  });

  it("never renders a stored image from an unrelated origin", () => {
    const firstCourse = catalog[0].offers[0];
    render(<CourseCatalog availability={open} courses={buildCourseCatalog(ungrouped, [{
      ...catalog[0],
      offers: [{ ...firstCourse, image_url: "https://untrusted.example/cover.webp" }],
    }])} />);
    expect(screen.getByRole("img", { name: "服务器第一课课程封面" }).getAttribute("src")).toBe("/images/academy/course-default.png");
  });
});

it("keeps the instructor for a matching grouped link and fails closed for a removed offer", async () => {
  const { resolveSelection } = await import("@/lib/mentor/course-selection");
  const courses = buildCourseCatalog(grouped, catalog);
  expect(resolveSelection(courses, {course: groupedId, offer: secondOfferId})?.instructor?.mentor_id).toBe(secondInstructorId);
  expect(resolveSelection(courses, {course: sameTitleCourseId, offer: firstOfferId})).toBeNull();
  expect(resolveSelection(courses, {offer: secondOfferId})).toBeNull();
  expect(resolveSelection(courses, {offer: "offer-b"})?.index).toBe(2);
  expect(resolveSelection(courses, {offer: "removed"})).toBeNull();
});

it("names the instructor in the picker and shows voice-specific guidance", () => {
  const courses = buildCourseCatalog(ungrouped, catalog);
  render(<CourseCatalog courses={[{...courses[0], title: "语音陪伴", description: ""}, courses[2]]} />);
  const picker = screen.getByRole("combobox", {name: "选择课程"});
  expect(within(picker).getByRole("option", { name: /语音陪伴 · 林澈/ })).toBeDefined();
  const panel = screen.getByRole("article");
  expect(panel.textContent).toContain("预约方式");
  expect(panel.textContent).not.toMatch(/用文字说明|数浪分歧/);
});

it("only remembers same-tab course visits, including keyboard activation", () => {
  const setItem = vi.fn();
  vi.stubGlobal("sessionStorage", { setItem, getItem: () => null });
  const stopNavigation = (event: MouseEvent) => event.preventDefault();
  document.addEventListener("click", stopNavigation);
  try {
    render(<CourseCatalog courses={buildCourseCatalog(grouped, catalog)} />);
    const link = screen.getByRole("link", { name: "查看方案" });
    for (const options of [{ metaKey: true }, { ctrlKey: true }, { shiftKey: true }, { altKey: true }, { button: 1 }]) {
      fireEvent.click(link, options);
    }
    expect(setItem).not.toHaveBeenCalled();
    fireEvent.click(link, { button: 0, detail: 0 });
    expect(setItem).toHaveBeenCalledOnce();
    expect(JSON.parse(setItem.mock.calls[0][1])).toEqual({ offerId: firstOfferId, y: window.scrollY });
  } finally {
    document.removeEventListener("click", stopNavigation);
    vi.unstubAllGlobals();
  }
});

it("keeps prices and links readable but prevents changing the offer before the panel can update", () => {
  const courses = buildCourseCatalog(grouped, catalog);
  const html = renderToStaticMarkup(<CourseCatalog courses={courses} availability={open} />);
  const doc = new DOMParser().parseFromString(html, "text/html");
  expect(doc.querySelector("article a")?.getAttribute("href")).toContain(firstOfferId);
  expect(doc.querySelectorAll("select")).toHaveLength(2);
  expect(doc.querySelectorAll("button:enabled,select:enabled")).toHaveLength(0);

  const view = render(<CourseCatalog courses={courses} availability={open} />);
  expect(view.container.querySelectorAll("select:enabled")).toHaveLength(2);
  fireEvent.click(screen.getByRole("button", { name: "下一门课程" }));
  expect(screen.getByRole("article").textContent).toContain("同名但独立的课程");
});
