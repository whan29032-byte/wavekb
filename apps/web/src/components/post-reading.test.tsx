import { afterEach, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { annotation, exampleCount } from "@/lib/knowledge/wave-example";
import { PostReading } from "./post-reading";

const post = {
  id: "example", title: "两种数浪方案", board: "idea_sharing" as const, profiles: null,
  created_at: "2026-08-15T07:43:00.000Z", updated_at: "2026-08-15T07:43:00.000Z",
  body: "先看起点。", timeline_nodes: [],
};

afterEach(cleanup);

it("keeps the author's first update available without showing readers an empty timeline", () => {
  const { rerender } = render(<PostReading post={post} images={[]} engagement={null}>评论区</PostReading>);
  expect(screen.queryByRole("heading", { name: "观点追踪" })).toBeNull();
  expect(screen.queryByRole("link", { name: "查看证据" })).toBeNull();
  rerender(<PostReading post={post} images={[]} engagement={null} timelineActorId="author">评论区</PostReading>);
  expect(screen.getByRole("heading", { name: "追加观点更新" })).toBeTruthy();
  expect(screen.getByRole("button", { name: "发布更新" })).toBeTruthy();
});

it("keeps the unmodified teaching annotation and its interactive comparison on question posts", () => {
  const note = annotation(exampleCount);
  const question = { ...post, board: "question_answers" as const, body: note + "\n我的问题" };
  render(<PostReading post={question} images={[]} engagement={null}>评论区</PostReading>);
  expect(screen.getByRole("region", { name: "正文观点" }).textContent).toBe(question.body);
  expect(screen.getByLabelText("A 浪终点")).toBeTruthy();
  expect(screen.getByText("作者的标法")).toBeTruthy();
});
