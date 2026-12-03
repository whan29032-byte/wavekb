import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { AnalyticsOverview } from "@/lib/analytics/dashboard-server";
import AdminAnalyticsPage from "./page";

const mocks = vi.hoisted(() => ({ requireAdmin: vi.fn(), read: vi.fn() }));
vi.mock("@/lib/admin/auth", () => ({ requireAdminActor: mocks.requireAdmin }));
vi.mock("@/lib/analytics/dashboard-server", () => ({ getSiteAnalytics: mocks.read }));

const overview: AnalyticsOverview = {
  days: 7,
  totals: { views: 30, visitors: 8, sessions: 10 },
  trend: [{ date: "2026-12-02", views: 18, visitors: 7 }, { date: "2026-12-03", views: 12, visitors: 5 }],
  sources: [{ key: "search", sessions: 8 }, { key: "direct", sessions: 2 }],
  areas: [{ key: "library", views: 23, visitors: 8 }],
  events: [{ key: "page_view", count: 30, sessions: 10 }, { key: "reading_start", count: 15, sessions: 8 }],
  funnel: [{ key: "visited", sessions: 10 }, { key: "signup", sessions: 3 }, { key: "activated", sessions: 1 }],
};

beforeEach(() => {
  vi.clearAllMocks();
  mocks.requireAdmin.mockResolvedValue({ id: "admin" });
  mocks.read.mockResolvedValue(overview);
});
afterEach(cleanup);

it("does not read analytics without an active admin", async () => {
  mocks.requireAdmin.mockResolvedValueOnce(null);
  expect(await AdminAnalyticsPage({ searchParams: Promise.resolve({ days: "90" }) })).toBeNull();
  expect(mocks.requireAdmin).toHaveBeenCalledWith("/admin/analytics");
  expect(mocks.read).not.toHaveBeenCalled();
});

it("renders the server-backed trend, sources, events and ordered funnel", async () => {
  render(await AdminAnalyticsPage({ searchParams: Promise.resolve({ days: "7" }) }));
  expect(mocks.read).toHaveBeenCalledWith(7);
  expect(screen.getByRole("link", { name: "近 7 天" }).getAttribute("aria-current")).toBe("page");
  expect(screen.getByRole("link", { name: "近 90 天" }).getAttribute("href")).toBe("/admin/analytics?days=90");
  const trend = screen.getByRole("region", { name: "访问趋势" });
  expect(trend.querySelectorAll("svg polyline")).toHaveLength(2);
  expect(trend.querySelector("summary")?.textContent).toBe("查看每日数值");
  expect(within(screen.getByRole("region", { name: "来访来源" })).getByText("80%")).toBeTruthy();
  expect(within(screen.getByRole("region", { name: "注册转化" })).getByText("占上一步 30%")).toBeTruthy();
  expect(within(screen.getByRole("region", { name: "各栏目浏览" })).getByText("图书馆")).toBeTruthy();
  expect(within(screen.getByRole("region", { name: "关键行为" })).getByText("打开阅读")).toBeTruthy();
});

it("defaults to 30 days and identifies a successful empty result", async () => {
  mocks.read.mockResolvedValueOnce({ ...overview, totals: { views: 0, visitors: 0, sessions: 0 }, events: [] });
  render(await AdminAnalyticsPage({ searchParams: Promise.resolve({ days: ["-1", "999"] }) }));
  expect(mocks.read).toHaveBeenCalledWith(30);
  expect(screen.getByRole("heading", { name: "这个时间范围内还没有统计数据" })).toBeTruthy();
  expect(screen.queryByRole("region", { name: "访问趋势" })).toBeNull();
});

it("keeps failed reads distinct from empty data and preserves the selected range on retry", async () => {
  mocks.read.mockRejectedValueOnce(new Error("database unavailable"));
  render(await AdminAnalyticsPage({ searchParams: Promise.resolve({ days: "90" }) }));
  expect(screen.getByRole("heading", { name: "暂时无法读取运营数据" })).toBeTruthy();
  expect(screen.getByRole("link", { name: "重新加载" }).getAttribute("href")).toBe("/admin/analytics?days=90");
  expect(screen.queryByRole("heading", { name: "这个时间范围内还没有统计数据" })).toBeNull();
});
