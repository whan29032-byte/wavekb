import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { installBrowserStorage } from "@/test/browser-storage";
import BoardPage from "./[board]/page";
import PostPage from "./post/[id]/page";
import MemberPage from "../member/[uid]/page";

const data = vi.hoisted(() => ({ post: { id: "post", board: "idea_sharing", title: "分页文章", body: "正文", author_id: "author", status: "published", created_at: "2026-09-01", updated_at: "2026-09-01", post_images: [], external_references: [], timeline_nodes: [], chart_package: null, profiles: null, comments_enabled: true } }));
const auth = vi.hoisted(() => ({ user: vi.fn() }));
vi.mock("@/lib/env", () => ({
  publicPostImageUrl: (path: string) => `https://offline.test/storage/v1/object/public/post-images/${path}`,
  publicSupabaseConfig: () => ({ configured: true, url: "https://offline.test", key: "offline" }),
  requirePublicSupabaseConfig: () => ({ url: "https://offline.test", key: "offline" }),
}));
vi.mock("@/lib/auth/dal", () => ({ getCurrentUser: auth.user, getOptionalActiveMember: async () => null }));
vi.mock("@/lib/community/server-repository", () => ({
  listPosts: async (_board: string, _size?: number, page?: number) => {
    if (page === 6) return { items: [], hasNext: false, total: 100 };
    if (page === 7) throw Object.assign(new Error("Requested range not satisfiable"), { code: "PGRST103" });
    if (page === 3) return { items: ["a", "b"].map((id) => ({ ...data.post, id, post_images: [
      { id: "cover", storage_path: `author/${id}/cover.jpg`, sort_order: 0 },
    ] })), hasNext: true, total: 100 };
    return { items: [{ ...data.post, title: `板块第 ${page} 页` }], hasNext: true, total: 100 };
  },
  listPostsByAuthor: async (_author: string, _size?: number, page?: number) => page ? { items: [{ ...data.post, title: `作者第 ${page} 页` }], hasNext: true, total: 1205, boardCount: 4 } : [data.post],
  listPostComments: async (_post: string, page?: number) => page ? { items: [{ id: "comment", post_id: "post", author_id: "author", body: `评论第 ${page} 页`, created_at: "2026-09-01", profiles: null }], hasNext: true, total: 251 } : [],
  getPost: async () => data.post,
}));
vi.mock("@/lib/member/server-repository", () => ({ getMemberProfileByUid: async () => ({ id: "author", public_uid: 12345, display_name: "作者", avatar_url: null, nameplate_style: "classic", bio: "", cover_style: "chart-dark" }), getMemberSocialState: async () => ({ following: false, connection: null }), getMyProfile: async () => null }));
beforeEach(() => { installBrowserStorage(); auth.user.mockReset().mockResolvedValue(null); });
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

it("navigates board results with the requested server page", async () => {
  render(await BoardPage({ params: Promise.resolve({ board: "idea_sharing" }), searchParams: Promise.resolve({ page: "2" }) }));
  const feed = within(screen.getByRole("region", { name: "最新帖子" }));
  expect(feed.getByText("100 篇帖子")).toBeDefined();
  expect(feed.getByRole("link", { name: "板块第 2 页" })).toBeDefined();
  expect(screen.getByRole("link", { name: "下一页" }).getAttribute("href")).toBe("/community/idea_sharing?page=3");
});

it("only reveals board images after one successful viewer check for the entire page", async () => {
  const board = () => BoardPage({ params: Promise.resolve({ board: "idea_sharing" }), searchParams: Promise.resolve({ page: "3" }) });
  const { rerender } = render(await board());
  expect(screen.queryByRole("img")).toBeNull();
  auth.user.mockRejectedValueOnce(new Error("Session unavailable"));
  rerender(await board());
  expect(screen.queryByRole("img")).toBeNull();
  expect(screen.getAllByText("分页文章")).toHaveLength(2);
  auth.user.mockClear().mockResolvedValue({ id: "reader" });
  rerender(await board());
  expect(auth.user).toHaveBeenCalledOnce();
  expect(screen.getAllByRole("img")).toHaveLength(2);
});

