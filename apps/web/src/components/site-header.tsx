"use client";

import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { AcademyBrand } from "@/components/academy-brand";
import { AccountNavigation } from "@/components/account-navigation";
import { AppearanceSettings } from "@/components/appearance-settings";
import { useMediaQuery } from "./use-media-query";
import { SiteGlyph } from "@/components/home-glyph";
import { HomeSearchDialog, HomeSearchLink } from "@/components/home-search";
import { LandingNavigation } from "@/components/landing-navigation";
import { MobileNavigation } from "@/components/mobile-navigation";
import { SiteNavigation } from "@/components/site-navigation";
import styles from "./site-header.module.css";

export function SiteHeader({ accountNavigation = <AccountNavigation /> }: { accountNavigation?: ReactNode } = {}) {
  const pathname = usePathname() ?? "";
  const desktop = useMediaQuery("(min-width: 64rem)");
  if (pathname === "/") {
    return (
      <header className={`academy-site-header ${styles.landingHeader}`} data-academy-chrome="landing">
        <AcademyBrand />
        <LandingNavigation account={accountNavigation}>
          <AppearanceSettings />
        </LandingNavigation>
      </header>
    );
  }

  return (
    <header className="academy-site-header" data-academy-chrome="top">
      <AcademyBrand />
      <div className="academy-site-header__navigation">
        <SiteNavigation />
      </div>
      <div className="academy-site-header__controls">
        {pathname === "/knowledge/books" ? <a href="#book-catalog" className="academy-site-header__directory" aria-label="浏览图书目录">目录</a> : null}
        {pathname !== "/knowledge" && (
          <div className={styles.search}>
            <HomeSearchLink><SiteGlyph kind="search" size={18} /><span>搜索知识库</span></HomeSearchLink>
            {desktop && <HomeSearchDialog key={pathname} />}
          </div>
        )}
        <MobileNavigation />
        <AppearanceSettings />
        {accountNavigation}
      </div>
    </header>
  );
}
