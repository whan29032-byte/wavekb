import { WaveSine } from "@phosphor-icons/react/dist/ssr";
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
      <WaveSine aria-hidden size={28} weight="bold" />
      <span>学园都市</span>
    </Link>
  );
}
