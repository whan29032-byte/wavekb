import type { CatalogCourse } from "./academy-courses";

export type CourseSelection = { course?: string; offer?: string };

export function catalogPath({ course, offer }: CourseSelection) {
  const query = new URLSearchParams({ tab: "courses" });
  if (course) query.set("course", course);
  if (offer) query.set("offer", offer);
  return `/subscribe?${query}`;
}

// The URL can only reference a currently published course and one of its own offers.
export function resolveSelection(courses: CatalogCourse[], { course, offer }: CourseSelection) {
  const index = course !== undefined
    ? courses.findIndex(item => item.courseId === course)
    : offer !== undefined
      ? courses.findIndex(item => !item.courseId && item.instructors.some(option => option.offer_id === offer))
      : 0;
  const item = courses[index];
  const instructor = offer !== undefined
    ? item?.instructors.find(option => option.offer_id === offer)
    : item?.instructors[0];
  if (!item || (offer !== undefined && !instructor)) return null;
  return { index, item, instructor };
}
