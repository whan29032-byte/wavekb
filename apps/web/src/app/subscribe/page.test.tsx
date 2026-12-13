import { expect, it, vi } from "vitest";
import SubscriptionPage, { generateMetadata } from "./page";
import MembershipOffers from "./membership-offers";
import MentorOffers from "./mentor-offers";
import CourseOffers from "./course-offers";

vi.mock("./membership-offers", () => ({ default: () => null }));
vi.mock("./mentor-offers", () => ({ default: () => null }));
vi.mock("./course-offers", () => ({ default: () => null }));

it.each([
  { tab: undefined, view: MembershipOffers, canonical: "/subscribe" },
  { tab: "mentors", view: MentorOffers, canonical: "/subscribe?tab=mentors" },
  { tab: "courses", view: CourseOffers, canonical: "/subscribe?tab=courses" },
  { tab: ["courses", "mentors"], view: MembershipOffers, canonical: "/subscribe" },
  { tab: "unknown", view: MembershipOffers, canonical: "/subscribe" },
  { tab: ["mentors", "plans"], view: MembershipOffers, canonical: "/subscribe" },
])("selects one catalog and its matching canonical URL for $tab", async ({ tab, view, canonical }) => {
  const props = { searchParams: Promise.resolve({ tab }) };
  expect((await SubscriptionPage(props)).type).toBe(view);
  const metadata = await generateMetadata(props);
  expect(String(metadata.alternates?.canonical).endsWith(canonical)).toBe(true);
});
