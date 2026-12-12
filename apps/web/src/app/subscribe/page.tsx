import { publicPageMetadata } from "@/lib/public-page-metadata";
import CourseOffers from "./course-offers";
import MembershipOffers from "./membership-offers";
import MentorOffers from "./mentor-offers";

type Props = { searchParams: Promise<{ tab?: string | string[] }> };
const catalogs = { subscribe: MembershipOffers, mentors: MentorOffers, courses: CourseOffers };

function catalogKey(tab?: string | string[]): keyof typeof catalogs {
  return tab === "mentors" || tab === "courses" ? tab : "subscribe";
}

export async function generateMetadata({ searchParams }: Props) {
  return publicPageMetadata(catalogKey((await searchParams).tab));
}

export default async function SubscriptionPage({ searchParams }: Props) {
  // Only the selected catalog fetches data. Failures stay isolated to its tab.
  const Offers = catalogs[catalogKey((await searchParams).tab)];
  return <Offers />;
}
