import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { YoutubeConnectionPanel } from "@/components/youtube-connection";
import { ProfileSettings } from "@/components/profile-settings";
import { requireActiveMember } from "@/lib/auth/dal";
import { getMyNameplates, getMyProfile } from "@/lib/member/server-repository";

export const metadata: Metadata = { title: "编辑个人资料" };

export default async function EditMemberProfilePage({ searchParams }: {
  searchParams?: Promise<{ youtube?: string | string[] }>;
} = {}) {
  const actor = await requireActiveMember("/member/profile");
  const [profile, nameplates] = await Promise.all([
    getMyProfile(actor.id),
    getMyNameplates().catch(() => []),
  ]);
  if (!profile || profile.id !== actor.id) notFound();
  const callback = (await searchParams)?.youtube;
  return (
    <main>
      <ProfileSettings profile={profile} nameplates={nameplates} showChannel={typeof callback === "string" && ["connected", "error", "cancelled"].includes(callback)}>
        <YoutubeConnectionPanel actorId={actor.id} />
      </ProfileSettings>
    </main>
  );
}
