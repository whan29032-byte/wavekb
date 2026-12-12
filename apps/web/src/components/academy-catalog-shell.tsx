import type { ReactNode } from "react";
import { SubscriptionShell } from "./subscription-shell";

export function AcademyCatalogShell({ section, signedIn = false, actions, children }: {
  section: "courses" | "mentors";
  signedIn?: boolean;
  actions?: ReactNode;
  children: ReactNode;
}) {
  return <SubscriptionShell section={section} signedIn={signedIn} actions={actions}>{children}</SubscriptionShell>;
}
