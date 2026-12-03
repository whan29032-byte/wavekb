import Link from "next/link";
import { Button, PageHeader } from "@wavekb/ui";

export default function NotFound() {
  return (
    <main className="mx-auto w-full max-w-6xl px-4 py-12 md:px-6 md:py-16">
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
