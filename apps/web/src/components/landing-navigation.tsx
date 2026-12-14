"use client";

import { useId, useRef, useState, type ReactNode } from "react";
import { ArrowRight, List, MagnifyingGlass, X } from "@phosphor-icons/react";
import { PUBLIC_ACADEMY_NAVIGATION } from "./academy-navigation";
import { HomeSearchLink } from "./home-search";
import { useMediaQuery } from "./use-media-query";
import { ReadingPriorityLink as Link } from "./reading-priority-link";
import styles from "./site-header.module.css";

const secondaryLinks = [
  { href: "/tutoring", label: "我的辅导" },
  { href: "/research", label: "机构研报" },
  { href: "/terms", label: "服务条款" },
  { href: "/privacy", label: "隐私政策" },
] as const;

export function LandingNavigation({ children, account }: { children: ReactNode; account: ReactNode }) {
  const desktop = useMediaQuery("(min-width: 960px)");
  const dialog = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const links = useRef<HTMLElement>(null);
  const [open, setOpen] = useState(false);
  const id = useId();

  function openMenu() {
    if (!dialog.current || dialog.current.open) return;
    dialog.current.showModal();
    setOpen(true);
    links.current?.querySelector("a")?.focus({ preventScroll: true });
  }

  function closeMenu() {
    dialog.current?.close();
  }

  return (
    <>
      <nav className={styles.landingLinks} aria-label="首页快捷导航">
        {PUBLIC_ACADEMY_NAVIGATION.map(({ href, label, section }) => (
          <Link key={href} prefetch={false} href={href} data-analytics-event={section === "community" ? "community_open" : undefined}>{label}</Link>
        ))}
      </nav>
      <div className={styles.shortcuts}>
        <HomeSearchLink><MagnifyingGlass aria-hidden size={19} />搜索<kbd aria-hidden>⌘ K</kbd></HomeSearchLink>
        <Link href="/tutoring" prefetch={false}>我的辅导</Link>
        <div className={styles.account}>{desktop && account}</div>
      </div>
      <a className={styles.mobileCommunity} href="#home-community">社区</a>
      <button
        ref={trigger}
        type="button"
        className={styles.menuButton}
        aria-label="展开主导航"
        aria-controls={id}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={openMenu}
      >
        <span>菜单</span><List aria-hidden size={20} />
      </button>
      <dialog
        id={id}
        ref={dialog}
        className={styles.landingDialog}
        aria-label="网站导航"
        onClose={() => {
          setOpen(false);
          trigger.current?.focus({ preventScroll: true });
        }}
      >
        <button type="button" className={`${styles.menuButton} ${styles.menuClose}`} aria-label="关闭主导航" onClick={closeMenu}>
          <X aria-hidden size={22} />
        </button>
        <div className={styles.menuNavigation}>
          <nav ref={links} aria-label="主导航">
            <ul className={styles.menuLinks}>
              {PUBLIC_ACADEMY_NAVIGATION.map(({ href, label, section }) => (
                <li key={href}>
                  <Link href={href} prefetch={false} aria-label={label} tabIndex={0} data-analytics-event={section === "community" ? "community_open" : undefined} onClick={closeMenu}>
                    <ArrowRight aria-hidden="true" weight="bold" />
                    {label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
          <ul className={styles.menuLinks}>
            {secondaryLinks.map(({ href, label }) => (
              <li key={href}>
                <Link href={href} prefetch={false} aria-label={label} tabIndex={0} onClick={closeMenu}>
                  <ArrowRight aria-hidden="true" weight="bold" />
                  {label}
                </Link>
              </li>
            ))}
          </ul>
        </div>
        <div className={styles.menuFooter}>
          <a href="mailto:whan29032@gmail.com" className={styles.menuContact}>联系网站</a>
          <div className={styles.menuUtilities}>{children}{!desktop && account}</div>
        </div>
      </dialog>
    </>
  );
}
