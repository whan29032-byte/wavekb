import Image from "next/image";
import Link from "next/link";

export const ACADEMY_BRAND_NAME = "学园都市 / ACADEMY CITY";

export function AcademyBrand({ compact = false, className = "", priority = false }: {
  compact?: boolean;
  className?: string;
  priority?: boolean;
}) {
  return (
    <Link
      href="/"
      aria-label={`${ACADEMY_BRAND_NAME} 首页`}
      className={`academy-brand ${compact ? "academy-brand--compact" : ""} ${className}`.trim()}
    >
      <Image
        src="/images/brand/academy-city-logo.png"
        alt={ACADEMY_BRAND_NAME}
        width={225}
        height={78}
        priority={priority}
        sizes={compact ? "145px" : "190px"}
      />
    </Link>
  );
}
