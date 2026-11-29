import Image from "next/image";
import { ReadingPriorityLink } from "@/components/reading-priority-link";
import { ACADEMY_LOGO } from "@/lib/academy-logo";
import "./academy-brand.css";

export function AcademyBrand() {
  return (
    <ReadingPriorityLink href="/" aria-label="学园都市首页" className="academy-brand">
      <span className="academy-brand__art">
        <Image {...ACADEMY_LOGO} alt="学园都市 / ACADEMY CITY" sizes="(max-width: 359px) 182px, (max-width: 639px) 211px, 250px" />
      </span>
    </ReadingPriorityLink>
  );
}
