import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { CommunityPost, PostImage } from "@wavekb/domain";
import { PostCard, ResearchSummary } from "./post-card";
import { boardPostPreviews } from "@/lib/community/post-previews";

const post: CommunityPost = {
  id: "post", author_id: "author", board: "idea_sharing", status: "published", title: "标浪练习",
  created_at: "2026-12-01", updated_at: "2026-12-01", body: "第一张图中的起点怎么选？",
  comments_enabled: true, external_url: null, external_kind: null, external_references: [],
  chart_package: null, timeline_nodes: [], profiles: null, post_images: [
    { id: "second", sort_order: 1, storage_path: "author/post/b.webp" },
    { id: "first", sort_order: 0, storage_path: "author/post/a.jpg", caption: "图中标记了起点" },
  ],
};

beforeEach(() => {
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://offline.test");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "test");
});
afterEach(() => { cleanup(); vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

it("links the ordered cover to the post, loading only one image and recovering to text on errors", () => {
  render(<PostCard post={post} withinBoard previews={boardPostPreviews(post)} />);
  const link = screen.getByRole("link", { name: post.title });
  expect(link.getAttribute("href")).toBe("/community/post/post");
  const image = screen.getByRole("img", { name: "图中标记了起点" });
  expect(link.contains(image)).toBe(true);
  expect(image.getAttribute("src")).toBe("https://offline.test/storage/v1/object/public/post-images/author/post/a.jpg");
  expect(image.getAttribute("loading")).toBe("lazy");
  expect(image.getAttribute("referrerpolicy")).toBe("no-referrer");
  expect(screen.getAllByRole("img")).toHaveLength(1);
  fireEvent.error(image);
  const fallback = screen.getByRole("img");
  expect(fallback.getAttribute("src")).toMatch(/\/b.webp$/);
  fireEvent.error(fallback);
  expect(screen.queryByRole("img")).toBeNull();
  expect(screen.getByText(post.body)).toBeDefined();
  expect(screen.getByRole("link", { name: post.title })).toBe(link);
  expect(post.post_images[0].id).toBe("second");
});

it("shows authored counts and invalidation without inferring fields for free text", () => {
  const body = "【分析对象】\n品种：TEST　市场：股指　周期：日线\n\n【首选计数】\n按三段划分\n\n【备选计数】\n先确认级别\n\n【失效条件】\n重新核对起点";
  const { rerender } = render(<PostCard post={{ ...post, board: "case_submission", body }} withinBoard />);
  for (const value of ["TEST · 日线", "首选", "备选", "失效条件"]) expect(screen.getByText(value)).toBeTruthy();
  rerender(<PostCard post={{ ...post, body: "【分析对象】\n品种：TEST" }} withinBoard />);
  expect(screen.queryByText(/4小时/)).toBeNull();
});

it("keeps author, discussion, date and counters separate from the post link", () => {
  const profile = { id: "author", display_name: "小舟", public_uid: 23456, avatar_url: null, role: "member" } as const;
  const entry = { ...post, profiles: profile, created_at: "2026-12-01T18:30:00Z", view_count: 142, like_count: 0 };
  const { rerender } = render(<PostCard post={entry} withinBoard />);
  expect(screen.getByRole("link", { name: /小舟/ }).getAttribute("href")).toBe("/member/23456");
  expect(screen.getByRole("link", { name: "参与讨论" }).getAttribute("href")).toBe("/community/post/post#post-discussion");
  expect(screen.getByText("2026年12月2日").getAttribute("datetime")).toBe(entry.created_at);
  expect(screen.getByText("浏览").parentElement?.textContent).toBe("浏览142");
  expect(screen.getByText("点赞").parentElement?.textContent).toBe("点赞0");
  rerender(<PostCard post={{ ...post, comments_enabled: false }} withinBoard />);
  expect(screen.getByRole("link", { name: "查看讨论" }).getAttribute("href")).toBe("/community/post/post#post-discussion");
  expect(screen.queryByText("浏览")).toBeNull();
  expect(screen.queryByText("点赞")).toBeNull();
});

it("renders a compact home entry with one destination and no invented author or activity", () => {
  render(<PostCard post={post} compact previews={boardPostPreviews(post)} />);
  expect(screen.getByText("思路分享")).toBeTruthy();
  expect(screen.getByText("2026年12月1日")).toBeTruthy();
  expect(screen.getByText(post.body)).toBeTruthy();
  expect(screen.getAllByRole("link")).toHaveLength(1);
  expect(screen.getByRole("link", { name: post.title }).contains(screen.getByRole("img"))).toBe(true);
  expect(screen.queryByText("UID 未设置")).toBeNull();
});

it("uses the authored alternate when a home preview lacks a thesis or preferred count", () => {
  const body = "【分析对象】\n品种：指数　市场：股指　周期：日线\n\n【备选计数】\n也可能处在调整浪中。";
  render(<PostCard post={{ ...post, board: "case_submission", body }} compact />);
  expect(screen.getByText("指数 · 日线")).toBeDefined();
  expect(screen.getByText("也可能处在调整浪中。")).toBeDefined();
  expect(screen.queryByText(/分析对象/)).toBeNull();
  expect(screen.getByRole("article").querySelectorAll("p")).toHaveLength(1);
});

it("separates the teaching annotation from the writer's own question", () => {
  const body = "【同图标浪】锯齿还是平台？A5（60）→ B8（84）→ C13（36）\n\nB 浪应当从哪个转折点量起？";
  render(<PostCard post={{ ...post, board: "question_answers", body }} withinBoard />);
  expect(screen.getByText("同图标浪 · A 60 → B 84 → C 36")).toBeTruthy();
  expect(screen.getByText("B 浪应当从哪个转折点量起？")).toBeTruthy();
  expect(screen.queryByText(/A5（60）/)).toBeNull();
});

it("rejects missing, foreign, nested, non-image and unconfigured storage paths", () => {
  const paths = ["", null, "https://other.test/x.png", "author/post/a.svg", "author/post/a.gif",
    "author/other/a.webp", "other/post/a.jpeg", "author/post/../a.png", "author/post/%2e%2e%2fa.png",
    "author/post/timeline/a.png", "author/post/a.jpg?q=1", "author/post/a.png#test"];
  const invalid = paths.map((storage_path, sort_order) => ({ id: String(sort_order), storage_path, sort_order })) as PostImage[];
  expect(boardPostPreviews({ ...post, post_images: invalid })).toEqual([]);
  expect(boardPostPreviews({ ...post, post_images: [...invalid, ...post.post_images] })).toHaveLength(2);
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "");
  expect(boardPostPreviews(post)).toEqual([]);
});

it("waits for the card to approach the viewport before requesting its original image", () => {
  let notify: (visible: boolean) => void;
  const disconnect = vi.fn();
  vi.stubGlobal("IntersectionObserver", class {
    constructor(callback: (entries: { isIntersecting: boolean }[]) => void) {
      notify = (visible) => callback([{ isIntersecting: visible }]);
    }
    observe() {}
    disconnect = disconnect;
  });
  render(<PostCard post={post} withinBoard previews={boardPostPreviews(post)} />);
  act(() => notify(false));
  expect(screen.queryByRole("img")).toBeNull();
  act(() => notify(true));
  expect(screen.getAllByRole("img")).toHaveLength(1);
  expect(disconnect).toHaveBeenCalled();
});

it("keeps other views, unpublished posts and posts without uploaded pictures text-only", () => {
  const previews = boardPostPreviews(post);
  const { rerender } = render(<PostCard post={post} previews={previews} />);
  expect(screen.queryByRole("img")).toBeNull();
  for (const status of ["draft", "hidden"] as const) {
    const blocked = { ...post, status };
    expect(boardPostPreviews(blocked)).toEqual([]);
    rerender(<PostCard post={blocked} withinBoard previews={previews} />);
    expect(screen.queryByRole("img")).toBeNull();
  }
  const text = { ...post, post_images: [], chart_package: { preview: "https://example.test/trade.png" } };
  rerender(<PostCard post={text} withinBoard previews={boardPostPreviews(text)} />);
  expect(screen.queryByRole("img")).toBeNull();
  expect(screen.getByRole("heading", { name: post.title, level: 3 })).toBeDefined();
});

it("trims only the video importer's attribution from list previews", () => {
  const sync = "本帖由作者授权同步自 YouTube。原视频：https://www.youtube.com/watch?v=abcDEF12_-3";
  const view = render(<ResearchSummary post={{ board: "video_sharing", body: `本周复盘\n\n${sync}` }} />);
  expect(view.container.textContent).toBe("本周复盘");
  view.rerender(<ResearchSummary post={{ board: "video_sharing", body: sync }} compact />);
  expect(view.container.textContent).toBe("YouTube 同步视频");
  view.rerender(<ResearchSummary post={{ board: "idea_sharing", body: sync }} />);
  expect(view.container.textContent).toContain("本帖由作者授权同步");
});
