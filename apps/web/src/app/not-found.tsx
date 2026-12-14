import Link from "next/link";
import { Button, PageHeader } from "@wavekb/ui";

export default function NotFound() {
  return (
    <main className="academy-page">
      <PageHeader
        title="404"
        description="找不到这个页面。请检查地址，或从首页继续浏览。"
        actions={
          <>
            <Button asChild><Link href="/">返回首页</Link></Button>
            <Button asChild variant="secondary"><Link href="/knowledge">查阅知识库</Link></Button>
          </>
        }
      />
    </main>
  );
}
