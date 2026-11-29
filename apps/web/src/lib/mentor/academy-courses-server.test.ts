import { beforeEach, expect, it, vi } from "vitest";

const { rpc } = vi.hoisted(() => ({ rpc: vi.fn() }));
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => ({ rpc }) }));

import { listAcademyCourses } from "./academy-courses-server";

const courseId = "77777777-7777-4777-8777-777777777777";
const mentorId = "88888888-8888-4888-8888-888888888888";
const offerId = "99999999-9999-4999-8999-999999999999";
const publishedCourse = {
  id: courseId, title: "结构课", description: "课程说明", image_url: null, sort_order: 100,
  instructors: [{
    mentor_id: mentorId, mentor_name: "真实导师", mentor_headline: "", offer_id: offerId,
    price_cents: 3500, duration_days: 30, weekly_question_limit: 3,
  }],
};

beforeEach(() => { rpc.mockReset(); });

it("reads the public listing only and projects out extra non-catalog fields before rendering", async () => {
  rpc.mockResolvedValue({
    error: null,
    data: {
      courses: [{
        ...publishedCourse,
        owner_id: "private",
        instructors: [{ ...publishedCourse.instructors[0], wallet_address: "private", email: "private" }],
      }],
      standalone_excluded_offer_ids: [offerId],
    },
  });
  await expect(listAcademyCourses()).resolves.toEqual({
    courses: [publishedCourse], standalone_excluded_offer_ids: [offerId],
  });
  expect(rpc).toHaveBeenCalledExactlyOnceWith("list_academy_courses");
});

it("distinguishes a successful empty listing from a missing or malformed server payload", async () => {
  const empty = { courses: [], standalone_excluded_offer_ids: [] };
  rpc.mockResolvedValueOnce({ data: empty, error: null });
  rpc.mockResolvedValueOnce({ data: null, error: null });
  rpc.mockResolvedValueOnce({ data: { courses: [], standalone_excluded_offer_ids: null }, error: null });
  await expect(listAcademyCourses()).resolves.toEqual(empty);
  await expect(listAcademyCourses()).rejects.toThrow();
  await expect(listAcademyCourses()).rejects.toThrow();
});

it("propagates RPC failures rather than treating them as no published courses", async () => {
  const failure = { code: "PGRST202", message: "not found" };
  rpc.mockResolvedValue({ data: null, error: failure });
  await expect(listAcademyCourses()).rejects.toEqual(failure);
});
