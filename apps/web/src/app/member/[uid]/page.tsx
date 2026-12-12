import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { MemberProfileView } from "@/components/member-profile-view";
import { parsePage } from "@/lib/pagination";
import { getOptionalActiveMember } from "@/lib/auth/dal";
import { listPostsByAuthor } from "@/lib/community/server-repository";
import { getMemberProfileByUid, getMemberSocialState, getMyPersonalSpaceSummary } from "@/lib/member/server-repository";

type PageProps = { params: Promise<{ uid: string }>; searchParams?: Promise<{ page?: string | string[] }> };

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { uid } = await params;
  return { title: /^\d{5,6}$/.test(uid) ? `UID ${uid} 的公开主页` : "用户主页" };
}

export default async function MemberProfilePage({ params, searchParams }: PageProps) {
  const { uid } = await params;
  if (!/^\d{5,6}$/.test(uid)) notFound();
  const [actor, profile] = await Promise.all([
    getOptionalActiveMember(),
    getMemberProfileByUid(Number(uid)),
  ]);
  if (!profile) notFound();
  const page = parsePage((await searchParams)?.page);
  const [published, social, personal] = await Promise.all([
    listPostsByAuthor(profile.id, 16, page),
    actor ? getMemberSocialState(actor.id, profile.id) : Promise.resolve({ following: false, connection: null }),
    actor?.id === profile.id ? getMyPersonalSpaceSummary(actor.id).catch(() => null) : null,
  ]);
  return (
    <main>
      <MemberProfileView actorId={actor?.id ?? null} profile={profile} personal={personal}
        published={published} social={social} page={page} />
    </main>
  );
}
