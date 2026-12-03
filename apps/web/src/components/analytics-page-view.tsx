"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { analyticsAreaForPath, trackAnalytics } from "@/lib/analytics/client";

export function AnalyticsPageView() {
  const pathname = usePathname();
  const previous = useRef<string | null>(null);

  useEffect(() => {
    if (!pathname) return;
    function recordVisiblePage() {
      if (!pathname || document.visibilityState !== "visible") return;
      const area = analyticsAreaForPath(pathname);
      if (!area) {
        previous.current = null;
        return;
      }
      if (previous.current === pathname) return;
      previous.current = pathname;
      trackAnalytics("page_view", area);
    }
    recordVisiblePage();
    document.addEventListener("visibilitychange", recordVisiblePage);
    return () => document.removeEventListener("visibilitychange", recordVisiblePage);
  }, [pathname]);

  return null;
}
