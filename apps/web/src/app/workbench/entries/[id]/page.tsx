import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageHeader } from "@wavekb/ui";
import { SiteGlyph } from "@/components/home-glyph";
import { PrivateEntryEditor } from "@/components/private-entry-editor";
import { requireActiveMember } from "@/lib/auth/dal";
import { getPrivateEntry } from "@/lib/workbench/server-repository";

export const metadata: Metadata = { title: "编辑私人记录" };

export default async function PrivateEntryPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const actor = await requireActiveMember(`/workbench/entries/${id}`);
  const entry = await getPrivateEntry(id, actor.id);
  if (!entry) notFound();
  return (
    <main className="mx-auto grid max-w-5xl gap-7 px-4 py-10 md:px-6 md:py-14">
      <PageHeader title="编辑私人记录" icon={<SiteGlyph kind="record" className="text-primary" />} description="修改正文、核验结果或私密图片。旧版 TradingView 数据会原样保留。" />
      <PrivateEntryEditor actorId={actor.id} entry={entry} />
    </main>
  );
}
