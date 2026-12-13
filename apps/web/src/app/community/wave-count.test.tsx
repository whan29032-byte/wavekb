import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { annotation, exampleCount, highsAfter, lows, postCount, prices, readCount } from "@/lib/knowledge/wave-example";
import { WaveComparison } from "@/components/wave-comparison";
import NewPostPage from "./[board]/new/page";

const mock = vi.hoisted(() => ({ member: vi.fn(), entry: vi.fn() }));
vi.mock("@/lib/auth/dal", () => ({ requireActiveMember: mock.member }));
vi.mock("@/lib/env", () => ({ publicSupabaseConfig: () => ({ configured: true }) }));
vi.mock("@/lib/workbench/server-repository", () => ({ getPrivateEntry: mock.entry }));
vi.mock("@/components/post-composer", () => ({
  PostComposer: ({ exercise }: { exercise?: typeof exampleCount }) => <div>{exercise ? annotation(exercise) : "普通草稿"}</div>,
}));

beforeEach(() => {
  vi.clearAllMocks();
  mock.member.mockResolvedValue({ id: "reader" });
});
afterEach(cleanup);

it("round trips only valid pivots from the original series, never a user-supplied price", () => {
  for (const a of lows) {
    for (const b of highsAfter(a)) {
      expect(b).toBeGreaterThan(a);
      expect(prices[b]).toBeGreaterThan(prices[a]);
      expect(readCount(`${a}-${b}`)).toEqual({ a, b });
      expect(postCount(annotation({ a, b }) + "\n为什么这样数？")).toEqual({ a, b });
    }
  }
  expect(postCount(annotation(exampleCount).replace("60", "61"))).toBeNull();
  for (const invalid of ["5-5", "8-5", "1-8", "05-8", "5-14", "5-8&source=7", ["5-8"], null]) {
    expect(readCount(invalid)).toBeNull();
  }
});

it("retains a valid exercise through the UID gate without loading a private entry", async () => {
  render(await NewPostPage({ params: Promise.resolve({ board: "question_answers" }), searchParams: Promise.resolve({ count: "3-8" }) }));
  expect(mock.member).toHaveBeenCalledWith("/community/question_answers/new?count=3-8");
  expect(mock.entry).not.toHaveBeenCalled();
  expect(screen.getByText(/A3（70）/)).toBeTruthy();
});

it("keeps a private source separate and resolves it only after the active member check", async () => {
  mock.entry.mockResolvedValue({ id: "entry" });
  render(await NewPostPage({ params: Promise.resolve({ board: "question_answers" }), searchParams: Promise.resolve({ count: "3-8", source: "entry" }) }));
  expect(mock.member).toHaveBeenCalledWith("/community/question_answers/new?source=entry");
  expect(mock.entry).toHaveBeenCalledWith("entry", "reader");
  expect(screen.getByText("普通草稿")).toBeTruthy();
});

it("starts with two different readings, updating dependent options as the low changes", () => {
  render(<WaveComparison author={exampleCount} />);
  expect(screen.getByText(/回撤 46.7%/)).toBeTruthy();
  fireEvent.change(screen.getByLabelText("A 浪终点"), { target: { value: "11" } });
  expect((screen.getByLabelText("B 浪终点") as HTMLSelectElement).value).toBe("12");
  expect(screen.getByRole("link", { name: /带着我的标法/ }).getAttribute("href")).toBe("/community/question_answers/new?count=11-12");
});
