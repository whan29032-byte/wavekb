import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const boundary = vi.hoisted(() => ({ checkout: vi.fn(), detail: vi.fn(), payments: vi.fn(), access: vi.fn(), actor: vi.fn(), available: vi.fn() }));
vi.mock("@/components/mentor-checkout", () => ({
  MentorCheckout: (props: { initialOfferId?: string }) => { boundary.checkout(props); return <div>checkout</div>; },
}));
vi.mock("@/lib/auth/dal", () => ({ getCurrentUser: boundary.actor }));
vi.mock("@/lib/mentor/server-repository", () => ({
  getMentorDetail: boundary.detail,
  mentorAvailability: vi.fn(async () => ({ mentor: "open" })),
  listMentorPaymentMethods: boundary.payments,
  listMyMentorAccess: boundary.access,
  isAcademyCourseOfferAvailable: boundary.available,
}));
vi.mock("next/navigation", () => ({ notFound: () => { throw new Error("not found"); } }));

import MentorDetailPage from "./page";
import { mentorAvailability } from "@/lib/mentor/server-repository";

beforeEach(() => {
  boundary.checkout.mockReset(); boundary.detail.mockReset(); boundary.payments.mockReset(); boundary.access.mockReset();
  boundary.detail.mockResolvedValue({ mentor_id: "mentor", display_name: "导师", headline: "", bio: "", avatar_url: null, specialties: [], credentials: [], languages: [], verification_label: "认证导师", offers: [
    { id: "active", name: "有效课程", description: "", image_url: null, price_cents: 5200, currency: "USDT", duration_days: 30, weekly_questions: 3, active: true },
    { id: "inactive", name: "已下架", description: "", image_url: null, price_cents: 5200, currency: "USDT", duration_days: 30, weekly_questions: 3, active: false },
  ] });
  boundary.payments.mockResolvedValue([]); boundary.access.mockResolvedValue([]);
  boundary.actor.mockReset().mockResolvedValue(null);
  boundary.available.mockReset().mockResolvedValue(true);
});

it("preserves published terms when a signed-in user's payment methods fail to load", async () => {
  boundary.actor.mockResolvedValue({ id: "buyer" });
  boundary.payments.mockRejectedValue(new Error("private database failure"));
  render(await MentorDetailPage({ params: Promise.resolve({ id: "mentor" }) }));
  expect(screen.getByRole("heading", { name: "有效课程" })).toBeDefined();
  expect(screen.getByText(/30 天 · 每周 3 次/)).toBeDefined();
  expect(boundary.checkout).toHaveBeenCalledWith(expect.objectContaining({
    paymentMethods: [], paymentMethodsError: "暂时无法核实导师的收款方式，请稍后重试。",
  }));
  expect(screen.queryByText(/private database failure/)).toBeNull();
});
afterEach(cleanup);

it("passes a requested real active offer to checkout without creating an order during navigation", async () => {
  render(await MentorDetailPage({ params: Promise.resolve({ id: "mentor" }), searchParams: Promise.resolve({ offer: "active" }) }));
  expect(screen.getByText("checkout")).toBeDefined();
  expect(screen.getByRole("link", { name: "返回课程目录" }).getAttribute("href")).toBe("/subscribe?tab=courses&offer=active");
  expect(screen.getByRole("heading", { level: 1, name: "导师" }).closest(".academy-page-shell")).not.toBeNull();
  expect(screen.getByRole("heading", { name: "有效课程" })).toBeDefined();
  expect(screen.queryByRole("heading", { name: "已下架" })).toBeNull();
  expect(screen.getByText("导师服务直接结算，到账后由导师确认")).toBeDefined();
  expect(boundary.checkout).toHaveBeenCalledWith(expect.objectContaining({ initialOfferId: "active" }));
});

it.each(["inactive", "unknown"])("ignores a requested %s offer", async (offer) => {
  render(await MentorDetailPage({ params: Promise.resolve({ id: "mentor" }), searchParams: Promise.resolve({ offer }) }));
  expect(boundary.checkout).toHaveBeenCalledWith(expect.objectContaining({ initialOfferId: undefined }));
});

it("passes only the explicitly verified course offer into checkout", async () => {
  const course = "95be0aa4-0173-4648-af04-958733ec452a";
  render(await MentorDetailPage({ params: Promise.resolve({ id: "mentor" }), searchParams: Promise.resolve({ offer: "active", course }) }));
  expect(boundary.available).toHaveBeenCalledWith(course, "mentor", "active");
  expect(screen.getByRole("link", { name: "返回课程目录" }).getAttribute("href")).toBe(`/subscribe?tab=courses&course=${course}&offer=active`);
  expect(boundary.checkout).toHaveBeenCalledWith(expect.objectContaining({ courseId: course, initialOfferId: "active", offers: [expect.objectContaining({ id: "active" })] }));
});

it("blocks stale course checkout without switching to the first mentor offer", async () => {
  const course = "95be0aa4-0173-4648-af04-958733ec452a";
  boundary.available.mockResolvedValue(false);
  boundary.actor.mockResolvedValue({ id: "buyer" });
  render(await MentorDetailPage({ params: Promise.resolve({ id: "mentor" }), searchParams: Promise.resolve({ offer: "active", course }) }));
  expect(screen.getByRole("alert").textContent).toContain("该导师已不可选");
  expect(screen.getByRole("link", { name: "返回课程目录" }).getAttribute("href")).toBe(`/subscribe?tab=courses&course=${course}&offer=active`);
  expect(boundary.checkout).toHaveBeenCalledWith(expect.objectContaining({ courseId: course, initialOfferId: undefined, offers: [] }));
});

it("keeps terms and an existing-service path but no checkout prompt for a closed public offer", async () => {
  vi.mocked(mentorAvailability).mockResolvedValueOnce({ mentor: "closed" });
  render(await MentorDetailPage({ params: Promise.resolve({ id: "mentor" }) }));
  expect(screen.getByText(/暂未开放下单/)).toBeDefined();
  expect(screen.getByRole("heading", { name: "有效课程" })).toBeDefined();
  expect(screen.getByRole("link", { name: "我的辅导" }).getAttribute("href")).toBe("/tutoring");
  expect(boundary.checkout).not.toHaveBeenCalled();
  expect(boundary.payments).not.toHaveBeenCalled();
});
