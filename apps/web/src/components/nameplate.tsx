import type { PublicProfile } from "@wavekb/domain";

const premiumStyles = new Set(["premium", "blackgold", "platinum", "purplegold", "rainbow", "newyear"]);

function normalizedStyle(style: string | undefined) {
  return premiumStyles.has(String(style)) ? String(style) : "classic";
}

function Insignia({ style }: { style: string }) {
  const marks: Record<string, string> = {
    premium: "M3 6l5 5 4-8 4 8 5-5-3 11H6ZM7 21h10",
    blackgold: "M12 2 22 9 12 22 2 9ZM2 9h20M12 2 8 9l4 13 4-13z",
    platinum: "m12 2 9 5v10l-9 5-9-5V7Zm0 4 5 3v6l-5 3-5-3V9Zm0-4v4m9 11-4-2m-14 2 4-2",
    purplegold: "M12 2Q13 11 22 12 13 13 12 22 11 13 2 12 11 11 12 2ZM18 3v5m-2.5-2.5h5",
    rainbow: "M2 16a10 10 0 0120 0M5 17a7 7 0 0114 0m-11 1a4 4 0 018 0",
    newyear: "M12 2v20M3 7l18 10M3 17 21 7M9 4l3 3 3-3M9 20l3-3 3 3M3 11l4-2-1-4M18 19l-1-4 4-2",
  };
  return <svg className="identity-insignia" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7"
    strokeLinejoin="round" strokeLinecap="round" aria-hidden="true">
    <path d={marks[style] ?? "M2 12Q7 1 12 12T22 12"} />
  </svg>;
}

export function Nameplate({ uid, style, compact = false, preview = false, featured = false }: {
  uid: number | null | undefined; style?: string; compact?: boolean; preview?: boolean; featured?: boolean;
}) {
  const resolved = normalizedStyle(style);
  const label = uid ?? (preview ? "•••••" : "未设置");
  return (
    <span className="identity-nameplate" data-nameplate={resolved} data-featured={featured || undefined}
      data-compact={compact || undefined} aria-label={preview && !uid ? "铭牌样式预览" : `UID ${label}`}>
      {featured || (!compact && resolved !== "classic") ? <Insignia style={resolved} /> : null}
      <span className="identity-uid">{featured ? <><span className="identity-prefix">UID</span> {label}</> : <>UID {label}</>}</span>
    </span>
  );
}

export type IdentityPreviewProfile = Pick<PublicProfile, "public_uid" | "display_name" | "avatar_url" | "nameplate_style" | "display_title">;

export function IdentityPreview({ style, profile }: { style: string; profile?: IdentityPreviewProfile }) {
  const identity = { display_name: profile?.display_name || "效果预览", avatar_url: profile?.avatar_url ?? null, nameplate_style: style };
  return <div className="flex min-w-0 flex-wrap items-center gap-3 rounded-lg border bg-surface p-3" aria-label="铭牌效果预览">
    <AvatarFrame profile={identity} />
    <div className="grid min-w-0 gap-2">
      <IdentityName profile={identity} className="truncate text-sm font-semibold" />
      <Nameplate uid={profile?.public_uid} style={style} preview featured />
    </div>
  </div>;
}

export function IdentityName({ profile, as: Tag = "span", className = "" }: { profile: Pick<PublicProfile, "display_name" | "nameplate_style">; as?: "span" | "strong" | "h1" | "h2"; className?: string }) {
  return <Tag className={`identity-effect ${className}`.trim()} data-nameplate={normalizedStyle(profile.nameplate_style)}>{profile.display_name || "波浪研究者"}</Tag>;
}

export function IdentityTitle({ title }: { title?: string | null }) {
  if (!title) return null;
  return <span className="identity-title">{title}</span>;
}

export function AvatarFrame({ profile, size = "medium", className = "" }: { profile: Pick<PublicProfile, "display_name" | "avatar_url" | "nameplate_style">; size?: "small" | "medium" | "large"; className?: string }) {
  const fallback = (profile.display_name || "研").trim().slice(0, 1);
  return (
    <span className={`identity-avatar-frame ${className}`.trim()} data-nameplate={normalizedStyle(profile.nameplate_style)} data-size={size}>
      {profile.avatar_url ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={profile.avatar_url} alt={`${profile.display_name}的头像`} />
      ) : <span aria-hidden>{fallback}</span>}
    </span>
  );
}
