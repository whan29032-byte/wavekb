import { DiscordLogo, GoogleLogo, TelegramLogo, XLogo } from "@phosphor-icons/react/dist/ssr";
import { Button } from "@wavekb/ui";
import { safeReturnPath } from "@/lib/auth/forms";
import { SOCIAL_PROVIDERS, SOCIAL_START_PATH, type SocialProvider } from "@/lib/auth/social";
import { publicSupabaseConfig } from "@/lib/env";

const providerLogos = {
  google: GoogleLogo,
  discord: DiscordLogo,
  "custom:telegram": TelegramLogo,
  x: XLogo,
} satisfies Record<SocialProvider, typeof GoogleLogo>;

export function SocialLoginForm({ returnPath, error }: { returnPath?: string; error?: string }) {
  const { configured } = publicSupabaseConfig();
  return (
    <form action={SOCIAL_START_PATH} method="post" className="grid gap-3 border-t border-border-subtle pt-5">
      <input name="next" type="hidden" value={safeReturnPath(returnPath)} />
      <h2 id="social-login-heading" className="text-sm font-semibold text-muted-foreground">使用社交账号登录</h2>
      {error ? <p role="alert" className="text-sm leading-relaxed text-destructive">{error}</p> : null}
      <div role="group" aria-labelledby="social-login-heading" className="grid grid-cols-2 gap-2">
        {SOCIAL_PROVIDERS.map(({ id, label }) => {
          const Logo = providerLogos[id];
          return (
            <Button key={id} type="submit" name="provider" value={id} variant="secondary" disabled={!configured} className="min-w-0 px-2">
              <Logo aria-hidden="true" focusable="false" size={18} />
              <span className="min-w-0">{label}</span>
            </Button>
          );
        })}
      </div>
      {!configured ? <p className="text-sm text-muted-foreground">此环境尚未配置社交登录。</p> : null}
    </form>
  );
}
