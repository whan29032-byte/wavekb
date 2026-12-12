import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { PostComment } from "@wavekb/domain";
import { PostComments } from "./post-comments";

const postId = "11111111-1111-4111-8111-111111111111";
const first = { id: "22222222-2222-4222-8222-222222222222", url: "/first.png", alt: "周线图" };
const second = { id: "33333333-3333-4333-8333-333333333333", url: "/second.png", alt: "日线图" };
const props = { postId, actorId: "member", comments: [], commentsEnabled: true, activeMember: true, chartImages: [first, second] };
const marked: PostComment = {
  id: "record", post_id: postId, author_id: "other", parent_id: null, marker_key: null, status: "visible",
  body: `我的标注\n【数浪图 ${first.id}】 A(20%,80%) B(45%,20%) C(70%,72.5%)`,
  created_at: "2026-11-26T00:00:00.000Z", updated_at: "2026-11-26T00:00:00.000Z", profiles: null,
};
const toggle = () => screen.getByRole("button", { name: "在原图上标注数浪" });
const composer = () => screen.getByRole<HTMLTextAreaElement>("textbox", { name: "发表评论" });
const insert = () => screen.getByRole<HTMLButtonElement>("button", { name: "插入标注到评论" });
function openChart() {
  fireEvent.click(toggle());
  fireEvent.load(screen.getByAltText(first.alt));
  return screen.getByRole("button", { name: "在周线图上标点" });
}

afterEach(cleanup);

describe("ChartComment", () => {
  it.each([{ actorId: undefined }, { activeMember: false }, { commentsEnabled: false }, { chartImages: [] }])("keeps the original comment gate for %j", (overrides) => {
    render(<PostComments {...props} {...overrides} />);
    expect(screen.queryByRole("button", { name: "在原图上标注数浪" })).toBeNull();
    expect(screen.queryByRole("img")).toBeNull();
  });

  it("loads only the selected original on demand, preserving drafts and never submitting", () => {
    render(<PostComments {...props} comments={[marked]} />);
    const area = composer();
    const submit = vi.fn((event: Event) => event.preventDefault());
    area.form!.addEventListener("submit", submit);
    fireEvent.change(area, { target: { value: "已有的文字" } });
    expect(screen.queryByRole("img")).toBeNull();
    const target = openChart();
    expect(screen.queryByAltText(second.alt)).toBeNull();
    expect(insert().disabled).toBe(true);
    vi.spyOn(target, "getBoundingClientRect").mockReturnValue(new DOMRect(10, 20, 200, 100));
    fireEvent.click(target, { clientX: 50, clientY: 100, detail: 1 });
    fireEvent.click(target, { clientX: 100, clientY: 40, detail: 1 });
    fireEvent.click(target, { clientX: 150, clientY: 92.5, detail: 1 });
    expect(area.value).toBe("已有的文字");
    fireEvent.click(insert());
    expect(area.value).toBe(`已有的文字\n【数浪图 ${first.id}】 A(20%,80%) B(45%,20%) C(70%,72.5%)`);
    expect(document.activeElement).toBe(area);
    fireEvent.click(insert());
    expect(area.value.split("【数浪图")).toHaveLength(2);
    fireEvent.change(screen.getByLabelText("选择原图"), { target: { value: second.id } });
    expect(screen.queryByAltText(first.alt)).toBeNull();
    fireEvent.error(screen.getByAltText(second.alt));
    expect(screen.getByText(/图片加载失败/)).toBeDefined();
    expect(area.value).toContain("已有的文字");
    expect(submit).not.toHaveBeenCalled();
  });

  it("accepts keyboard points and keeps an almost-full draft intact", () => {
    render(<PostComments {...props} />);
    const area = composer();
    fireEvent.change(area, { target: { value: "甲".repeat(1990) } });
    const target = openChart();
    for (const key of ["ArrowLeft", "ArrowUp", "ArrowRight"]) {
      fireEvent.keyDown(target, { key });
      fireEvent.click(target, { detail: 0 });
    }
    fireEvent.click(insert());
    expect(area.value).toBe("甲".repeat(1990));
    expect(screen.getByRole("alert").textContent).toContain("剩余 10 字");
    fireEvent.change(area, { target: { value: "" } });
    fireEvent.click(insert());
    expect(area.value).toContain("A(49%,50%)");
    expect(area.value).not.toContain(first.url);
  });

  it("accepts visible, same-post, same-image coordinates only, never URLs or malformed lines", () => {
    const comments: PostComment[] = [
      marked,
      { ...marked, id: "another", body: marked.body.replace(first.id, second.id) },
      { ...marked, id: "foreign", post_id: "unrelated" },
      { ...marked, id: "hidden", status: "hidden_by_admin" },
      { ...marked, id: "malformed", body: marked.body.replace("80%", "101%") },
      { ...marked, id: "forged", body: marked.body.replace(first.id, "https://example.test/private.png") },
      { ...marked, id: "bad-order", body: marked.body.replace("B(", "A(") },
    ];
    render(<PostComments {...props} comments={comments} />);
    expect(screen.getAllByRole("button", { name: /^对照图/ })).toHaveLength(2);
    fireEvent.click(screen.getByRole("button", { name: "对照图 1" }));
    fireEvent.load(screen.getByAltText(first.alt));
    const comparison = screen.getByLabelText<HTMLSelectElement>("对照本页标注");
    expect([...comparison.options].map((option) => option.value)).toEqual(["", "record:1"]);
    expect(screen.getByAltText(first.alt).getAttribute("src")).toBe(first.url);
    fireEvent.change(screen.getByLabelText("选择原图"), { target: { value: second.id } });
    fireEvent.load(screen.getByAltText(second.alt));
    expect([...screen.getByLabelText<HTMLSelectElement>("对照本页标注").options].map((option) => option.value)).toEqual(["", "another:1"]);
    expect(screen.getByAltText(second.alt).getAttribute("src")).toBe(second.url);
  });
});
