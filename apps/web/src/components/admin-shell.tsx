import Link from "next/link";
import { Button } from "@wavekb/ui";
import { AdminNavigation } from "./admin-navigation";
import { AppearanceSettings } from "./appearance-settings";
import "./admin-shell.css";

// The admin layout mounts this shell only after getAdminActor verifies the server session.
export function AdminShell({actorName,children}:{actorName:string;children:React.ReactNode}) {
  return <div data-academy-admin-shell="authorized" className="academy-admin-shell">
    <a className="skip-link" href="#academy-admin-content">跳到后台内容</a>
    <header className="border-b border-border bg-surface lg:sticky lg:top-0 lg:z-10">
      <div className="mx-auto flex min-h-16 max-w-[100rem] flex-wrap items-center justify-between gap-2 px-4 py-2 lg:px-6">
        <span className="font-semibold">学园都市管理后台</span>
        <div className="flex items-center gap-2">
          <Button asChild variant="secondary"><Link href="/">返回网站</Link></Button>
          <AppearanceSettings/>
        </div>
      </div>
    </header>
    <div className="academy-admin-shell__workspace mx-auto grid min-w-0 max-w-[100rem] lg:grid-cols-[15rem_minmax(0,1fr)]">
      <AdminNavigation actorName={actorName}/>
      <div id="academy-admin-content" tabIndex={-1} className="min-w-0">{children}</div>
    </div>
  </div>;
}
