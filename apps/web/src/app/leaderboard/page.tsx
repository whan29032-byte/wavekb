import type { Metadata } from "next";
import { ExchangeConnectionPanel } from "@/components/exchange-connection";
import { TradingRankings } from "@/components/trading/rankings";
import { getOptionalActiveMember } from "@/lib/auth/dal";
import { listTradingLeaderboard } from "@/lib/trading/server-repository";
import { publicPageMetadata } from "@/lib/public-page-metadata";

export const metadata: Metadata = publicPageMetadata("leaderboard");

export default async function TradingLeaderboardPage() {
  const [actor, entries] = await Promise.all([
    getOptionalActiveMember(),
    listTradingLeaderboard().catch(() => null),
  ]);
  // Only the public fields cross the client boundary. Never send the internal user ID.
  const rows = entries?.map(entry => ({
    rank_no: entry.rank_no, public_uid: entry.public_uid, display_name: entry.display_name,
    avatar_url: entry.avatar_url, nameplate_style: entry.nameplate_style, return_rate: entry.return_rate,
    current_equity_usdt: entry.current_equity_usdt, cumulative_profit_usdt: entry.cumulative_profit_usdt,
    tracking_started_at: entry.tracking_started_at, last_synced_at: entry.last_synced_at,
  })) ?? null;

  return <TradingRankings rows={rows} viewerUid={actor?.publicUid}
    accountPanel={actor ? <ExchangeConnectionPanel actorId={actor.id} /> : null} />;
}
