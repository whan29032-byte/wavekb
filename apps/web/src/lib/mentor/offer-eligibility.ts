import type { MentorOffer } from "@wavekb/domain";

export function isPurchasableMentorOffer(offer: Pick<MentorOffer, "active" | "currency">): boolean {
  return offer.active !== false && offer.currency === "USDT";
}

export type MentorAvailability = Record<string, "open" | "closed" | "unknown">;
