import type { Metadata } from "next";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { Button, Field, FieldMessage, Input, Label } from "@wavekb/ui";
import { AuthCard } from "@/components/auth-card";
import { UidActivationForm } from "@/components/uid-activation-form";
import { requireCurrentUser } from "@/lib/auth/dal";
import { createClient } from "@/lib/supabase/server";
import { safeReturnPath } from "@/lib/auth/forms";
import { SOCIAL_EMAIL_PATH } from "@/lib/auth/social";

export const metadata: Metadata = { title: "激活 UID" };

export default async function ActivateUidPage({ searchParams }: {
  searchParams: Promise<{ next?: string | string[]; email?: string | string[] }>;
}) {
  const query = await searchParams;
  const next = typeof query.next === "string" ? safeReturnPath(query.next) : "/community/idea_sharing";
  const user = await requireCurrentUser(`/activate-uid?next=${encodeURIComponent(next)}`);
  const supabase = await createClient();
  const profile = await supabase.from("profiles").select("public_uid").eq("id", user.id).maybeSingle();
  if (profile.data?.public_uid != null) redirect(next);
  if (!user.email || !user.email_confirmed_at) {
    const sent = query.email === "sent";
    const error = query.email === "invalid" ? "请输入有效邮箱。"
      : query.email === "expired" ? "验证链接已失效，请重新发送验证邮件。"
        : query.email === "unavailable" ? "验证邮件未能发送。请检查地址，或稍后再试。" : undefined;
    return (
      <AuthCard title="验证邮箱" description="验证邮箱后，就能选择你的公开 UID。">
        <form action={SOCIAL_EMAIL_PATH} method="post" className="grid gap-5">
          <input type="hidden" name="next" value={next} />
          <Field>
            <Label htmlFor="activation-email">邮箱</Label>
            <Input id="activation-email" name="email" type="email" autoComplete="email" maxLength={254} required />
          </Field>
          {sent ? <p role="status" className="text-sm leading-relaxed text-muted-foreground">验证邮件已发送。请在这个浏览器打开邮件里的链接。</p> : null}
          {error ? <FieldMessage role="alert">{error}</FieldMessage> : null}
          <Button type="submit">{sent ? "重新发送验证邮件" : "发送验证邮件"}</Button>
        </form>
      </AuthCard>
    );
  }
  return (
    <AuthCard title="选择你的 UID" description="这是你在学园都市的公开登录号码。四个候选号码会为当前账号临时保留。">
      <Suspense fallback={<p className="rounded-lg bg-muted px-4 py-3 text-sm text-muted-foreground">正在生成候选 UID</p>}>
        <UidActivationForm />
      </Suspense>
    </AuthCard>
  );
}
