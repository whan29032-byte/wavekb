import { describe, expect, it, vi } from "vitest";
import { cancelUnsubmittedMentorOrder, getMyMentorOfferQuote, isDefiniteMentorCheckoutFailure, requestMentorServiceCompletion, respondMentorServiceCompletion, resumeManualMentorPayment, saveMentorOffer, saveMentorPaymentMethod, submitManualMentorPayment } from "./client-repository";

it("normalizes the BEP20 destination and replaces it with a scoped compare-and-swap RPC", async () => {
  const account = "0x1234567890abcdef1234567890abcdef12345678";
  const saved = { id: "new", kind: "crypto", label: "USDT BEP20", network: "BEP20", account_value: account, active: true };
  const rpc = vi.fn().mockResolvedValue({ data: saved, error: null });
  await expect(saveMentorPaymentMethod({ rpc } as never, { mentorId: "mentor", network: "BEP20", address: ` ${account.toUpperCase()} `, expectedMethodId: "old" })).resolves.toEqual(saved);
  expect(rpc).toHaveBeenCalledExactlyOnceWith("set_mentor_usdt_address", { p_mentor_id: "mentor", p_network: "BEP20", p_address: account, p_expected_method_id: "old" });
});

it("rejects the zero EVM destination before writing to the mentor payout RPC", async () => {
  const rpc = vi.fn();
  await expect(saveMentorPaymentMethod({ rpc } as never, { mentorId: "mentor", network: "BEP20", address: "0x" + "0".repeat(40), expectedMethodId: null })).rejects.toThrow(/BEP20/);
  expect(rpc).not.toHaveBeenCalled();
});

const input = { offerId: "offer-id", paymentMethodId: "method-id", buyerNote: "  转账编号 94217  ", requestId: "11111111-1111-4111-8111-111111111111", expectedQuote: { price_cents: 10000, currency: "USDT", duration_days: 30, weekly_questions: 3 } };

describe("atomic manual mentor payment", () => {
  it("uses the authenticated canonical discounted quote and rechecks identity after receiving it", async () => {
    const quote = { ...input.expectedQuote, price_cents: 9000, base_price_cents: 10000, discount_bps: 1000 };
    const rpc = vi.fn(async () => ({ data: quote, error: null }));
    const getUser = vi.fn().mockResolvedValueOnce({ data: { user: { id: "actor" } }, error: null }).mockResolvedValueOnce({ data: { user: { id: "other" } }, error: null });
    await expect(getMyMentorOfferQuote({ rpc, auth: { getUser } } as never, "actor", "offer")).rejects.toThrow("authentication_required");
    expect(getUser).toHaveBeenCalledTimes(2);
    expect(rpc).toHaveBeenCalledExactlyOnceWith("get_my_mentor_offer_quote", { p_actor_id: "actor", p_offer_id: "offer" });
  });
  it("rejects malformed or unverified quote data without falling back to the offer's base price", async () => {
    const client = { auth: { getUser: async () => ({ data: { user: { id: "actor" } }, error: null }) }, rpc: async () => ({ data: { ...input.expectedQuote, price_cents: 0 }, error: null }) };
    await expect(getMyMentorOfferQuote(client as never, "actor", "offer")).rejects.toThrow("offer_quote_unavailable");
  });
  it("submits the order and declaration in one RPC with a caller-owned request ID", async () => {
    const rpc = vi.fn(async () => ({ data: { order_id: "order-id", claim_id: "claim-id" }, error: null }));
    expect(await submitManualMentorPayment({ rpc } as never, input)).toEqual({ orderId: "order-id", claimId: "claim-id" });
    expect(rpc).toHaveBeenCalledExactlyOnceWith("submit_manual_mentor_payment", {
      p_offer_id: "offer-id", p_payment_method_id: "method-id", p_buyer_note: "转账编号 94217", p_request_id: input.requestId, p_expected_quote: input.expectedQuote,
    });
  });
  it("retains the identical request ID when a lost response is retried", async () => {
    const rpc = vi.fn().mockResolvedValueOnce({ data: null, error: { message: "fetch failed", code: "" } }).mockResolvedValueOnce({ data: { order_id: "same-order", claim_id: "same-claim" }, error: null });
    await expect(submitManualMentorPayment({ rpc } as never, input)).rejects.toMatchObject({ definite: false });
    expect(await submitManualMentorPayment({ rpc } as never, input)).toEqual({ orderId: "same-order", claimId: "same-claim" });
    expect(rpc.mock.calls[0][1]).toEqual(rpc.mock.calls[1][1]);
  });
  it("sends the exact course and mentor to the guarded order RPC on the original request", async () => {
    const rpc = vi.fn(async () => ({ data: { order_id: "order-id", claim_id: "claim-id" }, error: null }));
    await submitManualMentorPayment({ rpc } as never, { ...input, course: { id: "course-id", mentorId: "mentor-id" } });
    expect(rpc).toHaveBeenCalledExactlyOnceWith("submit_academy_course_payment", {
      p_course_id: "course-id", p_mentor_id: "mentor-id", p_offer_id: "offer-id", p_payment_method_id: "method-id",
      p_buyer_note: "转账编号 94217", p_request_id: input.requestId, p_expected_quote: input.expectedQuote,
    });
  });
  it.each(["mentor_unavailable", "checkout_pending_exists", "account_ineligible"])("distinguishes rolled-back %s from an unknown response", async (message) => {
    const rpc = vi.fn(async () => ({ data: null, error: { code: "P0001", message } }));
    await expect(submitManualMentorPayment({ rpc } as never, input)).rejects.toMatchObject({ definite: true });
    expect(isDefiniteMentorCheckoutFailure(new Error(message))).toBe(true);
  });
  it("does not treat an incomplete successful response as proof of no write", async () => {
    const rpc = vi.fn(async () => ({ data: null, error: null }));
    await expect(submitManualMentorPayment({ rpc } as never, input)).rejects.toMatchObject({ definite: false });
  });
  it("resumes the existing order rather than creating a replacement", async () => {
    const rpc = vi.fn(async () => ({ data: "claim", error: null }));
    await resumeManualMentorPayment({ rpc } as never, "original-order", " note ");
    expect(rpc).toHaveBeenCalledExactlyOnceWith("submit_mentor_payment_claim", { p_order_id: "original-order", p_buyer_note: "note" });
  });
  it("includes explicit unpaid confirmation when cancelling an unclaimed order", async () => {
    const rpc = vi.fn(async () => ({ data: "original-order", error: null }));
    await cancelUnsubmittedMentorOrder({ rpc } as never, "original-order", true);
    expect(rpc).toHaveBeenCalledExactlyOnceWith("cancel_unsubmitted_mentor_order", { p_order_id: "original-order", p_confirm_unpaid: true });
  });
});

