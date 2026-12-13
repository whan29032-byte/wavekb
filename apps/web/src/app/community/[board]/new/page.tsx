import { notFound } from "next/navigation";
import Link from "next/link";
import { ArrowLeft } from "@phosphor-icons/react/dist/ssr";
import { BOARDS, isBoardSlug } from "@wavekb/domain";
import { Button, PageHeader } from "@wavekb/ui";
import { PostComposer } from "@/components/post-composer";
import { PostComposerFrame } from "@/components/post-composer-frame";
import { publicSupabaseConfig } from "@/lib/env";
import { requireActiveMember } from "@/lib/auth/dal";
import { getPrivateEntry } from "@/lib/workbench/server-repository";
import { discussionPath, readCount } from "@/lib/knowledge/wave-example";

type PageProps = { params: Promise<{ board: string }>; searchParams: Promise<{ source?: string; count?: string }> };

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
  const { source: sourceId, count } = await searchParams;
  const exercise = !sourceId && board === "question_answers" ? readCount(count) : null;
  const returnPath = exercise ? discussionPath(exercise) : `${boardHref}/new${sourceId ? `?source=${encodeURIComponent(sourceId)}` : ""}`;
  const user = await requireActiveMember(returnPath);
  const source = sourceId ? await getPrivateEntry(sourceId, user.id) : null;
  if (sourceId && !source) notFound();

  return (
    <PostComposerFrame board={board}>
      <PostComposer board={board} userId={user.id} source={source ?? undefined} exercise={exercise ?? undefined} />
    </PostComposerFrame>
  );
}
