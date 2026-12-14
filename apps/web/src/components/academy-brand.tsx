import { ReadingPriorityLink as Link } from "@/components/reading-priority-link";

export const ACADEMY_BRAND_NAME = "学园都市 / ACADEMY CITY";

export function AcademyBrand({ className }: { className?: string }) {
  return (
    <Link
      href="/"
      aria-label="学园都市首页"
      className={className ? `academy-brand ${className}` : "academy-brand"}
      prefetch={false}
    >
      <span className="academy-brand__lockup">
        <svg viewBox="0 0 40 40" width="40" height="40" role="img" aria-label={ACADEMY_BRAND_NAME} focusable="false" fill="currentColor">
          <path d="M20 1 24 7v21l-4 2.5-4-2.5V7z" />
          <path d="m20 1 4 6v21l-4 2.5z" fill="var(--crystal-facet)" />
          <path d="m10.5 11 3 4.4v11.3l-6-4.2v-7.1zm19 0 3 4.4v7.1l-6 4.2V15.4z" />
          <path d="m10.5 11 3 4.4v11.3l-3-2.1zm19 0 3 4.4v7.1l-3 2.1z" fill="var(--crystal-facet)" />
          <path d="m6.3 24.5-3.8 6.1h10.4L20 38l7.1-7.4h10.4l-3.8-6.1" fill="none" stroke="currentColor" strokeWidth="2.6" />
        </svg>
        <span className="academy-brand__type" aria-hidden="true">
          <span className="academy-brand__name">学园都市</span>
          <span lang="en">ACADEMY CITY</span>
        </span>
      </span>
    </Link>
  );
}
