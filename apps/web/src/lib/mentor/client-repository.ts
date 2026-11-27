import type { SupabaseClient } from "@supabase/supabase-js";
import type { MentorOffer, MentorPaymentMethod } from "@wavekb/domain";

export type MentorOfferInput = {
  id?: string;
  mentorId: string;
  name: string;
  description: string;
  imageUrl?: string | null;
  price: number;
  durationDays: number;
  weeklyQuestions: number;
  active: boolean;
  sortOrder?: number;
};

export type MentorPaymentMethodInput = {
  id?: string;
  mentorId: string;
  kind: MentorPaymentMethod["kind"];
  label: string;
  accountName: string;
  accountValue: string;
  network: string;
  instructions: string;
  active: boolean;
  sortOrder?: number;
};

export class MentorCheckoutError extends Error {
  constructor(message: string, public readonly definite: boolean) { super(message); }
}

export type MentorOfferQuote = { price_cents: number; currency: string; duration_days: number; weekly_questions: number };
export type MembershipMentorQuote = MentorOfferQuote & { base_price_cents: number; discount_bps: number };

export async function getMyMentorOfferQuote(client: SupabaseClient, actorId: string, offerId: string): Promise<MembershipMentorQuote> {
  const auth = await client.auth.getUser();
  if (auth.error || auth.data.user?.id !== actorId) throw new Error("authentication_required");
  const result = await client.rpc("get_my_mentor_offer_quote", { p_actor_id: actorId, p_offer_id: offerId });
  if (result.error) throw result.error;
  const current = await client.auth.getUser();
  if (current.error || current.data.user?.id !== actorId) throw new Error("authentication_required");
  const value = result.data as MembershipMentorQuote | null;
  if (!value || !Number.isSafeInteger(value.price_cents) || value.price_cents <= 0
    || !Number.isSafeInteger(value.base_price_cents) || value.base_price_cents < value.price_cents
    || !Number.isInteger(value.discount_bps) || value.discount_bps < 0 || value.discount_bps > 10000
    || typeof value.currency !== "string" || !/^[A-Z]{3,10}$/.test(value.currency)
    || !Number.isInteger(value.duration_days) || value.duration_days < 1 || value.duration_days > 366
    || !Number.isInteger(value.weekly_questions) || value.weekly_questions < 1 || value.weekly_questions > 100) throw new Error("offer_quote_unavailable");
  return value;
}

export function isDefiniteMentorCheckoutFailure(error: unknown): boolean {
  if (error instanceof MentorCheckoutError) return error.definite;
  const message = error instanceof Error ? error.message : String((error as { message?: string })?.message || "");
  return /^(authentication_required|account_ineligible|offer_unavailable|offer_changed|offer_quote_required|mentor_discount_free_checkout_unsupported|mentor_unavailable|mentor_self_purchase|payment_method_unavailable|payment_method_required|order_payment_route_invalid|mentor_access_active|checkout_pending_exists|request_conflict|request_id_required|order_access_denied|order_not_pending|order_not_cancellable|unpaid_confirmation_required)$/.test(message);
}

function checkoutFailure(error: { message: string; code?: string }) {
  // Business rejections and SQL constraint failures are rolled back atomically.
  // A network/unknown response keeps the stable request ID for safe retries.
  return new MentorCheckoutError(error.message, isDefiniteMentorCheckoutFailure(error) || error.code === "P0001" || Boolean(error.code?.startsWith("23")));
}

export async function submitManualMentorPayment(
  client: SupabaseClient,
  value: { offerId: string; paymentMethodId: string; buyerNote: string; requestId: string; expectedQuote: MentorOfferQuote },
) {
  const result = await client.rpc("submit_manual_mentor_payment", {
    p_offer_id: value.offerId, p_payment_method_id: value.paymentMethodId,
    p_buyer_note: String(value.buyerNote || "").trim().slice(0, 1000), p_request_id: value.requestId, p_expected_quote: value.expectedQuote,
  });
  if (result.error) throw checkoutFailure(result.error);
  const receipt = result.data as { order_id?: unknown; claim_id?: unknown } | null;
  if (typeof receipt?.order_id !== "string" || typeof receipt.claim_id !== "string") throw new MentorCheckoutError("付款声明回执不完整，请用原请求重试核对。", false);
  return { orderId: receipt.order_id, claimId: receipt.claim_id };
}

