# WaveKB 社交登录

登录页通过 Supabase Auth 接入 Google、Discord、Telegram 和 X。四个入口共用服务端 PKCE 回调。回调核对站内账号状态，已激活 UID 的用户回到登录前的页面，新用户进入现有 UID 激活流程。

## 配置

1. 在对应平台创建 Web OAuth 应用。把 Supabase 提供方显示的回调地址（默认是 `https://<project-ref>.supabase.co/auth/v1/callback`）加入各平台的回调白名单。在各平台取得的密钥只填入 Supabase 的提供方设置。
2. 在 Supabase Authentication → Sign In / Providers 启用所需提供方。

   | 提供方 | 配置 |
   | --- | --- |
   | Google | 启用 Google 并填入 Web 客户端 ID 和密钥。[Google 登录文档](https://supabase.com/docs/guides/auth/social-sign-in/auth-google) |
   | Discord | 启用 Discord 并填入 OAuth2 客户端 ID 和密钥。[Discord 登录文档](https://supabase.com/docs/guides/auth/social-sign-in/auth-discord) |
   | Telegram | 从 BotFather 的 Bot Settings → Web Login 获取凭据并登记回调。创建 OIDC 提供方 `custom:telegram`，发行方 `https://oauth.telegram.org`，范围 `openid profile`，设置 `email_optional: true`。[Telegram 登录文档](https://core.telegram.org/bots/telegram-login) · [Supabase 配置示例](https://supabase.com/docs/guides/self-hosting/self-hosted-custom-oauth-providers#example-telegram) |
   | X | 选择 X / Twitter（OAuth 2.0），并在 X Developer Portal 启用 “Request email from users”。[X OAuth 2.0 文档](https://supabase.com/blog/x-twitter-oauth-2-provider) |

3. 在 Supabase Authentication → URL Configuration → Redirect URLs 中登记 `https://wavekb.com/api/auth/oauth/callback` 和 `https://wavekb.com/api/auth/oauth/verify-email`。隔离的本地验收站使用对应的确切地址。Web 继续使用现有 `NEXT_PUBLIC_SUPABASE_URL`、`NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` 和 `AUTH_GATEWAY_PUBLIC_ORIGIN`。
4. 保持邮箱验证开启。Change Email Address 模板应使用 Supabase 生成的 `{{ .ConfirmationURL }}`。Telegram 等缺少已验证邮箱的新账号会在 UID 激活前收到验证邮件，并在发起验证的浏览器内进入 UID 选择。[Supabase 邮件模板文档](https://supabase.com/docs/guides/auth/auth-email-templates)
5. 从登录页逐个试授权。用已激活账号检查回跳到原页面，带查询参数的目标也应恢复。用新账号检查邮箱验证和 UID 激活，用取消授权检查登录页提示。

Supabase 的社交身份用于登录 WaveKB。Discord 社区帐号绑定仍走站内原有的绑定流程。
