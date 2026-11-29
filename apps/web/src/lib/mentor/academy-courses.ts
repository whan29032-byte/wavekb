import type { MentorCatalogItem } from "@wavekb/domain";
import { publicSupabaseConfig } from "@/lib/env";
import { COURSE_COVER_FALLBACK, courseCoverSrc } from "./course-images";
import { isPurchasableMentorOffer } from "./offer-eligibility";

export type AcademyCourseInstructor = {
  mentor_id: string;
  mentor_name: string;
  mentor_headline: string;
  offer_id: string;
  price_cents: number;
  duration_days: number;
  weekly_question_limit: number;
};

export type AcademyCourse = {
  id: string;
  title: string;
  description: string;
  image_url: string | null;
  sort_order: number;
  instructors: AcademyCourseInstructor[];
};

export type AcademyCourseListing = {
  courses: AcademyCourse[];
  standalone_excluded_offer_ids: string[];
};

export type CatalogCourse = {
  key: string;
  courseId: string | null;
  title: string;
  description: string;
  coverSrc: string;
  instructors: AcademyCourseInstructor[];
};

function groupedCourseCoverSrc(imageUrl: string | null, courseId: string): string {
  const path = /^\/storage\/v1\/object\/public\/academy-course-covers\/([0-9a-f-]+)\/[A-Za-z0-9_-]+\.(?:jpg|jpeg|png|webp)$/.exec(imageUrl ?? "");
  if (path?.[1] !== courseId) return COURSE_COVER_FALLBACK;
  try {
    const origin = new URL(publicSupabaseConfig().url);
    if (origin.protocol === "https:" || origin.protocol === "http:") return `${origin.origin}${path[0]}`;
  } catch {
    return COURSE_COVER_FALLBACK;
  }
  return COURSE_COVER_FALLBACK;
}

export function buildCourseCatalog(grouped: AcademyCourseListing, legacy: MentorCatalogItem[]): CatalogCourse[] {
  const excluded = new Set(grouped.standalone_excluded_offer_ids);
  const courses = new Map<string, CatalogCourse>();
  // Preserve the RPC's admin ordering for both courses and their eligible instructors.
  for (const course of grouped.courses) {
    if (courses.has(course.id)) continue;
    courses.set(course.id, {
      key: `course/${course.id}`,
      courseId: course.id,
      title: course.title,
      description: course.description,
      coverSrc: groupedCourseCoverSrc(course.image_url, course.id),
      instructors: course.instructors,
    });
  }

  const standalone = legacy.flatMap((mentor) => mentor.offers
    .filter((offer) => !excluded.has(offer.id) && isPurchasableMentorOffer(offer))
    .map((offer) => ({
      key: `offer/${offer.id}`,
      courseId: null,
      title: offer.name,
      description: offer.description,
      coverSrc: courseCoverSrc(offer.image_url, mentor.mentor_id, offer.id),
      instructors: [{
        mentor_id: mentor.mentor_id,
        mentor_name: mentor.display_name,
        mentor_headline: mentor.headline,
        offer_id: offer.id,
        price_cents: offer.price_cents,
        duration_days: offer.duration_days,
        weekly_question_limit: offer.weekly_questions,
      }],
    })));

  return [...courses.values(), ...standalone];
}
