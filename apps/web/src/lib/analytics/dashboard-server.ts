import "server-only";
import { requireAdminActor } from "@/lib/admin/auth";
import { createClient } from "@/lib/supabase/server";

type Traffic = { views: number; visitors: number };
type SessionGroup = { key: string; sessions: number };

export type AnalyticsOverview = {
  days: number;
  totals: Traffic & { sessions: number };
  trend: Array<Traffic & { date: string }>;
  areas: Array<Traffic & { key: string }>;
  sources: SessionGroup[];
  events: Array<SessionGroup & { count: number }>;
  funnel: SessionGroup[];
};

export async function getSiteAnalytics(days: 7 | 30 | 90): Promise<AnalyticsOverview> {
  if (!await requireAdminActor("/admin/analytics")) throw new Error("admin_required");
  const client = await createClient();
  const { data, error } = await client.rpc("get_site_analytics", { p_days: days });
  if (error || !data?.totals || !Array.isArray(data.trend)) throw new Error("analytics_unavailable");
  return data as AnalyticsOverview;
}
