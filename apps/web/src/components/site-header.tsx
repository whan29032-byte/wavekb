import { AcademyBrand } from "@/components/academy-brand";
import { AccountNavigation } from "@/components/account-navigation";
import { AppearanceSettings } from "@/components/appearance-settings";
import { MobileNavigation } from "@/components/mobile-navigation";
import { SiteNavigation } from "@/components/site-navigation";

export function SiteHeader() {
  return (
    <>
      <aside className="academy-site-rail">
        <AcademyBrand priority />
        <SiteNavigation />
        <div className="academy-site-rail__controls">
          <AppearanceSettings />
          <AccountNavigation />
        </div>
      </aside>
      <header className="academy-mobile-header">
        <AcademyBrand compact priority />
        <div className="ml-auto flex items-center gap-1">
          <MobileNavigation />
          <AppearanceSettings />
          <AccountNavigation />
        </div>
      </header>
    </>
  );
}
