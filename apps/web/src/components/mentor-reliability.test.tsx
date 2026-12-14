
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MentorCheckout } from "./mentor-checkout";
import { MentorThread } from "./mentor-thread";
import TutoringPage from "@/app/tutoring/page";
import MentorsPage from "@/app/mentors/page";
import type { MentorOffer, MentorPaymentMethod, MentorThread as Thread } from "@wavekb/domain";
import { installBrowserStorage } from "@/test/browser-storage";

const boundary = vi.hoisted(() => ({ client: {} as Record<string, unknown>, router: { refresh: vi.fn() } }));
const quoteBoundary = vi.hoisted(() => ({ read: vi.fn() }));
vi.mock("@/lib/mentor/client-repository", async (original) => ({ ...await original<typeof import("@/lib/mentor/client-repository")>(), getMyMentorOfferQuote: quoteBoundary.read }));
vi.mock("@/lib/supabase/client", () => ({ createClient: () => boundary.client }));
vi.mock("next/navigation", () => ({ useRouter: () => boundary.router }));
vi.mock("@/lib/auth/dal", () => ({ requireActiveMember: async () => ({ id: "student" }), getCurrentUser: async () => ({ id: "student" }) }));
vi.mock("@/lib/env", () => ({ publicSupabaseConfig: () => ({ configured: true }) }));
vi.mock("@/lib/mentor/server-repository", () => ({
  getMyMentorSettings: async () => null,
  getMentorCatalogDiscountPlans: async () => [{ key: "vip", mentor_discount_bps: 1000 }, { key: "svip", mentor_discount_bps: 2000 }],
  listMyMentorAccess: async () => [],
  tutoringThreadsByOrder: async () => ({ first: "first-thread", second: "second-thread" }),
  mentorAvailability: async () => ({ mentor: "open" }),
  listMentorCatalog: async () => [{ mentor_id: "mentor", display_name: "导师", specialties: [], credentials: [], languages: [], offers: [{ ...offer, price_cents: 50000 }, { ...offer, id: "cheapest", price_cents: 10000 }, { ...offer, id: "disabled", price_cents: 100, active: false }] }],
}));

const offer: MentorOffer = { id: "offer", name: "30 天辅导", description: "", image_url: null, price_cents: 10000, currency: "USDT", duration_days: 30, weekly_questions: 3, active: true };
const method: MentorPaymentMethod = { id: "method", mentor_id: "mentor", kind: "crypto", label: "USDT TRC20", account_name: "", account_value: "TLa2f6VPqDgRE67v1736s7bJ8Ray5wYjU7", network: "TRC20", instructions: "", active: true };
const claim = { id: "claim", order_id: "order", buyer_id: "student", mentor_id: "mentor", payment_method_id: "method", status: "submitted", submitted_at: "2026-09-01T00:00:00Z", reviewed_at: null };
const pendingOrder = { id: "order", buyer_id: "student", mentor_id: "mentor", offer_id: "offer", payment_method_id: "method", payment_provider: "manual", status: "pending", created_at: "2026-09-01T00:00:00Z" };
const thread: Thread = { thread_id: "thread", mentor_id: "mentor", mentor_name: "导师", mentor_avatar_url: null, student_id: "student", status: "active", weekly_question_limit: 3, questions_used: 0, starts_at: "2026-01-01T00:00:00Z", ends_at: "2099-01-01T00:00:00Z" };
let claims: typeof claim[];
let orders: typeof pendingOrder[];
let authenticatedBuyer: string;
let readError: boolean;
let writes: string[];
let messages: { id: number; sender_id: string; message_kind: string; body: string; created_at: string }[];
let readCount: number;

beforeEach(() => {
  installBrowserStorage(); orders = []; authenticatedBuyer = "student";
  claims = []; readError = false; writes = []; messages = []; readCount = 0;
  boundary.router.refresh.mockReset();
  quoteBoundary.read.mockReset();
  quoteBoundary.read.mockResolvedValue({ price_cents: 10000, base_price_cents: 10000, discount_bps: 0, currency: "USDT", duration_days: 30, weekly_questions: 3 });
  boundary.client = {
    auth: { getUser: async () => ({ data: { user: { id: authenticatedBuyer } }, error: null }) },
    from: (table: string) => {
      if (!["mentor_payment_claims", "mentor_orders"].includes(table)) throw new Error(`Unexpected table ${table}`);
      const filters: Record<string, string> = {};
      const query = {
        select: () => query,
        eq: (key: string, value: string) => { filters[key] = value; return query; },
        order: async () => {
          if (filters.buyer_id !== authenticatedBuyer) throw new Error("Buyer scope missing");
          if (table === "mentor_orders" && filters.status !== "pending") throw new Error("Pending scope missing");
          return { data: (table === "mentor_orders" ? orders : claims).filter((item) => item.buyer_id === filters.buyer_id && (!filters.mentor_id || item.mentor_id === filters.mentor_id)), error: readError ? new Error("offline") : null };
        },
      };
      return query;
    },
    rpc: async (name: string, params?: Record<string, string>) => {
      if (name === "list_mentor_messages") { readCount++; return { data: messages, error: null }; }
      writes.push(name);
      if (name === "submit_manual_mentor_payment") { claims = [claim]; return { data: { order_id: "order", claim_id: "claim" }, error: null }; }
      if (name === "submit_mentor_payment_claim") { claims = [claim]; return { data: "claim", error: null }; }
      if (name === "cancel_unsubmitted_mentor_order") { orders = orders.filter((order) => order.id !== params?.p_order_id); return { data: params?.p_order_id, error: null }; }
      if (name === "request_mentor_service_completion") return { data: { entitlement_id: "entitlement", status: "completion_requested" }, error: null };
      if (name === "respond_mentor_service_completion") return { data: { entitlement_id: "entitlement", status: params?.p_confirm ? "completed" : "disputed" }, error: null };
      return { data: 1, error: null };
    },
  };
});
afterEach(() => { cleanup(); vi.useRealTimers(); });

