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
    <header className={cn("flex min-w-0 flex-wrap items-end justify-between gap-x-6 gap-y-3 border-b border-border pb-5 md:pb-6", className)}>
      <div className="grid min-w-0 flex-[1_1_22rem] gap-2">
        {eyebrow || icon ? (
          <div className="flex items-center gap-2 [overflow-wrap:anywhere] [&>svg]:shrink-0">
            {icon}
            {eyebrow ? <span className="eyebrow">{eyebrow}</span> : null}
          </div>
        ) : null}
        <h1 className="type-editorial text-title text-balance [overflow-wrap:anywhere]">{title}</h1>
        {description ? <p className="max-w-[70ch] text-sm leading-relaxed text-muted-foreground [overflow-wrap:anywhere] md:text-base">{description}</p> : null}
      </div>
      {actions ? <div className="flex min-w-0 flex-wrap items-center gap-2 md:justify-end">{actions}</div> : null}
    </header>
  );
}
