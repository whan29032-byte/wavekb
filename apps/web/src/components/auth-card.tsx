import type { ReactNode } from "react";

export function AuthCard({ title, description, children, footer }: {
  title: string;
  description: string;
  children: ReactNode;
  footer?: ReactNode;
}) {
  return (
    <main className="grid min-h-[calc(100svh-var(--site-header-height))] justify-items-center bg-background px-4 py-8 sm:py-14 lg:py-20">
      <section className="grid w-full max-w-lg self-start gap-8 rounded-panel border border-border bg-surface p-5 sm:p-9">
        <header className="grid gap-3">
          <h1 className="type-editorial text-title [overflow-wrap:anywhere]">{title}</h1>
          <p className="text-base leading-7 text-muted-foreground">{description}</p>
        </header>
        {children}
        {footer ? (
          <footer className="flex flex-wrap justify-center gap-x-6 border-t border-border-subtle pt-3 text-sm text-muted-foreground [&_a]:inline-flex [&_a]:min-h-11 [&_a]:items-center">
            {footer}
          </footer>
        ) : null}
      </section>
    </main>
  );
}
