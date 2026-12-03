"use client";

import { Button, PageHeader } from "@wavekb/ui";

export default function BoardError({ reset }: { error: Error; reset: () => void }) {
  return (
    <main className="mx-auto grid max-w-6xl gap-8 px-4 py-12 md:px-6 md:py-16">
      <PageHeader
        title="板块暂时无法读取"
        description="网络或数据服务出现了短暂异常。你可以重试，未发布的草稿不会受影响。"
        actions={<Button onClick={reset}>重新加载</Button>}
      />
    </main>
  );
}
