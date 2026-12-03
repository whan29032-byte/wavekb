"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { ReadingPriorityLink as Link } from "@/components/reading-priority-link";
import { useRouter } from "next/navigation";
import { SignOut, UserCircle } from "@phosphor-icons/react";
import type { User } from "@supabase/supabase-js";
import type { PublicProfile } from "@wavekb/domain";
import { Button } from "@wavekb/ui";
import { createClient } from "@/lib/supabase/client";
import { Nameplate } from "@/components/nameplate";
import { subscribeIdentityChanges } from "@/lib/member/identity-events";
import { loadPublicIdentities } from "@/lib/member/public-identities";
import { personalCenterPath } from "@/lib/member/personal-center-path";
import styles from "./site-header.module.css";

export function MobileAccountMenu({ profilePath, nameplate, pending = false, errorDescriptionId, onSignOut }: {
  profilePath: string;
  nameplate?: ReactNode;
  pending?: boolean;
  errorDescriptionId?: string;
  onSignOut: () => void;
}) {
  const menu = useRef<HTMLDetailsElement>(null);

  useEffect(() => {
    function dismissOutsidePress(event: PointerEvent) {
      const disclosure = menu.current;
      if (disclosure?.open && !event.composedPath().includes(disclosure)) disclosure.open = false;
    }

    document.addEventListener("pointerdown", dismissOutsidePress);
    return () => document.removeEventListener("pointerdown", dismissOutsidePress);
  }, []);

  return (
    <details
      ref={menu}
      className="lg:hidden"
      onBlur={(event) => {
        // WebKit may report no next focus when pressing a link. Outside presses are handled separately.
        if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) event.currentTarget.open = false;
      }}
      onKeyDown={(event) => {
        const disclosure = event.currentTarget;
        if (event.key !== "Escape" || !disclosure.open) return;
        event.preventDefault();
        event.stopPropagation();
        disclosure.open = false;
        disclosure.querySelector("summary")?.focus();
      }}
    >
      <summary className={`${styles.accountTrigger} grid cursor-pointer list-none place-items-center rounded-control text-muted-foreground hover:bg-surface-subtle hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring`} aria-label="账户菜单">
        <UserCircle aria-hidden size={20} />
      </summary>
      <nav className={`${styles.accountPanel} grid gap-1 rounded-card border border-border bg-popover p-2 shadow-[var(--shadow-floating)]`} aria-label="账户导航">
        <Button asChild variant="ghost" className="flex-wrap justify-start gap-2 whitespace-normal px-3 text-left text-foreground hover:bg-surface-subtle">
          <Link href={profilePath} tabIndex={0}><UserCircle aria-hidden size={18} className="shrink-0" /><span>个人中心</span>{nameplate}</Link>
        </Button>
        <Button type="button" variant="ghost" className="justify-start gap-2 whitespace-normal px-3 text-left text-destructive hover:bg-destructive-surface hover:text-destructive" onClick={onSignOut} disabled={pending} aria-describedby={errorDescriptionId}>
          <SignOut aria-hidden size={18} className="shrink-0" /><span>{pending ? "正在退出" : "退出登录"}</span>
        </Button>
      </nav>
    </details>
  );
}

export function AccountNavigation() {
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<PublicProfile | null>(null);
  const [sessionLoading, setSessionLoading] = useState(true);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    let currentUser: User | null = null;
    let revision = 0;
    let receivedAuthEvent = false;
    async function applyUser(nextUser: User | null) {
      if (!active) return;
      const request = ++revision;
      if (currentUser?.id !== nextUser?.id) setProfile(null);
      currentUser = nextUser;
      setUser(nextUser);
      setSessionLoading(false);
      if (!nextUser) {
        setProfile(null);
        return;
      }
      try {
        const profiles = await loadPublicIdentities(createClient(), [nextUser.id]);
        if (active && request === revision) setProfile(profiles[0] ?? null);
      } catch {
        // Retain this account's last verified identity during transient outages.
        // Account changes already clear it above; a rejected read cannot leak it.
      }
    }
    try {
      const client = createClient();
      void client.auth.getSession().then(({ data }) => {
        // The startup snapshot can finish after a newer sign-in/sign-out event.
        if (!receivedAuthEvent) void applyUser(data.session?.user ?? null);
      }).catch(() => {
        if (active && !receivedAuthEvent) setSessionLoading(false);
      });
      const { data } = client.auth.onAuthStateChange((_event, session) => {
        receivedAuthEvent = true;
        queueMicrotask(() => void applyUser(session?.user ?? null));
      });
      const stopIdentity = subscribeIdentityChanges((actorId) => {
        if (currentUser?.id === actorId) void applyUser(currentUser);
      });
      return () => {
        active = false;
        stopIdentity();
        data.subscription.unsubscribe();
      };
    } catch {
      queueMicrotask(() => { if (active) setSessionLoading(false); });
      return () => {
        active = false;
      };
    }
  }, []);

  async function signOut() {
    setPending(true);
    setError("");
    try {
      const result = await createClient().auth.signOut();
      if (result.error) throw result.error;
      setUser(null);
      router.replace("/");
      router.refresh();
    } catch {
      setError("退出失败，请重试。");
    } finally {
      setPending(false);
    }
  }

  if (sessionLoading) {
    return <span role="status" aria-label="正在加载账号" className="flex min-h-11 w-11 shrink-0 items-center justify-center text-muted-foreground"><UserCircle aria-hidden size={18} weight="duotone" /><span className="sr-only">正在加载账号…</span></span>;
  }

  if (!user) {
    return (
      <Link href="/login" className="flex min-h-11 shrink-0 items-center gap-1 whitespace-nowrap rounded-[var(--radius-control)] px-2 py-2 text-muted-foreground transition-colors hover:bg-surface-subtle hover:text-foreground sm:gap-2 sm:px-3">
        <UserCircle aria-hidden size={18} weight="duotone" />登录
      </Link>
    );
  }

  const profilePath = personalCenterPath(user.id, profile);
  const nameplate = profile?.public_uid ? <Nameplate uid={profile.public_uid} style={profile.nameplate_style} compact /> : null;
  const errorDescriptionId = error ? "sign-out-error" : undefined;
  return (
    <div className="flex items-center">
      <MobileAccountMenu profilePath={profilePath} nameplate={nameplate} pending={pending} errorDescriptionId={errorDescriptionId} onSignOut={signOut} />
      <span className="hidden items-center gap-1 lg:flex">
        <Button asChild variant="ghost" size="small"><Link href={profilePath}><UserCircle aria-hidden size={18} /><span>个人中心</span>{nameplate}</Link></Button>
        <Button type="button" variant="ghost" size="small" onClick={signOut} disabled={pending} aria-describedby={errorDescriptionId}><SignOut aria-hidden size={18} /><span>{pending ? "正在退出" : "退出登录"}</span></Button>
      </span>
      {error ? <span id="sign-out-error" role="alert" className="sr-only">{error}</span> : null}
    </div>
  );
}
