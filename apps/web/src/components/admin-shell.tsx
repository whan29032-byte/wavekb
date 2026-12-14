import Link from "next/link";
import { Button } from "@wavekb/ui";
import { AcademyBrand } from "./academy-brand";
import { AdminNavigation } from "./admin-navigation";
import { AppearanceSettings } from "./appearance-settings";
import "./admin-shell.css";

// The admin layout mounts this shell only after getAdminActor verifies the server session.
export function AdminShell({actorName,children}:{actorName:string;children:React.ReactNode}) {
  return <div data-academy-admin-shell="authorized" className="academy-admin-shell">
    <a className="skip-link" href="#academy-admin-content" tabIndex={0}>跳到后台内容</a>
    <header className="academy-admin-shell__header border-b border-border bg-surface">
      <div className="mx-auto flex min-h-16 max-w-[100rem] flex-wrap items-center justify-between gap-2 px-4 py-2 lg:px-6">
        <div className="flex min-w-0 flex-wrap items-center gap-x-4 gap-y-1">
          <AcademyBrand />
          <span className="border-s border-border ps-4 text-sm font-semibold text-muted-foreground">管理后台</span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button asChild variant="secondary"><Link href="/">返回网站</Link></Button>
          <AppearanceSettings/>
        </div>
      </div>
    </header>
    <div className="academy-admin-shell__workspace mx-auto grid min-w-0 max-w-[100rem]">
      <AdminNavigation actorName={actorName}/>
      <div id="academy-admin-content" tabIndex={-1} className="min-w-0">{children}</div>
    </div>
  </div>;
}
