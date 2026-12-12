import Image from "next/image";
import { ReadingPriorityLink as Link } from "@/components/reading-priority-link";
import { ACADEMY_NAV_LOGO } from "@/lib/academy-logo";

export const ACADEMY_BRAND_NAME = "学园都市 / ACADEMY CITY";

export function AcademyBrand({ className }: { className?: string }) {
  return (
    <Link
      href="/"
      aria-label="学园都市首页"
      className={className ? `academy-brand ${className}` : "academy-brand"}
      prefetch={false}
    >
      <Image {...ACADEMY_NAV_LOGO} alt={ACADEMY_BRAND_NAME} loading="eager" unoptimized />
    </Link>
  );
}
