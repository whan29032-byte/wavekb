import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import Page from "./page";

const mocks = vi.hoisted(() => ({ actor: vi.fn(), summary: vi.fn(async () => ({ points: 1234, reviews: 2, journals: 3, drafts: 1, analyses: 9 })) }));
vi.mock("@/lib/auth/dal", () => ({ getOptionalActiveMember: mocks.actor }));
vi.mock("@/lib/community/server-repository", () => ({
  listPostsByAuthor: async () => ({ items: [], total: 0, boardCount: 0, hasNext: false }),
}));
vi.mock("@/lib/member/server-repository", () => ({
  getMemberProfileByUid: async () => ({
    id: "owner", public_uid: 12345, display_name: "测试用户", avatar_url: null, display_title: "",
    cover_url: null, cover_style: "wave-blue", nameplate_style: "classic", bio: "",
  }),
  getMemberSocialState: async () => ({ following: false, connection: null }),
  getMyPersonalSpaceSummary: mocks.summary,
}));

afterEach(() => { cleanup(); vi.clearAllMocks(); });
const props = () => ({ params: Promise.resolve({ uid: "12345" }) });

it("separates the owner's membership, orders and tutoring links", async () => {
  mocks.actor.mockResolvedValue({ id: "owner" });
  render(await Page(props()));

  expect(screen.getByRole("region", { name: "个人研究统计" }).textContent).toContain("仅自己可见");
  expect(screen.getByRole("region", { name: "我的学习" }).textContent).toContain("本机收藏");
  expect(screen.getByRole("link", { name: "发帖" }).getAttribute("href")).toBe("/community/idea_sharing/new");
  expect(screen.queryByRole("link", { name: "开通 / 管理 VIP" })).toBeNull();
  const shortcuts = within(screen.getByRole("navigation", { name: "个人中心快捷入口" }));
  expect(shortcuts.getAllByRole("link").map((link) => [link.textContent, link.getAttribute("href")])).toEqual([
    ["我的会员", "/membership"],
    ["会员订单", "/membership?view=orders#membership-orders"],
    ["我的辅导", "/tutoring"],
  ]);
});

it("keeps the owner profile and publishing controls usable when private statistics are offline", async () => {
  mocks.actor.mockResolvedValue({ id: "owner" });
  mocks.summary.mockRejectedValueOnce(new Error("offline"));
  render(await Page(props()));
  expect(screen.getByRole("region", { name: "个人研究统计" }).textContent).toContain("暂时无法读取");
  expect(screen.getByRole("link", { name: "发帖" })).toBeDefined();
});

it.each([null, { id: "other" }])("keeps personal navigation off public profile views (%j)", async (actor) => {
  mocks.actor.mockResolvedValue(actor);
  render(await Page(props()));

  expect(screen.queryByRole("region", { name: "个人研究统计" })).toBeNull();
  expect(screen.queryByRole("region", { name: "我的学习" })).toBeNull();
  expect(mocks.summary).not.toHaveBeenCalled();
  expect(screen.queryByRole("link", { name: "发帖" })).toBeNull();
  expect(screen.queryByRole("navigation", { name: "个人中心快捷入口" })).toBeNull();
});
