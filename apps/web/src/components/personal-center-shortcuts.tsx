import Link from "next/link";
import { Button } from "@wavekb/ui";

const shortcuts = [
  { label: "知识库", href: "/knowledge" },
  { label: "社区", href: "/community/idea_sharing" },
  { label: "工具", href: "/tools" },
  { label: "订阅", href: "/membership/plans" },
  { label: "我的会员", href: "/membership" },
] as const;

export function PersonalCenterShortcuts() {
  return (
    <nav aria-label="个人中心快捷入口" className="flex flex-wrap gap-2">
      {shortcuts.map(({ href, label }) => (
        <Button key={href} asChild variant="secondary">
          <Link href={href}>{label}</Link>
        </Button>
      ))}
    </nav>
  );
}
