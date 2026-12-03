"use client";

import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { AcademyBrand } from "@/components/academy-brand";
import { isAcademyCourseWorkspace } from "@/components/academy-navigation";
import { AccountNavigation } from "@/components/account-navigation";
import { AppearanceSettings } from "@/components/appearance-settings";
import { LandingNavigation } from "@/components/landing-navigation";
import { MobileNavigation } from "@/components/mobile-navigation";
import { SiteNavigation } from "@/components/site-navigation";
import styles from "./site-header.module.css";

export function SiteHeader({ accountNavigation = <AccountNavigation /> }: { accountNavigation?: ReactNode } = {}) {
  const pathname = usePathname() ?? "";
  if (pathname === "/") {
    return (
      <header className={`academy-site-header ${styles.landingHeader}`} data-academy-chrome="landing">
        <AcademyBrand />
        <LandingNavigation>
          <AppearanceSettings />
          {accountNavigation}
        </LandingNavigation>
      </header>
    );
  }

  const courseWorkspace = isAcademyCourseWorkspace(pathname);
  return (
    <header className="academy-site-header" data-academy-chrome={courseWorkspace ? "courses" : "top"}>
      <AcademyBrand />
      <div className="academy-site-header__navigation">
        <SiteNavigation />
      </div>
      <div className="academy-site-header__controls">
        {pathname === "/knowledge/books" ? <a href="#book-catalog" className="academy-site-header__directory" aria-label="浏览图书目录">目录</a> : null}
        <MobileNavigation />
        <AppearanceSettings />
        {accountNavigation}
      </div>
    </header>
  );
}
