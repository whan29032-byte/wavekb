import type { ReactNode } from "react";
import { SiteHeader } from "./site-header";
import { SiteFooter } from "./site-footer";

export function AcademyStoryFrame({ children, accountNavigation }: { children: ReactNode; accountNavigation?: ReactNode }) {
  return <>
    <a href="#academy-story-main" className="skip-link" tabIndex={0}>跳到主要内容</a>
    <SiteHeader accountNavigation={accountNavigation} />
    <main id="academy-story-main" className="academy-site-content">{children}</main>
    <SiteFooter />
  </>;
}