it.each(["6", "7"])("returns from exhausted page %s to the newest board posts", async (page) => {
  render(await BoardPage({ params: Promise.resolve({ board: "idea_sharing" }), searchParams: Promise.resolve({ page }) }));
  expect(screen.getByRole("heading", { name: "这一页没有帖子" })).toBeDefined();
  expect(screen.getByRole("link", { name: "返回最新帖子" }).getAttribute("href")).toBe("/community/idea_sharing");
  expect(screen.queryByRole("heading", { name: "这个板块还没有内容" })).toBeNull();
});

it("lists the four approved boards and keeps the original URL for 公开复盘", async () => {
  render(await BoardPage({ params: Promise.resolve({ board: "video_sharing" }) }));
  expect(screen.getByRole("heading", { name: "公开复盘" })).toBeDefined();
  const links = within(screen.getByRole("navigation", { name: "社区板块" }));
  expect(links.getAllByRole("link").map((link) => link.textContent)).toEqual(["提交案例", "思路分享", "公开复盘", "问题解答"]);
  expect(links.getAllByRole("link").map((link) => link.querySelector('svg[aria-hidden="true"]')?.getAttribute("data-home-glyph")))
    .toEqual(["analysis", "discussion", "replay", "question"]);
  expect(links.getByRole("link", { name: "公开复盘" }).getAttribute("href")).toBe("/community/video_sharing");
});

it.each([["public_viewpoint", "公开观点"], ["review_answers", "复盘解答"]])("keeps existing %s links readable", async (board, title) => {
  render(await BoardPage({ params: Promise.resolve({ board }) }));
  expect(screen.getByRole("heading", { name: title })).toBeDefined();
  expect(screen.getByRole("link", { name: "板块第 1 页" })).toBeDefined();
  expect(within(screen.getByRole("navigation", { name: "社区板块" })).queryByRole("link", { name: title })).toBeNull();
});

it("uses exact public totals and keeps the member's later pages reachable", async () => {
  render(await MemberPage({ params: Promise.resolve({ uid: "12345" }), searchParams: Promise.resolve({ page: "3" }) }));
  expect(screen.getByRole("link", { name: "作者第 3 页" })).toBeDefined();
  const feed = within(screen.getByRole("region", { name: "公开研究" }));
  expect(feed.getByText("1,205 篇 · 4 个板块")).toBeDefined();
  const heading = feed.getByRole("heading", { name: "公开研究" });
  expect(heading.id).toBe("member-posts-title");
  expect(feed.getByRole("link", { name: "上一页" }).getAttribute("href")).toBe(`/member/12345?page=2#${heading.id}`);
  expect(feed.getByRole("link", { name: "下一页" }).getAttribute("href")).toBe(`/member/12345?page=4#${heading.id}`);
});

it("pages comments while leaving the full post detail readable", async () => {
  auth.user.mockResolvedValue({ id: "reader" });
  render(await PostPage({ params: Promise.resolve({ id: "post" }), searchParams: Promise.resolve({ page: "5" }) }));
  expect(screen.getByText("正文")).toBeDefined(); expect(screen.getByText("评论第 5 页")).toBeDefined();
  const discussionLink = screen.getByRole("link", { name: "查看评论" });
  expect(discussionLink.getAttribute("href")).toBe("#post-discussion");
  expect(document.getElementById("post-discussion")?.contains(screen.getByRole("heading", { name: "评论" }))).toBe(true);
  expect(screen.getByRole("link", { name: "下一页" }).getAttribute("href")).toBe("/community/post/post?page=6#post-discussion");
});

it("keeps ordinary post detail behind login for guests", async () => {
  await expect(PostPage({ params: Promise.resolve({ id: "post" }), searchParams: Promise.resolve({ page: "5" }) }))
    .rejects.toMatchObject({ digest: expect.stringContaining("/login?next=%2Fcommunity%2Fpost%2Fpost%3Fpage%3D5") });
});
