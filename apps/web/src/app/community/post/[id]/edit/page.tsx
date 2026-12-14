import { notFound } from "next/navigation";
import { BOARDS } from "@wavekb/domain";
import { PageHeader } from "@wavekb/ui";
import { PostComposer } from "@/components/post-composer";
import { getPost } from "@/lib/community/server-repository";
import { requireActiveMember } from "@/lib/auth/dal";

type PageProps = { params: Promise<{ id: string }> };

export default async function EditPostPage({ params }: PageProps) {
  const { id } = await params;
  const [user, post] = await Promise.all([requireActiveMember(`/community/post/${id}/edit`), getPost(id)]);
  if (!post || post.author_id !== user.id || post.status === "hidden") notFound();

  return (
    <main className="academy-page academy-page--prose">
      <PageHeader
        title={`编辑「${post.title}」`}
        description={`帖子仍属于${BOARDS[post.board].title}。保存时会重新校验正文、图片和外部链接。`}
      />
      <PostComposer board={post.board} userId={user.id} post={post} />
    </main>
  );
}
