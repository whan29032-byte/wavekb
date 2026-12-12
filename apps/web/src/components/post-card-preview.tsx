"use client";

import Image from "next/image";
import { useCallback, useState } from "react";

export type PostPreview = { url: string; alt: string };

export function PostCardPreview({ images, compact = false }: { images: PostPreview[]; compact?: boolean }) {
  const [nearby, setNearby] = useState(false);
  const [index, setIndex] = useState(0);
  // Uploads can be 10 MiB. Keep off-screen originals out of the browser's
  // much larger native lazy-loading window and request just one at a time.
  const observe = useCallback((element: HTMLSpanElement | null) => {
    if (!element) return;
    if (typeof IntersectionObserver === "undefined") {
      setNearby(true);
      return;
    }
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      observer.disconnect();
      setNearby(true);
    }, { rootMargin: "120px 0px" });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const current = images[index];
  if (!current) return null;
  return (
    <span ref={observe} className={`relative block aspect-video w-full shrink-0 overflow-hidden rounded-card border border-border-subtle bg-surface-sunken ${compact ? "" : "sm:w-[32%] sm:max-w-64"}`}>
      {nearby ? (
        <Image key={current.url} src={current.url} alt={current.alt} fill unoptimized
          className="object-contain" loading="lazy" decoding="async" fetchPriority="low"
          referrerPolicy="no-referrer" onError={() => setIndex(index + 1)} />
      ) : null}
    </span>
  );
}
