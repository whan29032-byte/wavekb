import type { SupabaseClient } from "@supabase/supabase-js";
import { isActiveMentorUsdtMethod, normalizeMentorUsdtAddress, type MentorOffer, type MentorUsdtAddressInput, type MentorUsdtPaymentMethod } from "@wavekb/domain";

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
    || value.currency !== "USDT"
    || !Number.isInteger(value.duration_days) || value.duration_days < 1 || value.duration_days > 366
    || !Number.isInteger(value.weekly_questions) || value.weekly_questions < 1 || value.weekly_questions > 100) throw new Error("offer_quote_unavailable");
  return value;
}

export function isDefiniteMentorCheckoutFailure(error: unknown): boolean {
  if (error instanceof MentorCheckoutError) return error.definite;
  const message = error instanceof Error ? error.message : String((error as { message?: string })?.message || "");
  return /^(authentication_required|account_ineligible|academy_course_offer_unavailable|offer_unavailable|offer_changed|offer_quote_required|mentor_discount_free_checkout_unsupported|mentor_unavailable|mentor_self_purchase|payment_method_unavailable|payment_method_required|order_payment_route_invalid|mentor_access_active|checkout_pending_exists|request_conflict|request_id_required|order_access_denied|order_not_pending|order_not_cancellable|unpaid_confirmation_required)$/.test(message);
}

function checkoutFailure(error: { message: string; code?: string }) {
  // Business rejections and SQL constraint failures are rolled back atomically.
  // A network/unknown response keeps the stable request ID for safe retries.
  return new MentorCheckoutError(error.message, isDefiniteMentorCheckoutFailure(error) || error.code === "P0001" || Boolean(error.code?.startsWith("23")));
}

export async function submitManualMentorPayment(
  client: SupabaseClient,
  value: { offerId: string; paymentMethodId: string; buyerNote: string; requestId: string; expectedQuote: MentorOfferQuote; course?: { id: string; mentorId: string } },
) {
  const args = {
    p_offer_id: value.offerId, p_payment_method_id: value.paymentMethodId,
    p_buyer_note: String(value.buyerNote || "").trim().slice(0, 1000), p_request_id: value.requestId, p_expected_quote: value.expectedQuote,
  };
  const result = value.course
    ? await client.rpc("submit_academy_course_payment", { ...args, p_course_id: value.course.id, p_mentor_id: value.course.mentorId })
    : await client.rpc("submit_manual_mentor_payment", args);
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

export async function saveMentorPaymentMethod(client: SupabaseClient, value: MentorUsdtAddressInput): Promise<MentorUsdtPaymentMethod | null> {
  const address = value.address === null ? null : normalizeMentorUsdtAddress(value.network, value.address);
  if (value.address !== null && address === null) throw new Error(`请输入有效的 USDT ${value.network} 收款地址。`);
  const result = await client.rpc("set_mentor_usdt_address", {
    p_mentor_id: value.mentorId,
    p_network: value.network,
    p_address: address,
    p_expected_method_id: value.expectedMethodId,
  });
  if (result.error) {
    if (result.error.message === "mentor_usdt_address_changed") throw new Error("收款地址已被更新，请刷新页面后再编辑。");
    if (result.error.message === "mentor_usdt_address_invalid") throw new Error(`请输入有效的 USDT ${value.network} 收款地址。`);
    if (/authentication_required|account_ineligible|mentor_payment_access_denied/.test(result.error.message)) throw new Error("当前账号没有权限编辑此导师的收款地址。");
    throw new Error("无法确认地址是否已保存。请用相同地址重试，或刷新页面核对。");
  }
  if (address === null && result.data === null) return null;
  const saved = result.data as MentorUsdtPaymentMethod | null;
  if (!saved || !isActiveMentorUsdtMethod(saved) || saved.network !== value.network || saved.account_value !== address) {
    throw new Error("无法确认地址是否已保存，请刷新页面核对。");
  }
  return saved;
}
