"use client";

import { Button, PageHeader } from "@wavekb/ui";
import { SiteGlyph } from "@/components/home-glyph";

export default function WorkbenchError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <main className="mx-auto w-full max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <PageHeader
        title="私人工作台暂时无法读取"
        icon={<SiteGlyph kind="analysis" className="text-primary" />}
        description={<span role="alert">没有显示空数据，以免误以为记录丢失。请检查连接后重试。</span>}
        actions={<Button type="button" onClick={reset}>重新读取</Button>}
      />
    </main>
  );
}
