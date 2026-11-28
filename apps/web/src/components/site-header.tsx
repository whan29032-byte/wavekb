"use client";

import { usePathname } from "next/navigation";
import { AcademyBrand } from "@/components/academy-brand";
import { isAcademyCourseWorkspace } from "@/components/academy-navigation";
import { AccountNavigation } from "@/components/account-navigation";
import { AppearanceSettings } from "@/components/appearance-settings";
import { MobileNavigation } from "@/components/mobile-navigation";
import { SiteNavigation } from "@/components/site-navigation";

export function SiteHeader() {
  const courseWorkspace = isAcademyCourseWorkspace(usePathname() ?? "");
  return (
    <header className="academy-site-header" data-academy-chrome={courseWorkspace ? "courses" : "top"}>
      <AcademyBrand priority className="academy-site-header__brand" />
      <div className="academy-site-header__navigation">
        <SiteNavigation />
      </div>
      <div className="academy-site-header__controls">
        <MobileNavigation />
        <AppearanceSettings />
        <AccountNavigation />
      </div>
    </header>
  );
}
