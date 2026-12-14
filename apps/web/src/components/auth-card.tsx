import type { ReactNode } from "react";
import styles from "./auth-card.module.css";

export function AuthCard({ title, description, children, footer }: {
  title: string;
  description: string;
  children: ReactNode;
  footer?: ReactNode;
}) {
  return (
    <main className={styles.page}>
      <section className={styles.panel} aria-labelledby="account-title">
        <header className={styles.intro}>
          <h1 id="account-title" className="type-editorial text-title">{title}</h1>
          <p>{description}</p>
        </header>
        <div className={styles.form}>
          {children}
          {footer ? <footer>{footer}</footer> : null}
        </div>
      </section>
    </main>
  );
}
