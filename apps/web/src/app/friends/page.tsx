import { PageHeader } from "@wavekb/ui";
import type { Metadata } from "next";
import { FriendDirectory } from "@/components/friend-directory";
import { requireCurrentUser } from "@/lib/auth/dal";

export const metadata: Metadata = { title: "好友" };

export default async function FriendsPage() {
  await requireCurrentUser("/friends");
  return (
    <main className="academy-page academy-page--compact">
      <PageHeader title="好友" description="处理好友请求，查看公开主页或发起私聊。" />
      <FriendDirectory />
    </main>
  );
}