export async function resumeManualMentorPayment(client: SupabaseClient, orderId: string, buyerNote: string) {
  const result = await client.rpc("submit_mentor_payment_claim", { p_order_id: orderId, p_buyer_note: String(buyerNote || "").trim().slice(0, 1000) });
  if (result.error) throw checkoutFailure(result.error);
  return String(result.data);
}

export async function cancelUnsubmittedMentorOrder(client: SupabaseClient, orderId: string, confirmUnpaid: boolean) {
  const result = await client.rpc("cancel_unsubmitted_mentor_order", { p_order_id: orderId, p_confirm_unpaid: confirmUnpaid });
  if (result.error) throw checkoutFailure(result.error);
  return String(result.data);
}

export async function sendMentorMessage(client: SupabaseClient, threadId: string, body: string) {
  const result = await client.rpc("send_mentor_message", { p_thread_id: threadId, p_body: body });
  if (result.error) throw result.error;
  return Number(result.data);
}

export async function requestMentorServiceCompletion(client: SupabaseClient, threadId: string, note: string) {
  const result = await client.rpc("request_mentor_service_completion", { p_thread_id: threadId, p_note: String(note || "").trim().slice(0, 1000) });
  if (result.error) throw result.error;
  return result.data as { entitlement_id: string; status: "completion_requested" };
}

export async function respondMentorServiceCompletion(client: SupabaseClient, threadId: string, confirm: boolean, note: string) {
  const result = await client.rpc("respond_mentor_service_completion", { p_thread_id: threadId, p_confirm: confirm, p_note: String(note || "").trim().slice(0, 1000) });
  if (result.error) throw result.error;
  return result.data as { entitlement_id: string; status: "completed" | "disputed" };
}

export async function reviewMentorPaymentClaim(client: SupabaseClient, claimId: string, confirm: boolean) {
  const result = await client.rpc("review_mentor_payment_claim", { p_claim_id: claimId, p_confirm: confirm });
  if (result.error) throw result.error;
  return result.data ? String(result.data) : null;
}

export async function saveMentorOffer(client: SupabaseClient, value: MentorOfferInput): Promise<MentorOffer> {
  const name = String(value.name || "").trim();
  const description = String(value.description || "").trim();
  const price = Number(value.price);
  const durationDays = Number(value.durationDays);
  const weeklyQuestions = Number(value.weeklyQuestions);
  if (name.length < 2 || name.length > 80) throw new Error("服务名称需要 2-80 个字符。");
  if (!Number.isFinite(price) || price < 0) throw new Error("请输入有效的 USDT 价格。");
  if (!Number.isInteger(durationDays) || durationDays < 1 || durationDays > 366) throw new Error("服务周期需要 1-366 天。");
  if (!Number.isInteger(weeklyQuestions) || weeklyQuestions < 1 || weeklyQuestions > 100) throw new Error("每周提问次数需要 1-100 次。");
  const row = {
    ...(value.id ? { id: value.id } : {}),
    mentor_id: value.mentorId,
    name,
    description,
    ...(value.imageUrl !== undefined ? { image_url: value.imageUrl } : {}),
    price_cents: Math.round(price * 100),
    currency: "USDT",
    duration_days: durationDays,
    weekly_questions: weeklyQuestions,
    active: value.active,
    sort_order: value.sortOrder ?? 100,
    updated_at: new Date().toISOString(),
  };
  const result = await client.from("mentor_offers").upsert(row).select("*").single();
  if (result.error) throw result.error;
  return result.data as MentorOffer;
}

export async function saveMentorPaymentMethod(client: SupabaseClient, value: MentorPaymentMethodInput): Promise<MentorPaymentMethod> {
  const label = String(value.label || "").trim();
  const accountValue = String(value.accountValue || "").trim();
  if (label.length < 2 || label.length > 60) throw new Error("收款方式名称需要 2-60 个字符。");
  if (accountValue.length < 2 || accountValue.length > 240) throw new Error("收款账号需要 2-240 个字符。");
  const row = {
    ...(value.id ? { id: value.id } : {}),
    mentor_id: value.mentorId,
    kind: value.kind,
    label,
    account_name: String(value.accountName || "").trim(),
    account_value: accountValue,
    network: String(value.network || "").trim(),
    instructions: String(value.instructions || "").trim(),
    active: value.active,
    sort_order: Number(value.sortOrder || 100),
    updated_at: new Date().toISOString(),
  };
  const result = await client.from("mentor_payment_methods").upsert(row).select("*").single();
  if (result.error) throw result.error;
  return result.data as MentorPaymentMethod;
}