describe("mentor service lifecycle", () => {
  it("uses dedicated RPCs for mentor request and student response", async () => {
    const rpc = vi.fn()
      .mockResolvedValueOnce({ data: { entitlement_id: "entitlement", status: "completion_requested" }, error: null })
      .mockResolvedValueOnce({ data: { entitlement_id: "entitlement", status: "disputed" }, error: null });
    await requestMentorServiceCompletion({ rpc } as never, "thread", " 完成说明 ");
    await respondMentorServiceCompletion({ rpc } as never, "thread", false, " 尚未完成 ");
    expect(rpc.mock.calls).toEqual([
      ["request_mentor_service_completion", { p_thread_id: "thread", p_note: "完成说明" }],
      ["respond_mentor_service_completion", { p_thread_id: "thread", p_confirm: false, p_note: "尚未完成" }],
    ]);
  });
});

describe("mentor offer presentation data", () => {
  it("persists an explicitly supplied nullable course cover without changing offer identity", async () => {
    const saved = { id: "offer", mentor_id: "mentor", name: "课程", description: "", image_url: "/storage/v1/object/public/mentor-course-covers/33333333-3333-4333-8333-333333333333/44444444-4444-4444-8444-444444444444/course.webp", price_cents: 5200, currency: "USDT", duration_days: 30, weekly_questions: 3, active: true };
    const single = vi.fn(async () => ({ data: saved, error: null }));
    const select = vi.fn(() => ({ single }));
    const upsert = vi.fn(() => ({ select }));
    const from = vi.fn(() => ({ upsert }));
    const result = await saveMentorOffer({ from } as never, {
      id: "offer", mentorId: "mentor", name: "课程", description: "", imageUrl: saved.image_url,
      price: 52, durationDays: 30, weeklyQuestions: 3, active: true,
    });
    expect(upsert).toHaveBeenCalledWith(expect.objectContaining({ id: "offer", image_url: saved.image_url }));
    expect(result.image_url).toBe(saved.image_url);
  });
});
