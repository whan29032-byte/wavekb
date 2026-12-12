import type { CommunityPost } from "@wavekb/domain";
import { publicPostImageUrl } from "@/lib/env";

export function boardPostPreviews(post: Pick<CommunityPost, "status" | "post_images" | "title" | "author_id" | "id">) {
  if (post.status !== "published") return [];
  // Only direct uploads belonging to this author and post. Never resolve
  // links, chart payloads, timeline images or comments as cover images.
  return [...post.post_images].sort((a, b) => a.sort_order - b.sort_order).flatMap((image, index) => {
    const path = image.storage_path;
    if (typeof path !== "string" || !/^[\w-]+\/[\w-]+\/[\w-]+\.(?:jpe?g|png|webp)$/i.test(path)
      || !path.startsWith(`${post.author_id}/${post.id}/`)) return [];
    const url = publicPostImageUrl(path);
    return url ? [{ id: image.id, url, alt: image.caption?.trim() || `${post.title}，图片 ${index + 1}` }] : [];
  });
}
