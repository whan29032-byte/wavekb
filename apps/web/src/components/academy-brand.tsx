import Image from "next/image";
import { ReadingPriorityLink as Link } from "@/components/reading-priority-link";
import { ACADEMY_LOGO } from "@/lib/academy-logo";

export const ACADEMY_BRAND_NAME = "学园都市 / ACADEMY CITY";

export function AcademyBrand({ compact = false, className = "", priority = false }: {
  compact?: boolean;
  className?: string;
  priority?: boolean;
}) {
  return (
    <Link
      href="/"
      aria-label="学园都市首页"
      className={`academy-brand ${compact ? "academy-brand--compact" : ""} ${className}`.trim()}
    >
      <span className="academy-brand__art">
        <Image
          {...ACADEMY_LOGO}
          alt={ACADEMY_BRAND_NAME}
          preload={priority}
          sizes={compact ? "(max-width: 639px) 214px, 235px" : "(min-width: 1730px) 363px, 308px"}
        />
      </span>
    </Link>
  );
}
