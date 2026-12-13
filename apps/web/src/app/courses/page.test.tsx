import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const repository = vi.hoisted(() => ({ list: vi.fn(), listCourses: vi.fn(), actor: vi.fn() }));
vi.mock("@/lib/mentor/server-repository", () => ({ listMentorCatalog: repository.list, mentorAvailability: async () => ({ "real-mentor": "open" }) }));
vi.mock("@/lib/mentor/academy-courses-server", () => ({ listAcademyCourses: repository.listCourses }));
vi.mock("@/lib/auth/dal", () => ({ getCurrentUser: repository.actor }));

import CoursesPage, { metadata } from "./page";
import CourseOffers from "../subscribe/course-offers";

afterEach(cleanup);
beforeEach(() => {
  repository.list.mockReset();
  repository.actor.mockReset().mockResolvedValue(null);
  repository.listCourses.mockReset().mockResolvedValue({ courses: [], standalone_excluded_offer_ids: [] });
});

it("loads active mentor offers into the course catalog without inventing catalog data", async () => {
  repository.list.mockResolvedValue([{
    mentor_id: "real-mentor", display_name: "真实导师", headline: "", bio: "", avatar_url: null,
    specialties: [], credentials: [], languages: [], verification_label: "认证导师",
    offers: [{ id: "real-offer", mentor_id: "real-mentor", name: "真实课程", description: "来自目录", image_url: null, price_cents: 5200, currency: "USDT", duration_days: 30, weekly_questions: 3, active: true }],
  }]);
  render(await CoursesPage());
  expect(repository.list).toHaveBeenCalledTimes(1);
  expect(screen.getByRole("heading", { level: 1, name: "订阅" })).toBeDefined();
  expect(screen.getByRole("heading", { name: "真实课程" })).toBeDefined();
  expect(screen.getByRole("link", { name: "立即查看并购买" }).getAttribute("href")).toBe("/mentors/real-mentor?offer=real-offer");
  const links = screen.getByRole("navigation", { name: "订阅内容" });
  expect([...links.querySelectorAll("a")].map((link) => [link.textContent, link.getAttribute("href"), link.getAttribute("aria-current")])).toEqual([
    ["会员方案", "/subscribe", null],
    ["导师辅导", "/subscribe?tab=mentors", null],
    ["课程", "/subscribe?tab=courses", "page"],
  ]);
  expect(screen.queryByRole("navigation", { name: "学园入口" })).toBeNull();
  expect(screen.getByRole("link", { name: "我的课程与辅导" }).getAttribute("href")).toBe("/login?next=%2Ftutoring");
});

it("keeps the original URL serving the course view with the subscription canonical and signed-in tutoring link", async () => {
  expect(CoursesPage).toBe(CourseOffers);
  expect(metadata.alternates?.canonical).toBe("/subscribe?tab=courses");
  repository.actor.mockResolvedValue({ id: "learner" });
  repository.list.mockResolvedValue([]);
  render(await CoursesPage());
  expect(screen.getByRole("link", { name: "我的课程与辅导" }).getAttribute("href")).toBe("/tutoring");
});

it("shows an unavailable but published grouped course and does not resurrect its excluded legacy offer", async () => {
  repository.listCourses.mockResolvedValue({
    courses: [{ id: "course", title: "真实分组课程", description: "真实课程说明", image_url: null, sort_order: 10, instructors: [] }],
    standalone_excluded_offer_ids: ["moved-offer"],
  });
  repository.list.mockResolvedValue([{
    mentor_id: "real-mentor", display_name: "真实导师", headline: "", bio: "", avatar_url: null,
    specialties: [], credentials: [], languages: [], verification_label: "认证导师",
    offers: [{ id: "moved-offer", mentor_id: "real-mentor", name: "原独立报价", description: "", image_url: null, price_cents: 5200, currency: "USDT", duration_days: 30, weekly_questions: 3, active: true }],
  }]);
  render(await CoursesPage());
  expect(screen.getByRole("heading", { name: "真实分组课程" })).toBeDefined();
  expect(screen.getByText("暂无可选导师")).toBeDefined();
  expect(screen.getAllByRole("article")).toHaveLength(1);
  expect(screen.queryByRole("group", { name: "课程切换" })).toBeNull();
  expect(screen.queryByRole("link", { name: "立即查看并购买" })).toBeNull();
});

it("renders a truthful empty state when only inactive USDT or active legacy fiat offers exist", async () => {
  repository.list.mockResolvedValue([{
    mentor_id: "mentor", display_name: "导师", headline: "", bio: "", avatar_url: null,
    specialties: [], credentials: [], languages: [], verification_label: "认证导师",
    offers: [
      { id: "inactive", name: "已下架", description: "", image_url: null, price_cents: 5200, currency: "USDT", duration_days: 30, weekly_questions: 3, active: false },
      { id: "legacy", name: "旧 USD 方案", description: "", image_url: null, price_cents: 5200, currency: "USD", duration_days: 30, weekly_questions: 3, active: true },
    ],
  }]);
  render(await CoursesPage());
  expect(screen.getByRole("heading", { name: "当前暂无可购买课程" })).toBeDefined();
  expect(screen.getByRole("link", { name: "查看导师方案" }).getAttribute("href")).toBe("/subscribe?tab=mentors");
  expect(screen.queryByRole("link", { name: "立即查看并购买" })).toBeNull();
});

it("distinguishes a catalog read failure from an empty catalog", async () => {
  repository.list.mockRejectedValue(new Error("catalog unavailable"));
  render(await CoursesPage());
  expect(screen.getByRole("alert").textContent).toContain("课程目录暂时无法读取");
  expect(screen.queryByText("当前暂无可购买课程")).toBeNull();
  expect(screen.getByRole("link", { name: "查看导师目录" }).getAttribute("href")).toBe("/subscribe?tab=mentors");
});

it("fails closed when grouped data is unavailable rather than displaying possibly excluded legacy offers", async () => {
  repository.listCourses.mockRejectedValue(new Error("grouped catalog unavailable"));
  repository.list.mockResolvedValue([]);
  render(await CoursesPage());
  expect(screen.getByRole("alert").textContent).toContain("课程目录暂时无法读取");
  expect(screen.queryByText("当前暂无可购买课程")).toBeNull();
});
