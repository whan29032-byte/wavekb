import Link from "next/link";
import { ArrowUpRight, Certificate, ChatsCircle, Receipt } from "@phosphor-icons/react/dist/ssr";
import styles from "./member-profile.module.css";
import { MEMBER_ORDER_LINKS, MY_MEMBERSHIP } from "./academy-navigation";

export function PersonalCenterShortcuts({ includeOrders = false }: { includeOrders?: boolean }) {
  return (
    <nav aria-label="个人中心快捷入口" className={styles.shortcuts} data-orders={includeOrders || undefined}>
      <Link href={MY_MEMBERSHIP.href} prefetch={false}>
        <Certificate weight="duotone" size={22} aria-hidden />
        {MY_MEMBERSHIP.label}
        <ArrowUpRight size={18} aria-hidden />
      </Link>
      {includeOrders && MEMBER_ORDER_LINKS.map(({ href, label }) => {
        const Icon = href === "/tutoring" ? ChatsCircle : Receipt;
        return (
          <Link key={href} href={href} prefetch={false}>
            <Icon weight="duotone" size={22} aria-hidden />
            {label}
            <ArrowUpRight size={18} aria-hidden />
          </Link>
        );
      })}
    </nav>
  );
}
