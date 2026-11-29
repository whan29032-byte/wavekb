import { AcademyBrand } from "@/components/academy-brand";
import { AccountNavigation } from "@/components/account-navigation";
import { AppearanceSettings } from "@/components/appearance-settings";
import { MobileNavigation } from "@/components/mobile-navigation";
import { SiteNavigation } from "@/components/site-navigation";

export function SiteHeader() {
  return (
    <header className="academy-site-header sticky top-0 z-20 border-b border-border/80">
      <div className="mx-auto flex h-16 max-w-7xl items-center gap-1 px-2 min-[360px]:gap-3 min-[360px]:px-4 md:px-6">
        <AcademyBrand />
        <div className="ml-auto flex items-center gap-1">
          <MobileNavigation />
          <SiteNavigation />
          <span aria-hidden className="mx-1 hidden h-6 w-px bg-border lg:block" />
          <AppearanceSettings />
          <AccountNavigation />
        </div>
      </div>
    </header>
  );
}
