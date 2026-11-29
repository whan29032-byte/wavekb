import { afterEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  COURSE_COVER_FALLBACK,
  courseCoverPath,
  courseCoverSrc,
  removeMentorOfferCover,
  replaceMentorOfferCover,
  replaceMentorOfferCoverWithClient,
  validateCourseCoverFile,
} from "./course-images";

const mentorId = "33333333-3333-4333-8333-333333333333";
const offerId = "44444444-4444-4444-8444-444444444444";
const secondOffer = "55555555-5555-4555-8555-555555555555";
const oldCover = `/storage/v1/object/public/mentor-course-covers/${mentorId}/${offerId}/old.webp`;

afterEach(() => { vi.unstubAllEnvs(); });

describe("mentor offer course covers", () => {
  it("rejects non-images, unsupported image formats, oversize files, and malformed paths", () => {
    expect(() => validateCourseCoverFile(new File(["x"], "notes.txt", { type: "text/plain" }))).toThrow(/JPEG、PNG 或 WebP/);
    expect(() => validateCourseCoverFile(new File(["x"], "cover.gif", { type: "image/gif" }))).toThrow(/JPEG、PNG 或 WebP/);
    const oversize = new File([new Uint8Array(5 * 1024 * 1024 + 1)], "cover.png", { type: "image/png" });
    expect(() => validateCourseCoverFile(oversize)).toThrow(/5 MiB/);
    expect(() => courseCoverPath("not-a-uuid", offerId, new File(["x"], "cover.webp", { type: "image/webp" }), "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa")).toThrow(/路径/);
  });

  it("builds a non-overwriting owner/offer path and falls back for missing images", () => {
    const file = new File(["x"], "cover.png", { type: "image/png" });
    expect(courseCoverPath(mentorId, offerId, file, "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa")).toBe(`${mentorId}/${offerId}/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa.png`);
    expect(courseCoverSrc(null, mentorId, offerId)).toBe(COURSE_COVER_FALLBACK);
    expect(courseCoverSrc("   ", mentorId, offerId)).toBe(COURSE_COVER_FALLBACK);
  });

  it("resolves only the current offer's canonical cover against the configured origin", () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://project.supabase.co");
    expect(courseCoverSrc(oldCover, mentorId, offerId)).toBe(`https://project.supabase.co${oldCover}`);
    expect(courseCoverSrc(oldCover, mentorId, secondOffer)).toBe(COURSE_COVER_FALLBACK);
    expect(courseCoverSrc(`https://untrusted.example${oldCover}`, mentorId, offerId)).toBe(COURSE_COVER_FALLBACK);
    expect(courseCoverSrc(`${oldCover}\n`, mentorId, offerId)).toBe(COURSE_COVER_FALLBACK);
    expect(courseCoverSrc(`${oldCover}?token=extra`, mentorId, offerId)).toBe(COURSE_COVER_FALLBACK);
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "");
    expect(courseCoverSrc(oldCover, mentorId, offerId)).toBe(COURSE_COVER_FALLBACK);
  });

  it("uploads, saves the new URL, then removes the old object", async () => {
    const events: string[] = [];
    const gateway = {
      upload: vi.fn(async () => { events.push("upload"); }),
      updateOffer: vi.fn(async () => { events.push("update"); }),
      remove: vi.fn(async () => { events.push("remove"); }),
    };
    const result = await replaceMentorOfferCover(gateway, {
      mentorId, offerId, currentImageUrl: oldCover,
      file: new File(["x"], "cover.webp", { type: "image/webp" }), uniqueId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
    });
    expect(events).toEqual(["upload", "update", "remove"]);
    expect(result.imageUrl).toBe(`/storage/v1/object/public/mentor-course-covers/${mentorId}/${offerId}/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa.webp`);
    expect(gateway.updateOffer).toHaveBeenCalledWith(offerId, result.imageUrl, oldCover);
    expect(gateway.remove).toHaveBeenCalledWith([`${mentorId}/${offerId}/old.webp`]);
  });

  it("removes the new object when saving fails and never deletes the old object first", async () => {
    const removed: string[][] = [];
    const gateway = {
      upload: vi.fn(async () => undefined),
      updateOffer: vi.fn(async () => { throw new Error("row update failed"); }),
      remove: vi.fn(async (paths: string[]) => { removed.push(paths); }),
    };
    await expect(replaceMentorOfferCover(gateway, {
      mentorId, offerId, currentImageUrl: oldCover,
      file: new File(["x"], "cover.webp", { type: "image/webp" }), uniqueId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
    })).rejects.toThrow("row update failed");
    expect(removed).toEqual([[`${mentorId}/${offerId}/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa.webp`]]);
  });

  it("detaches a removed cover before deleting its storage object", async () => {
    const events: string[] = [];
    const gateway = {
      upload: vi.fn(),
      updateOffer: vi.fn(async (_id: string, imageUrl: string | null) => { events.push(`update:${imageUrl}`); }),
      remove: vi.fn(async () => { events.push("remove"); }),
    };
    await removeMentorOfferCover(gateway, mentorId, offerId, oldCover);
    expect(events).toEqual(["update:null", "remove"]);
  });

  it.each([200, 0])("guards storage cleanup when the offer update returns status %s with no row", async (status) => {
    const maybeSingle = vi.fn(async () => ({ status, data: null, error: null }));
    const query = { eq: vi.fn().mockReturnThis(), is: vi.fn().mockReturnThis(), select: vi.fn().mockReturnThis(), maybeSingle };
    const bucket = {
      upload: vi.fn(async () => ({ error: null })),
      remove: vi.fn(async () => ({ error: null })),
    };
    const client = {
      from: () => ({ update: () => query }),
      storage: { from: () => bucket },
    } as unknown as SupabaseClient;
    const uniqueId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
    await expect(replaceMentorOfferCoverWithClient(client, {
      mentorId, offerId, currentImageUrl: null,
      file: new File(["x"], "cover.webp", { type: "image/webp" }), uniqueId,
    })).rejects.toThrow(/刷新/);
    expect(query.eq).toHaveBeenCalledWith("id", offerId);
    expect(query.is).toHaveBeenCalledWith("image_url", null);
    if (status === 200) expect(bucket.remove).toHaveBeenCalledWith([`${mentorId}/${offerId}/${uniqueId}.webp`]);
    else expect(bucket.remove).not.toHaveBeenCalled();
  });

  it("skips storage cleanup when the old URL belongs to another offer", async () => {
    const gateway = { upload: vi.fn(), updateOffer: vi.fn(async () => undefined), remove: vi.fn() };
    await removeMentorOfferCover(gateway, mentorId, secondOffer, oldCover);
    expect(gateway.updateOffer).toHaveBeenCalled();
    expect(gateway.remove).not.toHaveBeenCalled();
  });
});
