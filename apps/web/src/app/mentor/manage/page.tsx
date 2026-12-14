import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, ShieldCheck } from "@phosphor-icons/react/dist/ssr";
import { Button, PageHeader } from "@wavekb/ui";
import { MentorManagement } from "@/components/mentor-management";
import { requireActiveMember } from "@/lib/auth/dal";
import { getMyMentorSettings, listMyMentorPaymentClaims, listMyMentorStudents } from "@/lib/mentor/server-repository";

export const metadata: Metadata = { title: "导师服务管理" };

export default async function MentorManagePage() {
  await requireActiveMember("/mentor/manage");
  const settings = await getMyMentorSettings();
  if (!settings?.profile) {
    return <main className="mx-auto grid max-w-3xl gap-5 px-4 py-16 md:px-6"><ShieldCheck aria-hidden size={34} weight="duotone" className="text-primary" /><h1 className="text-2xl font-semibold">当前账号没有导师资料</h1><p className="text-sm leading-6 text-muted-foreground">管理员需要先创建并绑定导师资料。此页面不会自行提升账号权限。</p><Button asChild variant="secondary" className="w-fit"><Link href="/subscribe?tab=mentors"><ArrowLeft aria-hidden size={17} />返回导师目录</Link></Button></main>;
  }
  const [students, claims] = await Promise.all([listMyMentorStudents(), listMyMentorPaymentClaims()]);
  return <main className="academy-page"><PageHeader title="服务与收款管理" eyebrow="导师中心" description="管理公开方案、收款方式、付款核对和学员会话。历史订单不会因停用方案而删除。" actions={<Button asChild variant="secondary"><Link href="/subscribe?tab=mentors">查看公开导师页</Link></Button>} /><MentorManagement initialSettings={settings} initialStudents={students} initialClaims={claims} /></main>;
}
