import type { ReactNode } from "react";
import type { MemberProfile } from "@wavekb/domain";
import { ChartLine, Clock } from "@phosphor-icons/react/dist/ssr";
import { AvatarFrame, IdentityName, IdentityTitle, Nameplate } from "./nameplate";
import { ProfileUid } from "./profile-uid";
import styles from "./profile-card.module.css";

export const coverOptions = [
  { value: "chart-dark", label: "深色行情图" },
  { value: "wave-blue", label: "波浪蓝" },
  { value: "paper", label: "研究纸张" },
  { value: "midnight", label: "午夜紫" },
] as const;

function ProfileCover({ profile }: { profile: MemberProfile }) {
  return (
    <div className={`profile-hero-cover ${styles.cover}`} data-profile-cover data-tone={profile.cover_style} aria-hidden>
      {profile.cover_url ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={profile.cover_url} alt="" className="h-full w-full object-cover" />
      ) : (
        <>
          <div className={styles.sun} />
          <svg className={styles.landscape} viewBox="0 0 1200 220" preserveAspectRatio="xMidYMax slice" fill="currentColor">
            <g fill="none" stroke="currentColor" strokeWidth="1" opacity=".32">
              <path d="M0 52H285m-212 9h310m420 22h370m-245 7h272M451 125h251m-218 6h172" />
              <path d="M538 56q6-2 11 4 5-9 14-10m18-10q4 0 8 4 4-6 11-8m-16 30q4 0 7 3 4-5 10-6" strokeWidth="2" strokeLinecap="round" />
            </g>
            <g fill="var(--glint)" opacity=".8">
              <path d="m863 29 1.3 5.5L870 36l-5.7 1.5L863 43l-1.3-5.5L856 36l5.7-1.5zm-414 4 1 4 4 1-4 1-1 4-1-4-4-1 4-1z" />
              <circle cx="470" cy="62" r="1.6" /><circle cx="961" cy="45" r="1.1" /><circle cx="331" cy="27" r="1.3" />
              <circle cx="685" cy="30" r="1.2" /><circle cx="814" cy="51" r="1.2" /><circle cx="216" cy="17" r="1.1" />
            </g>
            <path d="M0 68 95 82 140 98 220 93 278 112 385 109 412 123 518 137 570 120 612 127 688 93 711 96 765 112 804 92 837 77 883 90 976 52 1047 78 1100 53 1200 41V220H0Z" opacity=".2" />
            <path d="M0 78 80 90 141 114 226 133 303 127 384 151 496 149 554 157 660 138 770 130 824 107 881 103 960 115 1022 92 1065 95 1180 61 1200 64V220H0Z" opacity=".4" />
            <path d="M0 109 128 130 264 167 377 164 455 175 631 175 728 157 810 154 918 127 1032 139 1147 96 1200 90V220H0Z" opacity=".68" />
            <path d="M0 131 94 154 162 157 246 192 448 198 534 212H0Zm1200-22-114 9-72 33-68 11-47 15-201 23-59 11h561Z" />
            <g fill="none" stroke="var(--glint)" strokeWidth="1.4" strokeLinecap="round" opacity=".7">
              <path d="M54 184h187m40 5h38m47-8h68m-35 18h124m-28-17h93m-50 5h165m-87-4h112m-156 10h59m-187 11h232m8-11h82m-233 19h343m-122-29h92m-40-5h86m-209 30h223m85-41h134m-95 6h90M80 203h279" />
              <path d="m0 168 143 10 208 27 278 14m571-81-73 5-57 30-175 21-67 7-100 11" opacity=".45" />
            </g>
            <path d="M644 174h35l-6 5h-23zm18-39v36h-18zm3 10 12 26h-12z" />
          </svg>
        </>
      )}
    </div>
  );
}

export function ProfileCard({ profile, preview = false, actions }: {
  profile: MemberProfile;
  preview?: boolean;
  actions?: ReactNode;
}) {
  const markets = profile.markets?.filter(Boolean) ?? [];
  const timeframes = profile.timeframes?.filter(Boolean) ?? [];
  const plate = <Nameplate uid={profile.public_uid} style={profile.nameplate_style} featured />;
  return (
    <section className={`profile-hero ${styles.card}`} data-profile-hero data-preview={preview || undefined}
      aria-label={preview ? "个人名片实时预览" : "个人名片"}>
      <ProfileCover profile={profile} />
      <div className={styles.body}>
        <div className={styles.identity} data-profile-identity>
          <div className={styles.avatar} data-profile-avatar><AvatarFrame profile={profile} size="large" /></div>
          <div className={styles.copy}>
            <div className="identity-line">
              <IdentityName profile={profile} as={preview ? "h2" : "h1"} className={styles.name} />
              {!preview && profile.public_uid ? <ProfileUid key={profile.public_uid} uid={profile.public_uid}>{plate}</ProfileUid> : plate}
              <IdentityTitle title={profile.display_title || "波浪研究者"} />
            </div>
            <p className={styles.bio}>{profile.bio || (preview ? "写一句属于你的研究签名。" : "这位研究者还没有填写个人签名。")}</p>
            {(markets.length || timeframes.length) ? (
              <dl className={styles.preferences}>
                {markets.length ? <div><dt><ChartLine size={17} aria-hidden />关注市场</dt><dd>{markets.join("、")}</dd></div> : null}
                {timeframes.length ? <div><dt><Clock size={17} aria-hidden />常用周期</dt><dd>{timeframes.join("、")}</dd></div> : null}
              </dl>
            ) : null}
          </div>
        </div>
        {actions ? <div className={styles.actions} data-profile-actions>{actions}</div> : null}
      </div>
    </section>
  );
}
