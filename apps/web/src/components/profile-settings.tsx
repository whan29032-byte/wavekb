import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowUpRight } from "@phosphor-icons/react/dist/ssr";
import type { EditableMemberProfile } from "@wavekb/domain";
import type { NameplateEntitlement } from "@/lib/member/server-repository";
import { personalCenterPath } from "@/lib/member/personal-center-path";
import { MembershipPersonalCenterEntry } from "./membership-personal-center-entry";
import { PersonalCenterShortcuts } from "./personal-center-shortcuts";
import { ProfileEditor } from "./profile-editor";
import styles from "./member-profile.module.css";

export function ProfileSettings({ profile, nameplates, children, showChannel = false }: {
  profile: EditableMemberProfile;
  nameplates: NameplateEntitlement[];
  children?: ReactNode;
  showChannel?: boolean;
}) {
  const path = personalCenterPath(profile.id, profile);
  return (
    <div className={styles.page}>
      <header className={styles.row}>
        <h1 className="type-editorial text-3xl md:text-4xl">编辑个人资料</h1>
        {path !== "/member/profile" ? <Link href={path} target="_blank" rel="noopener noreferrer" className="academy-section-link">
          查看公开主页 <ArrowUpRight aria-hidden size={17} />
        </Link> : null}
      </header>
      <ProfileEditor profile={profile} initialNameplates={nameplates} />
      <MembershipPersonalCenterEntry />
      {children ? <details className={styles.channel} open={showChannel}>
        <summary>管理 YouTube 频道与同步</summary>
        {children}
      </details> : null}
      <PersonalCenterShortcuts />
    </div>
  );
}
