import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { MentorCatalogItem } from "@wavekb/domain";
import { CourseCatalog, flattenActiveCourses } from "./course-catalog";

const mentorId = "33333333-3333-4333-8333-333333333333";
const firstOfferId = "44444444-4444-4444-8444-444444444444";
const secondOfferId = "55555555-5555-4555-8555-555555555555";
const brokenCover = `/storage/v1/object/public/mentor-course-covers/${mentorId}/${secondOfferId}/broken.webp`;
const storageOrigin = "https://project.supabase.co";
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

describe("CourseCatalog", () => {
  it("keeps server order and removes inactive or non-USDT offers without sorting by price", () => {
    expect(flattenActiveCourses(catalog).map((course) => course.offer.id)).toEqual([firstOfferId, secondOfferId, "offer-b"]);
  });

  it("renders the real first offer with fallback art and a real mentor/offer checkout link", () => {
    render(<CourseCatalog catalog={catalog} />);
    expect(screen.getByRole("heading", { name: "服务器第一课" })).toBeDefined();
    expect(screen.getByText("第一项真实说明")).toBeDefined();
    expect(screen.getByText("林澈")).toBeDefined();
    expect(screen.getByText("1,688 USDT")).toBeDefined();
    expect(screen.getByRole("link", { name: "立即查看并购买" }).getAttribute("href")).toBe(`/mentors/${mentorId}?offer=${firstOfferId}`);
    expect(screen.getByRole("img", { name: "服务器第一课课程封面" }).getAttribute("src")).toBe("/images/academy/course-default.png");
    expect(screen.queryByText("已下架")).toBeNull();
  });

  it("switches courses with labelled keyboard buttons and falls back when a remote cover breaks", () => {
    render(<CourseCatalog catalog={catalog} />);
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
    render(<CourseCatalog catalog={[{
      ...catalog[0],
      offers: [{ ...firstCourse, image_url: "https://untrusted.example/cover.webp" }],
    }]} />);
    expect(screen.getByRole("img", { name: "服务器第一课课程封面" }).getAttribute("src")).toBe("/images/academy/course-default.png");
  });
});
