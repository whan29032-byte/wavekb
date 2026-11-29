import Link from "next/link";
import { Button } from "@wavekb/ui";

const destinations = [
  { id: "plans", href: "/membership/plans", label: "会员方案" },
  { id: "mentors", href: "/mentors", label: "导师" },
] as const;

export function SubscriptionNavigation({ current }: { current: (typeof destinations)[number]["id"] }) {
  return (
    <nav aria-label="订阅服务" className="flex flex-wrap gap-2">
      {destinations.map(({ id, href, label }) => (
        <Button key={id} asChild variant={current === id ? "soft" : "secondary"} className={current === id ? "text-foreground" : undefined}>
          <Link href={href} aria-current={current === id ? "page" : undefined}>{label}</Link>
        </Button>
      ))}
    </nav>
  );
}