function checkout(paymentMethod = method) {
  return render(<MentorCheckout actorId="student" mentorName="导师" offers={[offer]} paymentMethods={[paymentMethod]} returnPath="/mentors/mentor" />);
}

async function readyToPay() {
  const enabled = await waitFor(() => {
    const controls = screen.getAllByRole<HTMLButtonElement>("button", { name: /^(查看收款地址|我已付款，通知导师)$/ });
    const action = controls.find((button) => !button.disabled);
    expect(action).toBeDefined();
    return action!;
  });
  if (enabled.textContent === "查看收款地址") fireEvent.click(enabled);
  const submit = await screen.findByRole<HTMLButtonElement>("button", { name: "我已付款，通知导师" });
  await waitFor(() => expect((submit as HTMLButtonElement).disabled).toBe(false));
  return submit;
}

describe("mentor payment reliability", () => {
  const attemptKey = "wavekb:mentor-payment-attempt:student:mentor";
  const transferKey = "wavekb:mentor-transfer-pin:student:mentor";

  function writeOtherTabAttempt() {
    const prior = JSON.parse(localStorage.getItem(transferKey)!);
    const pin = JSON.stringify({ ...prior, id: "replacement-pin", paymentMethodId: "replacement-method" });
    const checkpoint = JSON.stringify({ ...JSON.parse(pin), startedAt: "2026-09-05", buyerNote: "",
      requestId: "f02956bc-fce9-4da4-a91b-764280d44a33", transferPinRaw: pin });
    localStorage.setItem(transferKey, pin);
    localStorage.setItem(attemptKey, checkpoint);
    return checkpoint;
  }

  it("preserves the other tab's request if the pin changes while authentication is pending", async () => {
    checkout();
    const submit = await readyToPay();
    const authenticated = { data: { user: { id: "student" } }, error: null };
    let finishAuth!: (result: typeof authenticated) => void;
    const getUser = vi.fn().mockImplementationOnce(() => new Promise((resolve) => { finishAuth = resolve; })).mockResolvedValue(authenticated);
    boundary.client.auth = { getUser };
    fireEvent.click(submit);
    expect(getUser).toHaveBeenCalledOnce();
    const otherTab = writeOtherTabAttempt();
    await act(async () => { finishAuth(authenticated); });
    expect(await screen.findByText(/付款核对标记已经变化/)).toBeDefined();
    expect(localStorage.getItem(attemptKey)).toBe(otherTab);
    expect(writes).toEqual([]);
  });

  it.each([
    { result: "a receipt", response: { data: { order_id: "order", claim_id: "claim" }, error: null } },
    { result: "a definite rejection", response: { data: null, error: { code: "P0001", message: "offer_changed" } } },
    { result: "a retired-method rejection", response: { data: null, error: { code: "P0001", message: "payment_method_unavailable" } } },
  ])("preserves the other tab's request when the earlier submission gets $result", async ({ response }) => {
    let finishSubmit!: (value: typeof response) => void;
    const rpc = vi.fn(() => new Promise((resolve) => { finishSubmit = resolve; }));
    boundary.client.rpc = rpc;
    checkout();
    fireEvent.click(await readyToPay());
    await waitFor(() => expect(rpc).toHaveBeenCalledOnce());
    expect(localStorage.getItem(attemptKey)).toContain('"paymentMethodId":"method"');
    const otherTab = writeOtherTabAttempt();
    await act(async () => { finishSubmit(response); });
    expect(localStorage.getItem(attemptKey)).toBe(otherTab);
    expect(rpc).toHaveBeenCalledOnce();
  });

  it("preserves the other tab's request when an earlier cancellation resolves for the same order", async () => {
    orders = [pendingOrder];
    const legacy = { ownerId: "student", mentorId: "mentor", startedAt: "2026-09-05", orderId: "order" };
    localStorage.setItem(attemptKey, JSON.stringify(legacy));
    let finishCancellation!: (value: { data: string; error: null }) => void;
    const rpc = vi.fn(() => new Promise((resolve) => { finishCancellation = resolve; }));
    boundary.client.rpc = rpc;
    checkout();
    const cancel = await screen.findByRole("button", { name: "取消未付款原订单" });
    fireEvent.click(screen.getByRole("checkbox", { name: "我确认此订单从未转账，需要取消" }));
    fireEvent.click(cancel);
    expect(rpc).toHaveBeenCalledOnce();
    const replacement = JSON.stringify({ ...legacy, requestId: "f02956bc-fce9-4da4-a91b-764280d44a33" });
    localStorage.setItem(attemptKey, replacement);
    orders = [];
    await act(async () => { finishCancellation({ data: "order", error: null }); });
    expect(localStorage.getItem(attemptKey)).toBe(replacement);
  });

  it("never exposes or submits a replacement destination after reload before the first declaration", async () => {
    const view = checkout();
    const firstAddress = method.account_value;
    await readyToPay();
    await screen.findByText(firstAddress);
    expect(localStorage.getItem("wavekb:mentor-transfer-pin:student:mentor")).toContain('"paymentMethodId":"method"');
    view.unmount();
    const replacement = { ...method, id: "replacement", network: "BEP20", label: "USDT BEP20", account_value: "0x1234567890abcdef1234567890abcdef12345678" };
    checkout(replacement);
    expect(await screen.findByText(/若已转账，请联系导师核对/)).toBeDefined();
    expect(screen.queryByText(replacement.account_value)).toBeNull();
    expect(screen.queryByRole("button", { name: "我已付款，通知导师" })).toBeNull();
    expect(writes).toEqual([]);

    const restart = screen.getByRole("button", { name: "确认未转账，重新选择方案或网络" });
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
    fireEvent.click(restart);
    expect(screen.queryByText(replacement.account_value)).toBeNull();
    confirm.mockReturnValue(true);
    fireEvent.click(restart);
    expect(screen.queryByText(replacement.account_value)).toBeNull();
    await readyToPay();
    expect(screen.getByText(replacement.account_value)).toBeDefined();
    expect(writes).toEqual([]);
    confirm.mockRestore();
  });

  it("restores the exposed offer, network and verified terms even when the new default is different", async () => {
    const secondOffer = { ...offer, id: "second", name: "其他课程" };
    const bsc = { ...method, id: "bsc", network: "BEP20", label: "USDT BEP20", account_value: "0x1234567890abcdef1234567890abcdef12345678" };
    const open = () => render(<MentorCheckout actorId="student" mentorName="导师" offers={[offer, secondOffer]} paymentMethods={[method, bsc]} returnPath="/mentors/mentor" />);
    const initial = open();
    await screen.findByRole("radio", { name: /其他课程/ });
    fireEvent.click(screen.getByRole("radio", { name: /其他课程/ }));
    fireEvent.click(screen.getByRole("radio", { name: "USDT BEP20" }));
    expect(screen.queryByText(bsc.account_value)).toBeNull();
    await readyToPay();
    expect(screen.getByRole("radio", { name: "USDT TRC20" }).matches(":disabled")).toBe(true);
    expect(screen.getByRole("radio", { name: /30 天辅导/ }).matches(":disabled")).toBe(true);
    initial.unmount();
    const rpc = vi.fn().mockResolvedValue({ data: { order_id: "order", claim_id: "claim" }, error: null });
    boundary.client.rpc = rpc;
    open();
    await screen.findByText(bsc.account_value);
    expect(screen.queryByText(method.account_value)).toBeNull();
    fireEvent.click(await readyToPay());
    await waitFor(() => expect(rpc).toHaveBeenCalledExactlyOnceWith("submit_manual_mentor_payment", expect.objectContaining({
      p_offer_id: "second", p_payment_method_id: "bsc",
      p_expected_quote: { price_cents: 10000, currency: "USDT", duration_days: 30, weekly_questions: 3 },
    })));
  });

  it("hides a pinned destination if the verified amount changes across reloads", async () => {
    const initial = checkout();
    await readyToPay();
    initial.unmount();
    quoteBoundary.read.mockResolvedValue({ price_cents: 9000, base_price_cents: 10000, discount_bps: 1000, currency: "USDT", duration_days: 30, weekly_questions: 3 });
    checkout();
    expect(await screen.findByText(/上次查看的金额或方案条款已变更/)).toBeDefined();
    expect(screen.queryByText(method.account_value)).toBeNull();
    expect(screen.queryByRole("button", { name: "我已付款，通知导师" })).toBeNull();
    expect(writes).toEqual([]);
  });

  it("shows the authoritative quote before revealing the recipient and optional transfer note", async () => {
    checkout();
    const reveal = await screen.findByRole<HTMLButtonElement>("button", { name: "查看收款地址" });
    await waitFor(() => expect(reveal.disabled).toBe(false));
    const quote = screen.getByRole("region", { name: "服务端付款报价" });
    expect(quote.textContent).toContain("本次应付");
    expect(quote.compareDocumentPosition(reveal)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    expect(screen.queryByLabelText(/付款备注/)).toBeNull();
    expect(screen.queryByText(method.account_value)).toBeNull();
    await readyToPay();
    expect(await screen.findByLabelText(/付款备注/)).toBeDefined();
    expect(screen.getByText(method.account_value)).toBeDefined();
    expect(writes).toEqual([]);
  });

  it("does not expose an address when durable storage cannot commit the transfer pin", async () => {
    checkout();
    const reveal = await screen.findByRole("button", { name: "查看收款地址" });
    await waitFor(() => expect((reveal as HTMLButtonElement).disabled).toBe(false));
    const store = vi.spyOn(localStorage, "setItem").mockImplementation(() => { throw new Error("QuotaExceededError"); });
    fireEvent.click(reveal);
    expect(await screen.findByText(/无法保存付款核对标记/)).toBeDefined();
    expect(screen.queryByText(method.account_value)).toBeNull();
    expect((screen.getByRole("button", { name: "我已付款，通知导师" }) as HTMLButtonElement).disabled).toBe(true);
    store.mockRestore();
    await readyToPay();
    expect(screen.getByText(method.account_value)).toBeDefined();
  });

  it("stops a first declaration when its previously displayed pin disappears", async () => {
    checkout();
    const submit = await readyToPay();
    localStorage.removeItem("wavekb:mentor-transfer-pin:student:mentor");
    fireEvent.click(submit);
    expect(await screen.findByText(/付款核对标记已经变化/)).toBeDefined();
    expect(screen.queryByText(method.account_value)).toBeNull();
    expect(writes).toEqual([]);
  });

  it("blocks a new destination if the prior transfer record cannot be validated", async () => {
    localStorage.setItem("wavekb:mentor-transfer-pin:student:mentor", JSON.stringify({ ownerId: "other", offerId: "offer" }));
    checkout();
    expect(await screen.findByText(/无法核实上次查看的方案或收款信息/)).toBeDefined();
    expect(screen.queryByText(method.account_value)).toBeNull();
    expect(screen.queryByRole("button", { name: "查看收款地址" })).toBeNull();
    expect(writes).toEqual([]);
  });

  it("excludes legacy transfers from new checkout", async () => {
    checkout({ ...method, kind: "binance", label: "币安 UID", account_value: "123456789", network: "USDT" });
    expect(await screen.findByText("暂未开放下单")).toBeDefined();
    expect(screen.queryByText("123456789")).toBeNull();
    expect(writes).toEqual([]);
  });

  it("blocks another transfer and tells a buyer to contact the mentor when the address changes after payment", async () => {
    const rpc = vi.fn().mockResolvedValue({ data: null, error: { code: "P0001", message: "payment_method_unavailable" } });
    boundary.client.rpc = rpc;
    const view = checkout();
    fireEvent.click(await readyToPay());
    expect((await screen.findByText(/若已转账，请联系导师核对/)).textContent).toContain("勿重复转账");
    expect(screen.queryByRole("button", { name: "我已付款，通知导师" })).toBeNull();
    expect(screen.queryByText("TLa2f6VPqDgRE67v1736s7bJ8Ray5wYjU7")).toBeNull();
    view.unmount();
    checkout({ ...method, id: "replacement", network: "BEP20", label: "USDT BEP20", account_value: "0x1234567890abcdef1234567890abcdef12345678" });
    expect(await screen.findByText(/若已转账，请联系导师核对/)).toBeDefined();
    expect(screen.queryByRole("radio", { name: "USDT BEP20" })).toBeNull();
    expect(rpc).toHaveBeenCalledOnce();
  });

  it("preserves the selected course in the signed-out login link without a write", () => {
    render(<MentorCheckout actorId={null} mentorName="导师" offers={[offer]} paymentMethods={[]} returnPath="/mentors/mentor" initialOfferId={offer.id} />);
    expect(screen.getByRole("link", { name: "登录账户" }).getAttribute("href")).toBe("/login?next=%2Fmentors%2Fmentor%3Foffer%3Doffer");
    expect(writes).toEqual([]);
  });

  it("preselects only the requested active offer without submitting or creating an order", async () => {
    const requested = { ...offer, id: "requested", name: "指定课程" };
    render(<MentorCheckout actorId="student" mentorName="导师" offers={[offer, requested]} paymentMethods={[method]} returnPath="/mentors/mentor" initialOfferId="requested" />);
    expect((await screen.findByRole("radio", { name: /指定课程/ }) as HTMLInputElement).checked).toBe(true);
    expect(writes).toEqual([]);
  });

  it("shows and freezes the authenticated discounted quote, not the offer base amount", async () => {
    quoteBoundary.read.mockResolvedValue({ price_cents: 9000, base_price_cents: 10000, discount_bps: 1000, currency: "USDT", duration_days: 30, weekly_questions: 3 });
    const rpc = vi.fn().mockResolvedValue({ data: { order_id: "order", claim_id: "claim" }, error: null });
    boundary.client.rpc = rpc;
    checkout();
    expect(await screen.findByText(/有效会员优惠 10%/)).toBeDefined();
    const button = await readyToPay();
    await waitFor(() => expect((button as HTMLButtonElement).disabled).toBe(false));
    fireEvent.click(button);
    await waitFor(() => expect(rpc).toHaveBeenCalled());
    expect(rpc.mock.calls[0]).toEqual(["submit_manual_mentor_payment", expect.objectContaining({ p_expected_quote: { price_cents: 9000, currency: "USDT", duration_days: 30, weekly_questions: 3 } })]);
  });
  it("blocks payment when the canonical quote fails rather than charging the visible base price", async () => {
    quoteBoundary.read.mockRejectedValue(new Error("offer_quote_unavailable"));
    checkout();
    await waitFor(() => expect(quoteBoundary.read).toHaveBeenCalled());
    const button = await screen.findByRole("button", { name: "我已付款，通知导师" });
    expect((button as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(button); expect(writes).toEqual([]);
  });
  it("invalidates a verified quote immediately on auth owner change and disables payment", async () => {
    let listener: ((event: string, session: { user: { id: string } } | null) => void) | undefined;
    boundary.client.auth = { getUser: async () => ({ data: { user: { id: authenticatedBuyer } }, error: null }), onAuthStateChange: (callback: typeof listener) => { listener = callback; return { data: { subscription: { unsubscribe: vi.fn() } } }; } };
    checkout();
    const button = await readyToPay();
    await waitFor(() => expect((button as HTMLButtonElement).disabled).toBe(false));
    await act(async () => { authenticatedBuyer = "other"; listener?.("SIGNED_IN", { user: { id: "other" } }); });
    expect((button as HTMLButtonElement).disabled).toBe(true); fireEvent.click(button); expect(writes).toEqual([]);
    expect(screen.queryByText(/本次应付/)).toBeNull();
  });
  it("shows only unresolved mentor-detail payment state without order identifiers", async () => {
    claims = [
      { ...claim, id: "submitted-claim", order_id: "submitted-order" },
      { ...claim, id: "confirmed-claim", order_id: "confirmed-order", status: "confirmed" },
      { ...claim, id: "rejected-claim", order_id: "rejected-order", status: "rejected" },
      { ...claim, id: "cancelled-claim", order_id: "cancelled-order", status: "cancelled" },
    ];
    orders = [{ ...pendingOrder, id: "unclaimed-pending-order" }];

    checkout();

    const summary = await screen.findByRole("region", { name: "付款待核对摘要" });
    expect(within(summary).getByText("2 项待核对付款")).toBeDefined();
    expect(within(summary).getByRole("link", { name: "查看完整付款记录" }).getAttribute("href")).toBe("/tutoring");
    expect(screen.queryByText(/submitted-order|confirmed-order|rejected-order|cancelled-order|unclaimed-pending-order/)).toBeNull();
    expect(screen.queryByText(/导师已确认|导师未确认付款|已取消/)).toBeNull();
  });

  it("restores a pending declaration after remount and blocks another payment submission", async () => {
    claims = [claim];
    const view = checkout();
    await screen.findByRole("region", { name: "付款待核对摘要" });
    expect(screen.queryByRole("button", { name: "我已付款，通知导师" })).toBeNull();
    view.unmount();
    checkout();
    await screen.findByRole("region", { name: "付款待核对摘要" });
    expect(writes).toEqual([]);
  });

  it.each(["claim", "order", "read-error", "uncertain"] as const)("keeps offer comparison available during %s without exposing a new payment route", async (reason) => {
    if (reason === "claim") claims = [claim];
    if (reason === "order") orders = [pendingOrder];
    if (reason === "read-error") readError = true;
    const markerKey = "wavekb:mentor-payment-attempt:student:mentor";
    const marker = JSON.stringify({ ownerId: "student", mentorId: "mentor", startedAt: "2026-09-05", orderId: "unresolved-old-order" });
    if (reason === "uncertain") localStorage.setItem(markerKey, marker);
    const priorClaims = [...claims], priorOrders = [...orders];
    const secondOffer = { ...offer, id: "offer-long", name: "90 天复盘", price_cents: 29900, duration_days: 90, weekly_questions: 5 };
    render(<MentorCheckout actorId="student" mentorName="导师" offers={[offer, secondOffer, { ...offer, id: "withdrawn", name: "已下架方案", active: false }]} paymentMethods={[method]} returnPath="/mentors/mentor" />);

    const comparison = await screen.findByRole("region", { name: "辅导方案比较" });
    expect(screen.getByRole("region", { name: "付款待核对摘要" }).compareDocumentPosition(comparison)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    expect(comparison.querySelector("details")?.open).toBe(false);
    fireEvent.click(within(comparison).getByText("查看与比较辅导方案"));
    expect(within(comparison).getByText(/目录原价，不是新的付款报价/)).toBeDefined();
    expect(within(comparison).getByText(/核对完成前不展示收款信息/)).toBeDefined();
    const options = within(comparison).getAllByRole("radio") as HTMLInputElement[];
    expect(options).toHaveLength(2);
    expect(options[0].checked).toBe(true);
    fireEvent.click(options[1]);
    expect(options[1].checked).toBe(true);
    expect(options[0].checked).toBe(false);
    expect(within(comparison).queryByText("已下架方案")).toBeNull();
    expect(screen.queryByText(method.account_value)).toBeNull();
    expect(screen.queryByRole("button", { name: "复制收款信息" })).toBeNull();
    expect(screen.queryByRole("button", { name: "我已付款，通知导师" })).toBeNull();
    expect(screen.queryByRole("region", { name: "服务端付款报价" })).toBeNull();
    expect(writes).toEqual([]);
    expect(claims).toEqual(priorClaims);
    expect(orders).toEqual(priorOrders);
    if (reason === "uncertain") expect(localStorage.getItem(markerKey)).toBe(marker);
  });

  it("keeps pending declarations visible when the mentor withdraws all offers", async () => {
    claims = [claim];
    render(<MentorCheckout actorId="student" mentorName="导师" offers={[]} paymentMethods={[]} returnPath="/mentors/mentor" />);
    await screen.findByRole("region", { name: "付款待核对摘要" });
    expect(screen.getByText(/这位导师暂未开放可购买方案；原付款记录仍保留/)).toBeDefined();
    expect(screen.queryByRole("radio")).toBeNull();
    expect(writes).toEqual([]);
  });

  it("fails closed on a claim-read failure and retries the read without creating an order", async () => {
    readError = true;
    checkout();
    await screen.findByRole("button", { name: /重试.*状态/ });
    expect(screen.queryByRole("button", { name: "我已付款，通知导师" })).toBeNull();
    readError = false; claims = [claim];
    fireEvent.click(screen.getByRole("button", { name: /重试.*状态/ }));
    await screen.findByRole("region", { name: "付款待核对摘要" });
    expect(writes).toEqual([]);
  });

  it.each([
    { network: "BEP20", account_value: "0x0000000000000000000000000000000000000000" },
    { network: "BEP20", account_value: "TLa2f6VPqDgRE67v1736s7bJ8Ray5wYjU7" },
    { network: "TRC20", account_value: "123456789" },
    { network: "ERC20", account_value: "0x1234567890abcdef1234567890abcdef12345678" },
  ])("never renders a malformed or unsupported new destination: $network / $account_value", async (invalid) => {
    checkout({ ...method, ...invalid, label: `USDT ${invalid.network}` });
    await screen.findByText("暂未开放下单");
    expect(screen.queryByText(invalid.account_value)).toBeNull();
    expect(screen.queryByRole("button", { name: /复制收款/ })).toBeNull();
    expect(writes).toEqual([]);
  });

  it("shows the selected mentor network and only copies that mentor destination", async () => {
    const copy = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: copy } });
    const address = "0x1234567890abcdef1234567890abcdef12345678";
    const otherMethod = { ...method, id: "bsc", label: "USDT BEP20", network: "BEP20", account_value: address };
    render(<MentorCheckout actorId="student" mentorName="导师" offers={[offer]} paymentMethods={[method, otherMethod]} returnPath="/mentors/mentor" />);
    await screen.findByRole("radio", { name: "USDT BEP20" });
    expect(screen.queryByText(method.account_value)).toBeNull();
    fireEvent.click(screen.getByRole("radio", { name: "USDT BEP20" }));
    await readyToPay();
    expect(screen.getByText(address)).toBeDefined();
    expect(screen.queryByText(method.account_value)).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "复制收款地址" }));
    await waitFor(() => expect(copy).toHaveBeenCalledWith(address));
    expect(screen.getByText(/付款由你直接转给导师/)).toBeDefined();
    expect(writes).toEqual([]);
  });

  it("does not read or display a different buyer's claims after a session change", async () => {
    claims = [claim];
    boundary.client.auth = { getUser: async () => ({ data: { user: { id: "other-user" } }, error: null }) };
    checkout();
    await screen.findByRole("button", { name: /重试.*状态/ });
    expect(screen.queryByText(/待导师核对/)).toBeNull();
    expect(writes).toEqual([]);
  });

  it("shows persistent pending claims in my tutoring even before rights exist", async () => {
    claims = [claim];
    render(await TutoringPage());
    await screen.findByText(/待导师核对/);
  });

  it("reloads server-owned rights when a pending declaration becomes confirmed", async () => {
    claims = [claim];
    render(await TutoringPage());
    await screen.findByText(/待导师核对/);
    claims = [{ ...claim, status: "confirmed" }];
    fireEvent.click(screen.getByRole("button", { name: "刷新付款状态" }));
    await screen.findByText("导师已确认");
    // The effect refreshes server-owned rights after the confirmed label renders.
    await waitFor(() => expect(boundary.router.refresh).toHaveBeenCalledOnce());
  });

  it("opens the right order for renewals and sends unmatched claims to the service list", async () => {
    claims = ["second", "first", "missing"].map((id) => ({ ...claim, id, order_id: id, status: "confirmed" }));
    render(await TutoringPage());
    const links = await screen.findAllByRole("link", { name: "打开本单会话" });
    expect(links.map((item) => item.getAttribute("href"))).toEqual(["/tutoring/second-thread", "/tutoring/first-thread"]);
    const fallback = screen.getByRole("link", { name: "查看全部辅导" }).getAttribute("href");
    expect(fallback).toBe("#my-services");
    expect(document.querySelector(fallback!)).not.toBeNull();
    expect(writes).toEqual([]);
  });

  it("shows the minimum enabled price rather than the first sorted offer", async () => {
    render(await MentorsPage());
    expect(screen.queryByText("100 USDT 起")).not.toBeNull();
    expect(screen.queryByText("500 USDT 起")).toBeNull();
  });

  it("shows the direct-settlement networks and membership discounts from the server", async () => {
    render(await MentorsPage());
    const networks = screen.getByRole("list", { name: "导师收款网络" });
    expect(within(networks).getAllByRole("listitem").map((item) => item.textContent)).toEqual(["USDT TRC20", "USDT BEP20"]);
    expect(screen.getByText("导师服务直接结算，到账后由导师确认")).toBeDefined();
    expect(screen.getByText(/VIP 9 折 · SVIP 8 折/)).toBeDefined();
  });

  it("links each directory card to the actual mentor detail", async () => {
    render(await MentorsPage());
    expect(screen.getByRole("link", { name: "导师辅导" }).getAttribute("aria-current")).toBe("page");
    const directory = screen.getByRole("region", { name: "导师目录" });
    const profiles = within(directory).getByRole("list", { name: "导师列表" });
    expect(within(profiles).getAllByRole("listitem")).toHaveLength(1);
    expect(within(profiles).getByRole("link", { name: /查看方案/ }).getAttribute("href")).toBe("/mentors/mentor");
  });

  it("never submits twice on repeated clicks and restores the submitted result on status reads", async () => {
    checkout();
    const button = await readyToPay();
    fireEvent.click(button); fireEvent.click(button);
    await screen.findByRole("region", { name: "付款待核对摘要" });
    expect(writes).toEqual(["submit_manual_mentor_payment"]);
  });

  it("restores checkout in the same mount after the submitted claim is rejected", async () => {
    checkout();
    fireEvent.click(await readyToPay());
    await screen.findByRole("region", { name: "付款待核对摘要" });

    claims = [{ ...claim, status: "rejected" }];
    fireEvent.click(screen.getByRole("button", { name: "刷新付款状态" }));

    const restoredCheckout = await readyToPay();
    expect(screen.queryByText("已通知导师核对付款")).toBeNull();

    fireEvent.click(restoredCheckout);
    await screen.findByRole("region", { name: "付款待核对摘要" });
    expect(writes).toEqual(["submit_manual_mentor_payment", "submit_manual_mentor_payment"]);
  });

  it("removes already loaded private claims when the authenticated session changes", async () => {
    claims = [claim];
    checkout();
    await screen.findByRole("region", { name: "付款待核对摘要" });
    boundary.client.auth = { getUser: async () => ({ data: { user: null }, error: null }) };
    fireEvent.click(screen.getByRole("button", { name: "刷新付款状态" }));
    await screen.findByRole("button", { name: /重试.*状态/ });
    expect(screen.queryByText("订单编号：order")).toBeNull();
  });

  it("only retries status reads after an uncertain write response", async () => {
    boundary.client.rpc = async (name: string) => {
      writes.push(name);
      return { data: null, error: new Error("fetch failed") };
    };
    checkout();
    fireEvent.click(await readyToPay());
    await screen.findByRole("button", { name: "刷新付款状态" });
    fireEvent.click(screen.getByRole("button", { name: "刷新付款状态" }));
    await waitFor(() => expect(screen.queryByRole("button", { name: "我已付款，通知导师" })).toBeNull());
    expect(writes).toEqual(["submit_manual_mentor_payment"]);
  });

  it("retains a stable uncertain request and blocks a new payment after remount", async () => {
    boundary.client.rpc = async (name: string) => { writes.push(name); return { data: null, error: new Error("fetch failed") }; };
    const view = checkout();
    fireEvent.click(await readyToPay());
    await screen.findByRole("button", { name: "刷新付款状态" });
    view.unmount(); checkout();
    await screen.findByRole("button", { name: "刷新付款状态" });
    expect(screen.queryByRole("button", { name: "我已付款，通知导师" })).toBeNull();
    expect(screen.getByRole("region", { name: "付款待核对摘要" })).toBeDefined();
    expect(writes).toEqual(["submit_manual_mentor_payment"]);
    expect(await screen.findByRole("button", { name: "核对并重试原付款声明" })).toBeDefined();
  });

  it("retains ambiguity after a lost create-order response even when no claim can be found", async () => {
    boundary.client.rpc = async (name: string) => { writes.push(name); return { data: null, error: new Error("fetch failed") }; };
    const view = checkout();
    fireEvent.click(await readyToPay());
    await screen.findByRole("button", { name: "刷新付款状态" });
    view.unmount(); checkout();
    await screen.findByRole("button", { name: "刷新付款状态" });
    expect(screen.queryByRole("button", { name: "我已付款，通知导师" })).toBeNull();
    expect(writes).toEqual(["submit_manual_mentor_payment"]);
  });

  it("shows an authorized pending order without a declaration on a different device", async () => {
    orders = [pendingOrder, { ...pendingOrder, id: "other-owner-order", buyer_id: "other" }, { ...pendingOrder, id: "other-mentor-order", mentor_id: "other-mentor" }];
    checkout();
    await screen.findByRole("region", { name: "付款待核对摘要" });
    expect(screen.queryByText(/other-owner-order|other-mentor-order/)).toBeNull();
    expect(screen.queryByRole("button", { name: "我已付款，通知导师" })).toBeNull();
    expect(writes).toEqual([]);
  });

  it("does not start an order if the local ambiguity marker cannot be persisted", async () => {
    checkout();
    const button = await readyToPay();
    vi.spyOn(localStorage, "setItem").mockImplementation(() => { throw new Error("QuotaExceededError"); });
    fireEvent.click(button);
    await screen.findByText(/无法保存付款核对标记/);
    expect(writes).toEqual([]);
  });

  it("rechecks a marker written by another tab before starting a new order", async () => {
    checkout();
    const button = await readyToPay();
    localStorage.setItem("wavekb:mentor-payment-attempt:student:mentor", JSON.stringify({ ownerId: "student", mentorId: "mentor", startedAt: "2026-09-05", orderId: "other-tab-order" }));
    fireEvent.click(button);
    await screen.findByRole("button", { name: "刷新付款状态" });
    expect(writes).toEqual([]);
    expect(localStorage.getItem("wavekb:mentor-payment-attempt:student:mentor")).toContain("other-tab-order");
  });

  it("hides payment instructions when another tab starts an unresolved submission", async () => {
    checkout();
    await screen.findByRole("button", { name: "我已付款，通知导师" });
    const key = "wavekb:mentor-payment-attempt:student:mentor";
    const value = JSON.stringify({ ownerId: "student", mentorId: "mentor", startedAt: "2026-09-05" });
    localStorage.setItem(key, value);
    act(() => window.dispatchEvent(new StorageEvent("storage", { key, newValue: value })));
    await screen.findByRole("button", { name: "刷新付款状态" });
    expect(screen.queryByRole("button", { name: /复制收款/ })).toBeNull();
    expect(screen.queryByRole("button", { name: "我已付款，通知导师" })).toBeNull();
  });

  it.each(["buyer", "mentor"])("does not carry uncertainty to a different %s", async (scope) => {
    boundary.client.rpc = async () => ({ data: null, error: new Error("fetch failed") });
    const view = checkout();
    fireEvent.click(await readyToPay());
    await screen.findByRole("button", { name: "刷新付款状态" });
    view.unmount(); authenticatedBuyer = scope === "buyer" ? "other" : "student";
    render(<MentorCheckout actorId={authenticatedBuyer} mentorName="导师" offers={[offer]} paymentMethods={[{ ...method, mentor_id: scope === "mentor" ? "other-mentor" : "mentor" }]} returnPath={scope === "mentor" ? "/mentors/other-mentor" : "/mentors/mentor"} />);
    expect(await screen.findByRole("button", { name: "我已付款，通知导师" })).toBeDefined();
  });

  it("reconciles a known local order with its later authoritative declaration", async () => {
    localStorage.setItem("wavekb:mentor-payment-attempt:student:mentor", JSON.stringify({ ownerId: "student", mentorId: "mentor", startedAt: "2026-09-05", orderId: "order" }));
    const view = checkout();
    await screen.findByRole("region", { name: "付款待核对摘要" });
    view.unmount(); claims = [{ ...claim, status: "confirmed" }];
    checkout();
    await screen.findByRole("button", { name: "我已付款，通知导师" });
    expect(localStorage.getItem("wavekb:mentor-payment-attempt:student:mentor")).toBeNull();
  });

  it("retries an unknown response with exactly the same request and displayed quote", async () => {
    const rpc = vi.fn().mockResolvedValueOnce({ data: null, error: { message: "fetch failed" } }).mockImplementation(async () => { claims = [claim]; return { data: { order_id: "order", claim_id: "claim" }, error: null }; });
    boundary.client.rpc = rpc;
    checkout();
    fireEvent.click(await readyToPay());
    await screen.findByRole("button", { name: "核对并重试原付款声明" });
    const marker = JSON.parse(localStorage.getItem("wavekb:mentor-payment-attempt:student:mentor") || "null");
    expect(marker.requestId).toMatch(/^[0-9a-f-]{36}$/i);
    expect(marker.expectedQuote).toEqual({ price_cents: 10000, currency: "USDT", duration_days: 30, weekly_questions: 3 });
    fireEvent.click(screen.getByRole("button", { name: "核对并重试原付款声明" }));
    await screen.findByText("待导师核对");
    expect(rpc.mock.calls[0]).toEqual(rpc.mock.calls[1]);
    expect(localStorage.getItem("wavekb:mentor-payment-attempt:student:mentor")).toBeNull();
  });

  it("re-enables submission after a storage failure before any network write", async () => {
    checkout();
    const button = await readyToPay();
    const store = vi.spyOn(localStorage, "setItem").mockImplementation(() => { throw new Error("QuotaExceededError"); });
    fireEvent.click(button);
    await screen.findByText(/无法保存付款核对标记/);
    expect((screen.getByRole("button", { name: "我已付款，通知导师" }) as HTMLButtonElement).disabled).toBe(false);
    expect(writes).toEqual([]);
    store.mockRestore();
    fireEvent.click(screen.getByRole("button", { name: "我已付款，通知导师" }));
    await screen.findByText("待导师核对");
    expect(writes).toEqual(["submit_manual_mentor_payment"]);
  });

  it("does not preserve uncertainty when the session failed before submitting", async () => {
    checkout();
    const button = await readyToPay();
    boundary.client.auth = { getUser: async () => ({ data: { user: null }, error: null }) };
    fireEvent.click(button);
    await screen.findByRole("button", { name: "重试查询状态" });
    expect(writes).toEqual([]);
    boundary.client.auth = { getUser: async () => ({ data: { user: { id: "student" } }, error: null }) };
    fireEvent.click(screen.getByRole("button", { name: "重试查询状态" }));
    fireEvent.click(await readyToPay());
    await screen.findByText("待导师核对");
    expect(writes).toEqual(["submit_manual_mentor_payment"]);
  });

  it("a definite quote rejection shows useful guidance without a dead-end marker", async () => {
    boundary.client.rpc = async () => ({ data: null, error: { code: "P0001", message: "offer_changed" } });
    checkout();
    fireEvent.click(await readyToPay());
    await screen.findByText(/方案已更新，请联系导师核对已转账金额/);
    expect((screen.getByRole("button", { name: "我已付款，通知导师" }) as HTMLButtonElement).disabled).toBe(false);
    expect(screen.queryByRole("button", { name: "核对并重试原付款声明" })).toBeNull();
    expect(localStorage.getItem("wavekb:mentor-payment-attempt:student:mentor")).toBeNull();
  });

  it("lets the buyer resume a legacy orphan rather than creating another order", async () => {
    orders = [pendingOrder];
    checkout();
    fireEvent.click(await screen.findByRole("button", { name: "已付款，补交原订单声明" }));
    await screen.findByText("待导师核对");
    expect(writes).toEqual(["submit_mentor_payment_claim"]);
  });

  it("requires unpaid confirmation before cancelling a legacy orphan and clearing its checkpoint", async () => {
    orders = [pendingOrder];
    localStorage.setItem("wavekb:mentor-payment-attempt:student:mentor", JSON.stringify({ ownerId: "student", mentorId: "mentor", startedAt: "2026-09-05", orderId: "order" }));
    checkout();
    const button = await screen.findByRole("button", { name: "取消未付款原订单" });
    expect((button as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByRole("checkbox", { name: "我确认此订单从未转账，需要取消" }));
    fireEvent.click(button);
    await screen.findByRole("button", { name: "我已付款，通知导师" });
    expect(writes).toEqual(["cancel_unsubmitted_mentor_order"]);
    expect(localStorage.getItem("wavekb:mentor-payment-attempt:student:mentor")).toBeNull();
  });

  it("does not offer manual declaration or cancellation for hosted-payment orders", async () => {
    orders = [{ ...pendingOrder, payment_provider: "stripe" }];
    checkout();
    await screen.findByText(/不是可补交声明的手工付款订单/);
    expect(screen.queryByRole("button", { name: "已付款，补交原订单声明" })).toBeNull();
    expect(screen.queryByRole("button", { name: "取消未付款原订单" })).toBeNull();
    expect(writes).toEqual([]);
  });

  it("lets a buyer cancel an unbound legacy order only after confirming no transfer", async () => {
    orders = [{ ...pendingOrder, payment_method_id: null, payment_provider: null, provider_order_id: null } as unknown as typeof pendingOrder];
    checkout();
    const button = await screen.findByRole("button", { name: "取消未付款旧订单" });
    expect((button as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByRole("checkbox", { name: "我确认此旧订单从未转账，需要取消" }));
    fireEvent.click(button);
    await screen.findByRole("button", { name: "我已付款，通知导师" });
    expect(writes).toEqual(["cancel_unsubmitted_mentor_order"]);
  });
});

