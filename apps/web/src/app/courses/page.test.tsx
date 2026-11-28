import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const repository = vi.hoisted(() => ({ list: vi.fn() }));
vi.mock("@/lib/mentor/server-repository", () => ({ listMentorCatalog: repository.list }));
vi.mock("@/lib/auth/dal", () => ({ getCurrentUser: async () => null }));

import CoursesPage from "./page";

afterEach(cleanup);
beforeEach(() => { repository.list.mockReset(); });

it("loads active mentor offers into the course catalog without inventing catalog data", async () => {
  repository.list.mockResolvedValue([{
    mentor_id: "real-mentor", display_name: "真实导师", headline: "", bio: "", avatar_url: null,
    specialties: [], credentials: [], languages: [], verification_label: "认证导师",
    offers: [{ id: "real-offer", mentor_id: "real-mentor", name: "真实课程", description: "来自目录", image_url: null, price_cents: 5200, currency: "USDT", duration_days: 30, weekly_questions: 3, active: true }],
  }]);
  render(await CoursesPage());
  expect(repository.list).toHaveBeenCalledTimes(1);
  expect(screen.getByRole("heading", { level: 1, name: "课程" })).toBeDefined();
  expect(screen.getByRole("heading", { name: "真实课程" })).toBeDefined();
  expect(screen.getByRole("link", { name: "立即查看并购买" }).getAttribute("href")).toBe("/mentors/real-mentor?offer=real-offer");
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
  expect(screen.queryByRole("link", { name: "立即查看并购买" })).toBeNull();
});

it("distinguishes a catalog read failure from an empty catalog", async () => {
  repository.list.mockRejectedValue(new Error("catalog unavailable"));
  render(await CoursesPage());
  expect(screen.getByRole("alert").textContent).toContain("课程目录暂时无法读取");
  expect(screen.queryByText("当前暂无可购买课程")).toBeNull();
});
