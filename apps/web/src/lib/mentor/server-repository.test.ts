import { beforeEach, expect, it, vi } from "vitest";
import { mentorAvailability, tutoringThreadsByOrder } from "./server-repository";

const { rpc, from } = vi.hoisted(() => ({ rpc: vi.fn(), from: vi.fn() }));
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => ({ rpc, from }) }));

const ids = [1, 2, 3, 4, 5].map(n => `00000000-0000-4000-8000-00000000000${n}`);
beforeEach(() => { rpc.mockReset(); from.mockReset(); });

it("projects only an ID per distinct mentor and distinguishes invalid responses from no methods", async () => {
  const abortSignal = vi.fn()
    .mockResolvedValueOnce({ data: [{ id: ids[2], account_value: "private" }], error: null })
    .mockResolvedValueOnce({ data: [], error: null })
    .mockResolvedValueOnce({ data: [], error: { message: "unavailable" } })
    .mockResolvedValueOnce({ data: [{ id: "invalid" }], error: null })
    .mockRejectedValueOnce(new Error("timeout"));
  const limit = vi.fn(() => ({ abortSignal }));
  const select = vi.fn(() => ({ limit }));
  rpc.mockReturnValue({ select });
  await expect(mentorAvailability(["invalid", ids[0], ...ids])).resolves.toEqual({
    [ids[0]]: "open", [ids[1]]: "closed", [ids[2]]: "unknown", [ids[3]]: "unknown", [ids[4]]: "unknown",
  });
  expect(rpc.mock.calls).toEqual(ids.map(id => ["list_mentor_payment_methods", { p_mentor_id: id }]));
  expect(select.mock.calls).toEqual(ids.map(() => ["id"]));
  expect(limit.mock.calls).toEqual(ids.map(() => [1]));
  expect(new Set(abortSignal.mock.calls.map(([signal]) => signal)).size).toBe(1);
});

it("maps renewals by their individual entitlement and limits the lookup to this student", async () => {
  const abortSignal = vi.fn().mockResolvedValue({ error: null, data: [
    { id: "new", order_id: "renewal" }, { id: "other", order_id: "hidden" }, { id: "old", order_id: "original" },
  ] });
  const eq = vi.fn(() => ({ abortSignal }));
  const select = vi.fn(() => ({ eq }));
  from.mockReturnValue({ select });
  await expect(tutoringThreadsByOrder("student", [
    { entitlement_id: "old", thread_id: "history" }, { entitlement_id: "new", thread_id: "current" },
  ])).resolves.toEqual({ original: "history", renewal: "current" });
  expect(from).toHaveBeenCalledExactlyOnceWith("mentor_entitlements");
  expect(select).toHaveBeenCalledExactlyOnceWith("id,order_id");
  expect(eq).toHaveBeenCalledExactlyOnceWith("student_id", "student");
});

it("issues no lookup for an empty access list or invalid catalog ids", async () => {
  await expect(mentorAvailability(["bad id"])).resolves.toEqual({});
  await expect(tutoringThreadsByOrder("student", [])).resolves.toEqual({});
  expect(rpc).not.toHaveBeenCalled();
  expect(from).not.toHaveBeenCalled();
});
