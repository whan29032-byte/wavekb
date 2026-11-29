import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { AcademyCourse, AcademyCourseInstructor, AcademyCourseListing } from "./academy-courses";

function invalidCatalog(): never {
  throw new Error("Invalid public academy course listing");
}

function record(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return invalidCatalog();
  return value as Record<string, unknown>;
}

function list(value: unknown): unknown[] {
  if (!Array.isArray(value)) return invalidCatalog();
  return value;
}

function text(value: unknown): string {
  if (typeof value !== "string") return invalidCatalog();
  return value;
}

function id(value: unknown): string {
  const string = text(value);
  if (!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(string)) return invalidCatalog();
  return string;
}

function integer(value: unknown): number {
  if (typeof value !== "number" || !Number.isSafeInteger(value)) return invalidCatalog();
  return value;
}

function instructor(value: unknown): AcademyCourseInstructor {
  const row = record(value);
  return {
    mentor_id: id(row.mentor_id),
    mentor_name: text(row.mentor_name),
    mentor_headline: text(row.mentor_headline),
    offer_id: id(row.offer_id),
    price_cents: integer(row.price_cents),
    duration_days: integer(row.duration_days),
    weekly_question_limit: integer(row.weekly_question_limit),
  };
}

function course(value: unknown): AcademyCourse {
  const row = record(value);
  return {
    id: id(row.id),
    title: text(row.title),
    description: text(row.description),
    image_url: row.image_url === null ? null : text(row.image_url),
    sort_order: integer(row.sort_order),
    instructors: list(row.instructors).map(instructor),
  };
}

export async function listAcademyCourses(): Promise<AcademyCourseListing> {
  const result = await (await createClient()).rpc("list_academy_courses");
  if (result.error) throw result.error;

  // Only these public fields may cross the server/client boundary.
  const data = record(result.data);
  return {
    courses: list(data.courses).map(course),
    standalone_excluded_offer_ids: list(data.standalone_excluded_offer_ids).map(id),
  };
}
