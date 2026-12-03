import Link from "next/link";
import type { BoardSlug } from "@wavekb/domain";
import { Button } from "@wavekb/ui";
import { HomeGlyph } from "@/components/home-glyph";

export function EmptyBoard({ board, configured, pastEnd = false }: { board: BoardSlug; configured: boolean; pastEnd?: boolean }) {
  const boardPath = `/community/${board}`;
  if (pastEnd) {
    return (
      <div className="grid justify-items-start gap-3 border-y border-border py-5">
        <h3 className="text-lg font-semibold">这一页没有帖子</h3>
        <Button asChild variant="secondary"><Link href={boardPath}>返回最新帖子</Link></Button>
      </div>
    );
  }

  return (
    <div className="grid justify-items-start gap-3 border-y border-border py-5">
      <h3 className="text-lg font-semibold">{configured ? "这个板块还没有内容" : "暂无板块数据"}</h3>
      {!configured ? (
        <p className="max-w-[60ch] text-sm leading-6 text-muted-foreground">
          当前环境尚未连接社区数据服务。
        </p>
      ) : <Button asChild><Link href={`${boardPath}/new`}><HomeGlyph kind="discussion" size={18} />发帖</Link></Button>}
    </div>
  );
}
