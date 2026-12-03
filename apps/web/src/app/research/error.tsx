"use client";

import Link from "next/link";
import { Button, PageHeader } from "@wavekb/ui";
import { SiteGlyph } from "@/components/home-glyph";

export default function ResearchError({ reset }: { reset: () => void }) {
  return (
    <main className="mx-auto w-full max-w-6xl px-4 py-12 md:px-6 md:py-16">
      <PageHeader
        title="研报暂时无法读取"
        icon={<SiteGlyph kind="report" className="text-primary" />}
        description={<span role="alert">已保存的研报目录暂时不可用。若持续出现，请管理员检查本地同步与存储状态。</span>}
        actions={
          <>
            <Button type="button" onClick={reset}>重新加载</Button>
            <Button asChild variant="secondary"><Link href="/research">返回机构研报</Link></Button>
          </>
        }
      />
    </main>
  );
}