describe("mentor conversation reliability", () => {
  it.each(["refunded", "revoked"] as const)("explains %s without calling it an expiry", (status) => {
    render(<MentorThread actorId="student" thread={{ ...thread, status }} initialMessages={[]} />);
    const input = screen.getByRole("textbox", { name: "发送问题" }) as HTMLTextAreaElement;
    expect(input.disabled).toBe(true);
    expect(input.placeholder).toContain(status === "refunded" ? "退款" : "撤销");
  });

  it("treats elapsed active rights as read-only and offers the same mentor renewal route", () => {
    render(<MentorThread actorId="student" thread={{ ...thread, ends_at: "2026-01-02T00:00:00Z" }} initialMessages={[]} />);
    expect((screen.getByRole("textbox") as HTMLTextAreaElement).disabled).toBe(true);
    expect(screen.queryByText("3 / 3")).toBeNull();
    expect(screen.getByRole("link", { name: /续订/ }).getAttribute("href")).toBe("/mentors/mentor");
  });

  it("refreshes incoming replies and stops all reads after unmount", async () => {
    vi.useFakeTimers();
    const view = render(<MentorThread actorId="student" thread={thread} initialMessages={[]} />);
    messages = [{ id: 2, sender_id: "mentor-owner", message_kind: "reply", body: "这是新回复", created_at: "2026-09-05T00:00:00Z" }];
    await act(async () => { await vi.advanceTimersByTimeAsync(15000); });
    expect(screen.queryByText("这是新回复")).not.toBeNull();
    view.unmount();
    const readsBefore = readCount;
    await act(async () => { await vi.advanceTimersByTimeAsync(30000); });
    expect(readCount).toBe(readsBefore);
  });

  it("keeps the existing mentor reply permission after the student's right expires", () => {
    render(<MentorThread actorId="mentor-owner" thread={{ ...thread, status: "expired" }} initialMessages={[]} />);
    expect((screen.getByRole("textbox", { name: "回复学员" }) as HTMLTextAreaElement).disabled).toBe(false);
  });

  it("lets the mentor request completion and moves the conversation into student review", async () => {
    vi.spyOn(window, "confirm").mockReturnValue(true);
    authenticatedBuyer = "mentor-owner";
    render(<MentorThread actorId="mentor-owner" thread={{ ...thread, status: "expired" }} initialMessages={[]} />);
    fireEvent.change(screen.getByRole("textbox", { name: "结束说明（可选）" }), { target: { value: "约定周期已完成" } });
    fireEvent.click(screen.getByRole("button", { name: "申请结束服务" }));
    await screen.findByText(/结束申请已发送/);
    expect(writes).toContain("request_mentor_service_completion");
  });

  it("lets the student confirm or dispute a mentor completion request", async () => {
    vi.spyOn(window, "confirm").mockReturnValue(true);
    render(<MentorThread actorId="student" thread={{ ...thread, status: "completion_requested", completion_request_note: "约定周期已完成" }} initialMessages={[]} />);
    expect(screen.getByText(/约定周期已完成/)).toBeDefined();
    fireEvent.click(screen.getByRole("button", { name: "确认服务完成" }));
    await screen.findByText(/会话已转为只读/);
    expect(writes).toContain("respond_mentor_service_completion");
    expect(screen.getByPlaceholderText("服务已确认完成，历史消息仍可查看。")).toBeDefined();
    expect((screen.getByRole("textbox", { name: "发送问题" }) as HTMLTextAreaElement).disabled).toBe(true);
  });
});
