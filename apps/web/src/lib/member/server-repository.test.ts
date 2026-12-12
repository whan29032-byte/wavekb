import { beforeEach, expect, it, vi } from "vitest";
import { getMemberProfileByUid } from "./server-repository";

const db = vi.hoisted(() => ({ rpc: vi.fn(), from: vi.fn() }));
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => db }));

const uid = 12345;
const profile = {
  id: "11111111-1111-4111-8111-111111111111", public_uid: uid,
  display_name: "记录者", bio: "原始资料", role: "member", cover_style: "paper",
};
const tags = { id: profile.id, public_uid: uid, markets: ["黄金"], timeframes: ["4小时"] };

function publicLookup() {
  const query = { select: vi.fn().mockReturnThis(), eq: vi.fn().mockReturnThis(), maybeSingle: vi.fn() };
  db.rpc.mockReturnValueOnce(query);
  return query;
}

beforeEach(() => { vi.resetAllMocks(); });

it("supplements only the requested member's public tags, without merging other fields", async () => {
  db.rpc.mockResolvedValueOnce({ data: [profile], error: null });
  const query = publicLookup();
  query.maybeSingle.mockResolvedValue({ data: { ...tags, bio: "other", role: "admin", private_note: "hidden" }, error: null });
  expect(await getMemberProfileByUid(uid)).toEqual({ ...profile, markets: tags.markets, timeframes: tags.timeframes });
  expect(db.rpc.mock.calls).toEqual([
    ["search_profile_by_uid", { p_uid: uid }],
    ["get_public_profiles", { p_ids: [profile.id] }],
  ]);
  expect(query.select).toHaveBeenCalledExactlyOnceWith("id,public_uid,markets,timeframes");
  expect(query.eq).toHaveBeenCalledExactlyOnceWith("public_uid", uid);
  expect(db.from).not.toHaveBeenCalled();
});

it.each(["markets", "timeframes"] as const)("queries only the missing %s and preserves the other empty list", async (key) => {
  const present = key === "markets" ? "timeframes" : "markets";
  const existing = { ...profile, [present]: [] };
  db.rpc.mockResolvedValueOnce({ data: existing, error: null });
  const query = publicLookup();
  query.maybeSingle.mockResolvedValue({ data: tags, error: null });
  expect(await getMemberProfileByUid(uid)).toEqual({ ...existing, [key]: tags[key] });
  expect(query.select).toHaveBeenCalledExactlyOnceWith(`id,public_uid,${key}`);
});

it("skips the supplement when both fields are present, even if empty", async () => {
  const complete = { ...profile, markets: [], timeframes: [] };
  db.rpc.mockResolvedValueOnce({ data: [complete], error: null });
  expect(await getMemberProfileByUid(uid)).toEqual(complete);
  expect(db.rpc).toHaveBeenCalledTimes(1);
});

it.each([
  { data: [] }, { data: null }, { data: [{ ...profile, public_uid: 54321 }] }, { data: [{ ...profile, id: "" }] },
])("does not look up another account when the first identity is missing or mismatched", async ({ data }) => {
  db.rpc.mockResolvedValueOnce({ data, error: null });
  expect(await getMemberProfileByUid(uid)).toBeNull();
  expect(db.rpc).toHaveBeenCalledTimes(1);
});

it.each([
  { data: null, error: null },
  { data: tags, error: { code: "42501" } },
  { data: { ...tags, id: "another" }, error: null },
  { data: { ...tags, public_uid: 56789 }, error: null },
  { data: { ...tags, markets: ["黄金", 123], timeframes: "4小时" }, error: null },
])("keeps the original profile on a missing, failed, malformed or mismatched supplement", async (result) => {
  db.rpc.mockResolvedValueOnce({ data: [profile], error: null });
  publicLookup().maybeSingle.mockResolvedValueOnce(result);
  expect(await getMemberProfileByUid(uid)).toEqual(profile);
  expect(db.rpc).toHaveBeenCalledTimes(2);
  expect(db.from).not.toHaveBeenCalled();
});

it("keeps the original profile on a network error without a broader retry", async () => {
  db.rpc.mockResolvedValueOnce({ data: [profile], error: null });
  publicLookup().maybeSingle.mockRejectedValueOnce(new Error("network unavailable"));
  expect(await getMemberProfileByUid(uid)).toEqual(profile);
  expect(db.rpc).toHaveBeenCalledTimes(2);
  expect(db.from).not.toHaveBeenCalled();
});

it("keeps the anonymous public profile and public identity queries unchanged", async () => {
  db.rpc.mockResolvedValueOnce({ data: null, error: { code: "42501" } });
  const basic = publicLookup();
  basic.maybeSingle.mockResolvedValue({ data: tags, error: null });
  publicLookup().maybeSingle.mockResolvedValue({ data: { role: "member", nameplate_style: "rainbow" }, error: null });
  expect(await getMemberProfileByUid(uid)).toMatchObject({ ...tags, nameplate_style: "rainbow", cover_url: null });
  expect(basic.eq).toHaveBeenCalledExactlyOnceWith("public_uid", uid);
  expect(db.rpc.mock.calls).toEqual([
    ["search_profile_by_uid", { p_uid: uid }],
    ["get_public_profiles", { p_ids: null }],
    ["get_public_post_profiles", { p_ids: [profile.id] }],
  ]);
  expect(db.from).not.toHaveBeenCalled();
});
