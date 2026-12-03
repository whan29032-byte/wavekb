import { notFound } from "next/navigation";
import Link from "next/link";
import { ArrowLeft } from "@phosphor-icons/react/dist/ssr";
import { BOARDS, isBoardSlug } from "@wavekb/domain";
import { Button, PageHeader } from "@wavekb/ui";
import { PostComposer } from "@/components/post-composer";
import { publicSupabaseConfig } from "@/lib/env";
import { requireActiveMember } from "@/lib/auth/dal";
import { getPrivateEntry } from "@/lib/workbench/server-repository";

type PageProps = { params: Promise<{ board: string }>; searchParams: Promise<{ source?: string }> };

export default async function NewPostPage({ params, searchParams }: PageProps) {
  const { board } = await params;
  if (!isBoardSlug(board)) notFound();
  const boardHref = `/community/${board}`;
  const back = <Button asChild variant="outline"><Link href={boardHref}><ArrowLeft aria-hidden size={16} />返回{BOARDS[board].title}</Link></Button>;
  if (!publicSupabaseConfig().configured) {
    return (
      <main className="mx-auto grid max-w-3xl gap-3 px-4 py-16 md:px-6">
        <PageHeader title="暂时不能发帖" description="这里还没接通社区服务，暂时不能登录。" actions={back} />
      </main>
    );
  }
  const { source: sourceId } = await searchParams;
  const returnPath = `${boardHref}/new${sourceId ? `?source=${encodeURIComponent(sourceId)}` : ""}`;
  const user = await requireActiveMember(returnPath);
  const source = sourceId ? await getPrivateEntry(sourceId, user.id) : null;
  if (sourceId && !source) notFound();

  return (
    <main className="mx-auto grid max-w-4xl gap-7 px-4 py-10 md:px-6 md:py-14">
      <PageHeader title={`发布到「${BOARDS[board].title}」`} description="贴张图，说说你是怎么数的。卡在哪儿，也一并写上。" actions={back} />
      <PostComposer board={board} userId={user.id} source={source ?? undefined} />
    </main>
  );
}
