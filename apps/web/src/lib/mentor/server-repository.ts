import "server-only";
import type {
  MentorAccess,
  MentorCatalogItem,
  MentorMessage,
  MentorPaymentClaim,
  MentorPaymentMethod,
  MentorSettings,
  MentorStudent,
  MentorThread,
} from "@wavekb/domain";
import type { MentorAvailability } from "./offer-eligibility";
import { publicSupabaseConfig } from "@/lib/env";
import { parseMembershipCatalog } from "@/lib/membership/commerce-types";
import { createClient } from "@/lib/supabase/server";

function isUuid(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

export async function listMentorCatalog(): Promise<MentorCatalogItem[]> {
  if (!publicSupabaseConfig().configured) return [];
  const client = await createClient();
  const result = await client.rpc("list_mentor_catalog");
  if (result.error) throw result.error;
  return (result.data ?? []) as MentorCatalogItem[];
}

// The existing payment RPC filters by active profile, owner, network and address.
// Project just one ID on the server. Never send settlement details to catalog clients.
export async function mentorAvailability(mentorIds: string[]): Promise<MentorAvailability> {
  const ids = [...new Set(mentorIds.filter(isUuid))];
  const result: MentorAvailability = Object.fromEntries(ids.map((id) => [id, "unknown"]));
  if (!ids.length) return result;
  const client = await createClient().catch(() => null);
  if (!client) return result;
  // Limit parallel requests when several courses share instructors.
  const deadline = AbortSignal.timeout(2500);
  for (let i = 0; i < ids.length && !deadline.aborted; i += 4) {
    await Promise.all(ids.slice(i, i + 4).map(async (id) => {
      try {
        const { data, error } = await client.rpc("list_mentor_payment_methods", { p_mentor_id: id })
          .select("id").limit(1).abortSignal(deadline);
        result[id] = error || !Array.isArray(data) ? "unknown"
          : !data.length ? "closed" : typeof data[0]?.id === "string" && isUuid(data[0].id) ? "open" : "unknown";
      } catch {
        result[id] = "unknown";
      }
    }));
  }
  return result;
}

export async function getMentorDetail(mentorId: string): Promise<MentorCatalogItem | null> {
  if (!isUuid(mentorId) || !publicSupabaseConfig().configured) return null;
  const client = await createClient();
  const result = await client.rpc("get_mentor_detail", { p_mentor_id: mentorId });
  if (result.error) throw result.error;
  return ((result.data ?? [])[0] as MentorCatalogItem | undefined) ?? null;
}

export async function isAcademyCourseOfferAvailable(courseId: string, mentorId: string, offerId: string): Promise<boolean> {
  if (![courseId, mentorId, offerId].every(isUuid) || !publicSupabaseConfig().configured) return false;
  const result = await (await createClient()).rpc("academy_course_offer_available", {
    p_course_id: courseId, p_mentor_id: mentorId, p_offer_id: offerId,
  });
  if (result.error) throw result.error;
  return result.data === true;
}

export async function getMentorCatalogDiscountPlans() {
  if (!publicSupabaseConfig().configured) return [];
  const result = await (await createClient()).rpc("list_membership_catalog");
  if (result.error) throw result.error;
  return parseMembershipCatalog(result.data).plans;
}

export async function listMyMentorAccess(): Promise<MentorAccess[]> {
  const client = await createClient();
  const result = await client.rpc("list_my_mentor_access");
  if (result.error) throw result.error;
  return (result.data ?? []) as MentorAccess[];
}

// Keep the match local to the student's own access list. A mentor may have multiple renewals.
export async function tutoringThreadsByOrder(studentId: string, access: Pick<MentorAccess, "entitlement_id" | "thread_id">[]): Promise<Record<string, string>> {
  if (!access.length) return {};
  const threads = new Map(access.map((row) => [row.entitlement_id, row.thread_id]));
  const client = await createClient();
  const { data, error } = await client.from("mentor_entitlements").select("id,order_id")
    .eq("student_id", studentId).abortSignal(AbortSignal.timeout(2500));
  if (error) throw error;
  return Object.fromEntries((data ?? []).flatMap(({ id, order_id }) => {
    const thread = threads.get(id);
    return thread && order_id ? [[order_id, thread]] : [];
  }));
}

export async function listMentorPaymentMethods(mentorId: string): Promise<MentorPaymentMethod[]> {
  if (!isUuid(mentorId)) return [];
  const client = await createClient();
  const result = await client.rpc("list_mentor_payment_methods", { p_mentor_id: mentorId });
  if (result.error) throw result.error;
  return (result.data ?? []) as MentorPaymentMethod[];
}

export async function getMentorThread(threadId: string): Promise<MentorThread | null> {
  if (!isUuid(threadId)) return null;
  const client = await createClient();
  const result = await client.rpc("get_mentor_thread", { p_thread_id: threadId });
  if (result.error) throw result.error;
  return ((result.data ?? [])[0] as MentorThread | undefined) ?? null;
}

export async function listMentorMessages(threadId: string): Promise<MentorMessage[]> {
  if (!isUuid(threadId)) return [];
  const client = await createClient();
  const result = await client.rpc("list_mentor_messages", { p_thread_id: threadId });
  if (result.error) throw result.error;
  return (result.data ?? []) as MentorMessage[];
}

export async function getMyMentorSettings(): Promise<MentorSettings | null> {
  const client = await createClient();
  const result = await client.rpc("get_my_mentor_settings");
  if (result.error) throw result.error;
  const value = Array.isArray(result.data) ? result.data[0] : result.data;
  return (value as MentorSettings | null) ?? null;
}

export async function listMyMentorStudents(): Promise<MentorStudent[]> {
  const client = await createClient();
  const result = await client.rpc("list_my_mentor_students");
  if (result.error) throw result.error;
  return (result.data ?? []) as MentorStudent[];
}

export async function listMyMentorPaymentClaims(): Promise<MentorPaymentClaim[]> {
  const client = await createClient();
  const result = await client.rpc("list_my_mentor_payment_claims");
  if (result.error) throw result.error;
  return (result.data ?? []) as MentorPaymentClaim[];
}
