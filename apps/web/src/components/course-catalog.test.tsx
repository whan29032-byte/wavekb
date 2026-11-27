import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import type { MentorCatalogItem } from "@wavekb/domain";
import { CourseCatalog, flattenActiveCourses } from "./course-catalog";

const catalog: MentorCatalogItem[] = [
  {
    mentor_id: "mentor-a", display_name: "林澈", headline: "结构与风险", bio: "", avatar_url: null,
    specialties: [], credentials: [], languages: ["中文"], verification_label: "认证导师",
    offers: [
      { id: "offer-z", mentor_id: "mentor-a", name: "服务器第一课", description: "第一项真实说明", image_url: null, price_cents: 168800, currency: "USDT", duration_days: 30, weekly_questions: 4, active: true, sort_order: 90 },
      { id: "offer-a", mentor_id: "mentor-a", name: "服务器第二课", description: "第二项真实说明", image_url: "https://cdn.example/broken.webp", price_cents: 5200, currency: "USDT", duration_days: 7, weekly_questions: 1, active: true, sort_order: 10 },
      { id: "offer-hidden", mentor_id: "mentor-a", name: "已下架", description: "", image_url: null, price_cents: 1, currency: "USDT", duration_days: 1, weekly_questions: 1, active: false },
    ],
  },
  {
    mentor_id: "mentor-b", display_name: "周宁", headline: "复盘", bio: "", avatar_url: null,
    specialties: [], credentials: [], languages: [], verification_label: "认证导师",
    offers: [{ id: "offer-b", mentor_id: "mentor-b", name: "第三课", description: "第三项真实说明", image_url: null, price_cents: 9900, currency: "USDT", duration_days: 14, weekly_questions: 2, active: true }],
  },
];

afterEach(cleanup);

describe("CourseCatalog", () => {
  it("keeps server mentor/offer order and removes inactive offers without sorting by price", () => {
    expect(flattenActiveCourses(catalog).map((course) => course.offer.id)).toEqual(["offer-z", "offer-a", "offer-b"]);
  });

  it("renders the real first offer with fallback art and a real mentor/offer checkout link", () => {
    render(<CourseCatalog catalog={catalog} />);
    expect(screen.getByRole("heading", { name: "服务器第一课" })).toBeDefined();
    expect(screen.getByText("第一项真实说明")).toBeDefined();
    expect(screen.getByText("林澈")).toBeDefined();
    expect(screen.getByText("1,688 USDT")).toBeDefined();
    expect(screen.getByRole("link", { name: "立即查看并购买" }).getAttribute("href")).toBe("/mentors/mentor-a?offer=offer-z");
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
    expect(image.getAttribute("src")).toBe("https://cdn.example/broken.webp");
    fireEvent.error(image);
    expect(image.getAttribute("src")).toBe("/images/academy/course-default.png");
    fireEvent.click(within(switcher).getByRole("button", { name: "上一门课程" }));
    expect(screen.getByRole("heading", { name: "服务器第一课" })).toBeDefined();
  });
});
