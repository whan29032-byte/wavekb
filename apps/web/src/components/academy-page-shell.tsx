import type { ReactNode } from "react";

export function AcademyPageShell({
  eyebrow,
  title,
  description,
  actions,
  children,
  paymentRail,
  footerRail,
  followingContent,
  variant = "display",
  className,
}: {
  eyebrow?: ReactNode;
  title?: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
  paymentRail?: ReactNode;
  footerRail?: ReactNode;
  followingContent?: ReactNode;
  variant?: "display" | "reading" | "operations";
  className?: string;
}) {
  return (
    <section className={["academy-page-shell", className].filter(Boolean).join(" ")} data-academy-variant={variant}>
      {variant === "display" ? <div aria-hidden className="academy-page-shell__landscape" /> : null}
      <div className="academy-page-shell__main">
        {title != null ? <header className="academy-page-shell__header">
          <div className="academy-page-shell__heading">
            {eyebrow ? <p className="academy-page-shell__eyebrow">{eyebrow}</p> : null}
            <h1>{title}</h1>
            {description ? <p className="academy-page-shell__description">{description}</p> : null}
          </div>
          {actions ? <div className="academy-page-shell__actions">{actions}</div> : null}
        </header> : null}
        <div className="academy-page-shell__content">{children}</div>
        {paymentRail ? <section aria-label="支付方式" className="academy-page-shell__rail">{paymentRail}</section> : null}
        {footerRail ? <footer className="academy-page-shell__footer">{footerRail}</footer> : null}
        {followingContent}
      </div>
    </section>
  );
}
