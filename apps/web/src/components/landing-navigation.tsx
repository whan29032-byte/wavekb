"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { ArrowRight } from "@phosphor-icons/react";
import { PUBLIC_ACADEMY_NAVIGATION } from "./academy-navigation";
import { HomeGlyphBadge } from "./home-glyph";
import { ReadingPriorityLink as Link } from "./reading-priority-link";
import styles from "./site-header.module.css";

const landingLabels = { knowledge: "LIBRARY", community: "COMMUNITY", tools: "TOOLS", subscribe: "SUBSCRIBE" } as const;
const secondaryLinks = [
  { href: "/research", label: "机构研报", display: "RESEARCH" },
  { href: "/terms", label: "服务条款", display: "TERMS OF USE" },
  { href: "/privacy", label: "隐私政策", display: "PRIVACY POLICY" },
] as const;

export function LandingNavigation({ children }: { children: ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const links = useRef<HTMLElement>(null);
  const [open, setOpen] = useState(false);
  const [scene, setScene] = useState<string>();
  const id = useId();

  useEffect(() => {
    let frame = 0;
    function updateScene() {
      frame = 0;
      const menu = trigger.current?.getBoundingClientRect();
      if (!menu) return;
      const underMenu = document.elementFromPoint(1, menu.top + menu.height / 2)?.closest<HTMLElement>("[data-nyatwa-scene]");
      setScene(underMenu?.dataset.nyatwaScene);
    }
    function scheduleUpdate() {
      if (!frame) frame = window.requestAnimationFrame(updateScene);
    }
    scheduleUpdate();
    window.addEventListener("scroll", scheduleUpdate, { passive: true });
    window.addEventListener("resize", scheduleUpdate);
    return () => {
      window.cancelAnimationFrame(frame);
      window.removeEventListener("scroll", scheduleUpdate);
      window.removeEventListener("resize", scheduleUpdate);
    };
  }, []);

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
          <Link key={href} prefetch={false} href={section === "community" ? "#home-community" : href}>{label}</Link>
        ))}
      </nav>
      <button
        ref={trigger}
        type="button"
        className={styles.menuButton}
        data-scene={scene}
        aria-label="展开主导航"
        aria-controls={id}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={openMenu}
      >
        <span className={styles.menuGlyph} aria-hidden="true" />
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
          <span className={styles.menuGlyph} aria-hidden="true" />
        </button>
        <div className={styles.menuContent}>
          <div className={styles.menuNavigation}>
            <nav ref={links} aria-label="主导航">
              <ul className={styles.menuLinks}>
                {PUBLIC_ACADEMY_NAVIGATION.map(({ href, label, section }) => (
                  <li key={href}>
                    <Link href={href} prefetch={false} aria-label={label} tabIndex={0} data-analytics-event={section === "community" ? "community_open" : undefined} onClick={closeMenu}>
                      <ArrowRight aria-hidden="true" weight="bold" />
                      <span lang="en">{landingLabels[section]}</span><small aria-hidden="true">{label}</small>
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
            <ul className={styles.menuLinks}>
              {secondaryLinks.map(({ href, label, display }) => (
                <li key={href}>
                  <Link href={href} prefetch={false} aria-label={label} tabIndex={0} onClick={closeMenu}>
                    <ArrowRight aria-hidden="true" weight="bold" />
                    <span lang="en">{display}</span><small aria-hidden="true">{label}</small>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
          <div className={styles.menuArt} aria-hidden="true">
            <HomeGlyphBadge kind="discussion" className={styles.menuDiscussion} />
            <HomeGlyphBadge kind="analysis" className={styles.menuChart} />
            <HomeGlyphBadge kind="library" className={styles.menuLibrary} />
          </div>
          <div className={styles.menuFooter}>
            <a href="mailto:whan29032@gmail.com" className={styles.menuContact} aria-label="联系网站" lang="en">GET IN TOUCH</a>
            <div className={styles.menuUtilities}>{children}</div>
          </div>
        </div>
      </dialog>
    </>
  );
}
