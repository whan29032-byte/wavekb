import type { ReactNode } from "react";
import { cn } from "./cn";

export function PageHeader({ eyebrow, title, description, actions, icon, className }: {
  eyebrow?: ReactNode;
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  icon?: ReactNode;
  className?: string;
}) {
  return (
    <header className={cn("grid gap-4 border-b border-border pb-6 md:grid-cols-[minmax(0,1fr)_auto] md:items-end md:pb-8", className)}>
      <div className="grid min-w-0 gap-2">
        {eyebrow || icon ? (
          <div className="flex items-center gap-2 [overflow-wrap:anywhere] [&>svg]:shrink-0">
            {icon}
            {eyebrow ? <span className="eyebrow">{eyebrow}</span> : null}
          </div>
        ) : null}
        <h1 className="type-editorial text-title text-balance [overflow-wrap:anywhere]">{title}</h1>
        {description ? <p className="max-w-[70ch] text-sm leading-relaxed text-muted-foreground [overflow-wrap:anywhere] md:text-base">{description}</p> : null}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2 md:justify-end">{actions}</div> : null}
    </header>
  );
}
