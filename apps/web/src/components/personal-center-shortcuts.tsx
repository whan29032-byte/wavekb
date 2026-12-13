import Link from "next/link";
import { ArrowUpRight, Certificate } from "@phosphor-icons/react/dist/ssr";
import styles from "./member-profile.module.css";
import { MY_MEMBERSHIP } from "./academy-navigation";

export function PersonalCenterShortcuts() {
  return (
    <nav aria-label="个人中心快捷入口" className={styles.shortcuts}>
      <Link href={MY_MEMBERSHIP.href} prefetch={false}>
        <Certificate weight="duotone" size={22} aria-hidden />
        {MY_MEMBERSHIP.label}
        <ArrowUpRight size={18} aria-hidden />
      </Link>
    </nav>
  );
}
