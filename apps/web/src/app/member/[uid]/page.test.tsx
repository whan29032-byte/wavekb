import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import Page from "./page";

const mocks = vi.hoisted(() => ({ actor: vi.fn() }));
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
  getMyPersonalSpaceSummary: async () => ({ points: 0, reviews: 0, journals: 0, drafts: 0, analyses: 0 }),
}));

afterEach(cleanup);
const props = () => ({ params: Promise.resolve({ uid: "12345" }) });

it("offers the five existing site destinations from the owner's personal center", async () => {
  mocks.actor.mockResolvedValue({ id: "owner" });
  render(await Page(props()));

  const shortcuts = within(screen.getByRole("navigation", { name: "个人中心快捷入口" }));
  expect(shortcuts.getAllByRole("link").map((link) => [link.textContent, link.getAttribute("href")])).toEqual([
    ["知识库", "/knowledge"],
    ["社区", "/community/idea_sharing"],
    ["工具", "/tools"],
    ["订阅", "/membership/plans"],
    ["我的会员", "/membership"],
  ]);
});

it.each([null, { id: "other" }])("keeps personal navigation off public profile views (%j)", async (actor) => {
  mocks.actor.mockResolvedValue(actor);
  render(await Page(props()));

  expect(screen.queryByRole("navigation", { name: "个人中心快捷入口" })).toBeNull();
});
