import type { SupabaseClient } from "@supabase/supabase-js";
import { publicSupabaseConfig } from "@/lib/env";

export const COURSE_COVER_BUCKET = "mentor-course-covers";
export const COURSE_COVER_FALLBACK = "/images/academy/course-default.png";
export const COURSE_COVER_MAX_BYTES = 5 * 1024 * 1024;

const mimeExtensions = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
} as const;
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const coverPrefix = `/storage/v1/object/public/${COURSE_COVER_BUCKET}/`;
const coverFilename = /^[A-Za-z0-9_-]+[.](?:jpg|jpeg|png|webp)$/;

export type CourseCoverProgress = "uploading" | "saving" | "cleaning" | "complete";

export type CourseCoverGateway = {
  upload(path: string, file: File): Promise<void>;
  updateOffer(offerId: string, imageUrl: string | null, expectedImageUrl: string | null): Promise<void>;
  remove(paths: string[]): Promise<void>;
};

class CourseCoverUpdateUnconfirmedError extends Error {}

export function validateCourseCoverFile(file: File): void {
  if (!Object.hasOwn(mimeExtensions, file.type)) throw new Error("课程封面仅支持 JPEG、PNG 或 WebP 图片。");
  if (file.size < 1) throw new Error("课程封面文件为空，请重新选择图片。");
  if (file.size > COURSE_COVER_MAX_BYTES) throw new Error("课程封面不能超过 5 MiB。");
}

export function courseCoverPath(mentorId: string, offerId: string, file: File, uniqueId = crypto.randomUUID()): string {
  validateCourseCoverFile(file);
  if (!uuidPattern.test(mentorId) || !uuidPattern.test(offerId) || !uuidPattern.test(uniqueId)) {
    throw new Error("课程封面路径无效，请刷新导师后台后重试。");
  }
  return `${mentorId}/${offerId}/${uniqueId}.${mimeExtensions[file.type as keyof typeof mimeExtensions]}`;
}

export function courseCoverSrc(imageUrl: string | null | undefined, mentorId: string, offerId: string): string {
  if (!imageUrl || !courseCoverStoragePath(mentorId, offerId, imageUrl)) return COURSE_COVER_FALLBACK;
  try {
    const origin = new URL(publicSupabaseConfig().url);
    if (origin.protocol === "https:" || origin.protocol === "http:") return `${origin.origin}${imageUrl}`;
  } catch {
    return COURSE_COVER_FALLBACK;
  }
  return COURSE_COVER_FALLBACK;
}

function courseCoverStoragePath(mentorId: string, offerId: string, imageUrl: string | null): string | null {
  const offerPrefix = `${coverPrefix}${mentorId}/${offerId}/`;
  if (!imageUrl?.startsWith(offerPrefix) || !uuidPattern.test(mentorId) || !uuidPattern.test(offerId)) return null;
  const filename = imageUrl.slice(offerPrefix.length);
  return coverFilename.test(filename) ? imageUrl.slice(coverPrefix.length) : null;
}

function notify(observer: ((progress: CourseCoverProgress) => void) | undefined, progress: CourseCoverProgress) {
  try { observer?.(progress); } catch { /* Progress reporting must not change storage consistency. */ }
}

export async function replaceMentorOfferCover(
  gateway: CourseCoverGateway,
  value: {
    mentorId: string;
    offerId: string;
    currentImageUrl: string | null;
    file: File;
    uniqueId?: string;
    onProgress?: (progress: CourseCoverProgress) => void;
  },
): Promise<{ imageUrl: string; cleanupWarning: string }> {
  const path = courseCoverPath(value.mentorId, value.offerId, value.file, value.uniqueId);
  notify(value.onProgress, "uploading");
  await gateway.upload(path, value.file);
  const imageUrl = `${coverPrefix}${path}`;
  try {
    notify(value.onProgress, "saving");
    await gateway.updateOffer(value.offerId, imageUrl, value.currentImageUrl);
  } catch (error) {
    // A lost response may have followed a committed update. Keep the new object in that case.
    if (!(error instanceof CourseCoverUpdateUnconfirmedError)) {
      await gateway.remove([path]).catch(() => undefined);
    }
    throw error;
  }

  const oldPath = courseCoverStoragePath(value.mentorId, value.offerId, value.currentImageUrl);
  let cleanupWarning = "";
  if (oldPath && oldPath !== path) {
    notify(value.onProgress, "cleaning");
    try { await gateway.remove([oldPath]); }
    catch { cleanupWarning = "新封面已保存。旧封面文件清理失败。"; }
  }
  notify(value.onProgress, "complete");
  return { imageUrl, cleanupWarning };
}

export async function removeMentorOfferCover(
  gateway: CourseCoverGateway,
  mentorId: string,
  offerId: string,
  currentImageUrl: string | null,
): Promise<{ cleanupWarning: string }> {
  await gateway.updateOffer(offerId, null, currentImageUrl);
  const oldPath = courseCoverStoragePath(mentorId, offerId, currentImageUrl);
  if (!oldPath) return { cleanupWarning: "" };
  try {
    await gateway.remove([oldPath]);
    return { cleanupWarning: "" };
  } catch {
    return { cleanupWarning: "课程封面已移除。旧封面文件清理失败。" };
  }
}

function supabaseCourseCoverGateway(client: SupabaseClient): CourseCoverGateway {
  const bucket = client.storage.from(COURSE_COVER_BUCKET);
  return {
    async upload(path, file) {
      const result = await bucket.upload(path, file, { upsert: false, contentType: file.type, cacheControl: "3600" });
      if (result.error) throw new Error(result.error.message);
    },
    async updateOffer(offerId, imageUrl, expectedImageUrl) {
      const update = client.from("mentor_offers")
        .update({ image_url: imageUrl, updated_at: new Date().toISOString() })
        .eq("id", offerId);
      const result = await (expectedImageUrl === null ? update.is("image_url", null) : update.eq("image_url", expectedImageUrl))
        .select("id").maybeSingle();
      if (result.status === 0 || result.status >= 500) {
        throw new CourseCoverUpdateUnconfirmedError("暂时无法确认封面变更，请刷新页面后检查。");
      }
      if (result.error) throw new Error(result.error.message);
      if (!result.data) throw new Error("封面已变化或当前账号没有编辑权限，请刷新后重试。");
    },
    async remove(paths) {
      const result = await bucket.remove(paths);
      if (result.error) throw result.error;
    },
  };
}

export function replaceMentorOfferCoverWithClient(
  client: SupabaseClient,
  value: Parameters<typeof replaceMentorOfferCover>[1],
) {
  return replaceMentorOfferCover(supabaseCourseCoverGateway(client), value);
}

export function removeMentorOfferCoverWithClient(client: SupabaseClient, mentorId: string, offerId: string, currentImageUrl: string | null) {
  return removeMentorOfferCover(supabaseCourseCoverGateway(client), mentorId, offerId, currentImageUrl);
}
