import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { PostComment } from "@wavekb/domain";
import { PostComments } from "./post-comments";

const props = {
  postId: "11111111-1111-4111-8111-111111111111",
  comments: [],
  actorId: "22222222-2222-4222-8222-222222222222",
  actorProfile: null,
  commentsEnabled: true,
  activeMember: true,
};
const replyableComment: PostComment = {
  id: "33333333-3333-4333-8333-333333333333", post_id: props.postId, author_id: props.actorId,
  parent_id: null, marker_key: null, body: "这一浪的失效点在哪里？", status: "visible",
  created_at: "2026-11-26T00:00:00.000Z", updated_at: "2026-11-26T00:00:00.000Z", profiles: null,
};

describe("PostComments hydration guard", () => {
  afterEach(cleanup);

  it("keeps native submission disabled until the client owns the form", () => {
    const html = renderToString(<PostComments {...props} />);

    expect(html).toMatch(/<button[^>]*disabled=""[^>]*>发表评论<\/button>/);
  });

  it("enables comment submission after hydration", async () => {
    render(<PostComments {...props} />);

    expect((await screen.findByRole("button", { name: "发表评论" }) as HTMLButtonElement).disabled).toBe(false);
  });

  it("shows the commenter avatar and accepts comment images", async () => {
    const comment: PostComment = {
      id: "33333333-3333-4333-8333-333333333333",
      post_id: props.postId,
      author_id: "44444444-4444-4444-8444-444444444444",
      parent_id: null,
      marker_key: null,
      body: "带图的评论",
      status: "visible",
      created_at: "2026-10-19T00:00:00.000Z",
      updated_at: "2026-10-19T00:00:00.000Z",
      profiles: {
        id: "44444444-4444-4444-8444-444444444444",
        public_uid: 12345,
        display_name: "作者",
        avatar_url: "https://example.test/avatar.webp",
        role: "user",
        nameplate_style: "classic",
      },
    };
    render(<PostComments {...props} comments={[comment]} />);

    expect((await screen.findByAltText("作者的头像")) as HTMLImageElement).toBeDefined();
    expect(screen.getByLabelText("图片（可选，最多 4 张）")).toBeDefined();
  });

  it("links a marker comment to its fill and provides a return to the full discussion", () => {
    const markerKey = "ab".repeat(16);
    const comment: PostComment = {
      id: "33333333-3333-4333-8333-333333333333", post_id: props.postId, author_id: props.actorId,
      parent_id: null, marker_key: markerKey, body: "检查这个成交点。", status: "visible",
      created_at: "2026-11-26T00:00:00.000Z", updated_at: "2026-11-26T00:00:00.000Z", profiles: null,
    };
    const view = render(<PostComments {...props} comments={[comment]} />);
    expect(screen.getByRole("link", { name: "查看对应成交" }).getAttribute("href")).toContain(`?marker=${markerKey}#comments-title`);
    view.rerender(<PostComments {...props} comments={[comment]} markerKey={markerKey} />);
    expect(screen.getByRole("heading", { name: "这笔成交的讨论" })).toBeDefined();
    expect(screen.getByRole("link", { name: "查看全部评论" }).getAttribute("href")).toBe(`/community/post/${props.postId}#comments-title`);
  });

  it("offers the comment composer and moves focus between a reply and its trigger", () => {
    render(<PostComments {...props} comments={[replyableComment]} />);
    const composer = screen.getByRole("textbox", { name: "发表评论" });
    expect(screen.getByRole("link", { name: "参与讨论" }).getAttribute("href")).toBe(`#${composer.id}`);
    fireEvent.change(composer, { target: { value: "我的草稿" } });

    const reply = screen.getByRole("button", { name: "回复" });
    fireEvent.click(reply);
    expect(document.activeElement).toBe(composer);
    expect(composer.getAttribute("aria-describedby")).toContain("comment-reply-context");
    expect(screen.getByRole("button", { name: "发布回复" })).toBeDefined();

    fireEvent.click(screen.getByRole("button", { name: "取消回复" }));
    expect(document.activeElement).toBe(reply);
    expect((composer as HTMLTextAreaElement).value).toBe("我的草稿");
  });

  it("keeps owner deletion when comments are closed without offering a reply action", () => {
    render(<PostComments {...props} comments={[replyableComment]} commentsEnabled={false} />);
    expect(screen.queryByRole("button", { name: "回复" })).toBeNull();
    expect(screen.queryByRole("link", { name: "参与讨论" })).toBeNull();
    expect(screen.getByRole("button", { name: "删除" })).toBeDefined();
  });

  it("preserves previous comment images on invalid or excessive additions, and removes only the selected preview", () => {
    render(<PostComments {...props} />);
    const input = screen.getByLabelText("图片（可选，最多 4 张）") as HTMLInputElement;
    const select = (...files: File[]) => fireEvent.change(input, { target: { files } });
    const screenshot = new File(["chart"], "wave.png", { type: "image/png" });
    let sequence = 0;
    const before = vi.spyOn(URL, "createObjectURL").mockImplementation(() => "blob:" + (++sequence));
    const revoke = vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => undefined);
    try {
      select(screenshot);
      select(new File(["text"], "a.txt", { type: "text/plain" }));
      expect(screen.getByRole("alert").textContent).toContain("只支持");
      select(screenshot);
      expect(screen.getAllByRole("img", { name: "wave.png" })).toHaveLength(2);
      select(screenshot, screenshot, screenshot);
      expect(screen.getByRole("alert").textContent).toContain("已保留 2 张");
      expect(screen.getAllByRole("img", { name: "wave.png" })).toHaveLength(2);
      fireEvent.click(screen.getByRole("button", { name: "移除图片 1" }));
      expect(screen.getAllByRole("img", { name: "wave.png" })).toHaveLength(1);
      expect(screen.queryByRole("alert")).toBeNull();
      select(screenshot, screenshot, screenshot);
      expect(input.disabled).toBe(true);
      cleanup();
      expect(revoke.mock.calls.length).toBe(before.mock.calls.length);
    } finally {
      vi.restoreAllMocks();
    }
  });

  it("links a reply only to a visible parent in this page of the same post", () => {
    const child = { ...replyableComment, id: "reply", parent_id: replyableComment.id };
    const view = render(<PostComments {...props} comments={[replyableComment, child]} />);
    expect(screen.getByRole("link", { name: /回复 原评论/ }).getAttribute("href")).toBe("#comment-" + replyableComment.id);
    for (const list of [[child], [{ ...replyableComment, post_id: "other" }, child]]) {
      view.rerender(<PostComments {...props} comments={list} />);
      expect(screen.queryByRole("link", { name: /回复 原评论/ })).toBeNull();
    }
  });

  it("keeps a paginated fill discussion as the return destination for activation", () => {
    const markerKey = "ab".repeat(16);
    render(<PostComments {...props} activeMember={false} markerKey={markerKey} page={2} comments={[replyableComment]} />);
    const href = screen.getByRole("link", { name: "激活 UID 后发表评论" }).getAttribute("href");
    const activation = new URL(href!, "https://wavekb.test");
    expect(activation.pathname).toBe("/activate-uid");
    expect(activation.searchParams.get("next")).toBe(`/community/post/${props.postId}?marker=${markerKey}&page=2#post-discussion`);
    expect(screen.queryByRole("button", { name: "回复" })).toBeNull();
  });

  it("offers the discussion's first page from an empty later page", () => {
    render(<PostComments {...props} page={4} />);
    expect(screen.getByText("这一页没有评论。")).toBeDefined();
    expect(screen.getByRole("link", { name: "返回评论首页" }).getAttribute("href")).toBe(`/community/post/${props.postId}#post-discussion`);
  });
});
