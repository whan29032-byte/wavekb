import type { ReactNode } from "react";
import "./academy-landing.css";

export function AcademyPageShell({
  eyebrow,
  title,
  description,
  children,
  footerRail,
  className,
}: {
  eyebrow: string;
  title: string;
  description: ReactNode;
  children: ReactNode;
  footerRail?: ReactNode;
  className?: string;
}) {
  return (
    <main className={["academy-page-shell", className].filter(Boolean).join(" ")}>
      <div className="academy-page-shell__main">
        <header className="academy-page-shell__header">
          <p className="academy-page-shell__eyebrow">{eyebrow}</p>
          <h1>{title}</h1>
          <p className="academy-page-shell__description">{description}</p>
        </header>
        <div className="academy-page-shell__content">{children}</div>
        {footerRail ? <footer className="academy-page-shell__footer">{footerRail}</footer> : null}
      </div>
    </main>
  );
}
