# Academy City Sitewide UI Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the existing WaveKB presentation throughout with the Academy City design, default deep blue, with the same new UI in light mode.

**Architecture:** Preserve the Next.js routes, content and data boundaries. Build on the existing Academy shell, appearance setting and shared UI tokens, with separate display, reading and operations treatments. Deliver the home and actual knowledge article as the first approval checkpoint; apply the approved treatment to remaining templates afterwards.

**Tech Stack:** Next.js 16, React, CSS custom properties, Tailwind, `@wavekb/ui`, Vitest, Playwright, Storybook.

**Spec:** [2026-11-28-academy-sitewide-ui-design.md](../specs/2026-11-28-academy-sitewide-ui-design.md)

## Global Constraints

- 默认深蓝，保留浅色切换。深蓝与浅色都属于新版 UI。
- 已保存的明亮、深色或跟随系统原样读取，不覆盖、不迁移存储键。保留配色、自定义强调色、减少动态效果和现有 `wavekb:appearance:v1`。
- 以现有 Academy City 商业页面和用户提供的蓝色霓虹字标为基准。真实内容、目录、已有路由、认证、权限、订单和支付流程保持不变。
- 最新视觉反馈：仅桌面 `/courses` 保留深蓝左栏。全站普通顶栏的「订阅」进入 `/courses`；课程里的左栏子入口继续分别打开 VIP 订阅、课程与导师目录。
- 不新增数据库迁移，不更改支付 API，不复制演示内容进真实网站。多导师功能独立于本计划；首次 UI 预览不等待线上迁移。
- 先本地验收，不推送或部署。保留原工作树的用户改动、截图和其他计划；以文件清单限定候选分支的资产导入。

## Review Focus

- A browser with light system colors and no saved settings must start dark on the first paint, while a saved `system` value must still follow system.
- Opening the appearance menu near the bottom of a fixed sidebar or at 320px must keep its controls reachable and restore focus.
- Long Chinese headings and reference links must remain readable at 200% zoom with no landscape in the article body and one usable primary landmark.
- The authenticated admin shell must expose one navigation and the appearance switcher; a visitor to an admin URL must not receive privileged links.
- An offline fallback without cached assets must still render legible branding and retry, without touching the saved appearance or cache boundaries.

---

### Task 0: Prepare the safe preview candidate

**Files:** Existing spec/plan; declared logo asset and branding changes in `apps/web/src/app/{apple-icon,icon,opengraph-image}.tsx`, `globals.css`, `components/academy-brand.tsx` and its test, `lib/academy-logo.ts` and `lib/academy-logo-image.tsx`; `docs/design-system/FOUNDATION.md`.

**Interfaces:** A new worktree `codex/academy-sitewide-ui` based on verified Academy checkpoint `73399b6`, with the exact user-approved PNG visible on the candidate only, and a fresh local baseline report.

- [ ] Read root and Web `AGENTS.md`, the design-system guides they name, and the relevant bundled Next docs before changing frontend code. Use the worktree skill; resolve the source and candidate roots and record the SHA and local dependency status.
- [ ] Inspect Git status and selectively import the listed branding edits plus the plan, including just `apps/web/public/images/brand/academy-city-neon-logo.png` from the new binary assets. Test its SHA-256 equals `47e35e4fb9f0942a0a6701040a49dd306694b868bd4d15c4082ac95375825215`. Never bulk import scratch files, checkout another ref in the active worktree, or reload the existing Storybook instance in place.
- [ ] Run `pnpm test:web src/components/academy-brand.test.tsx src/lib/appearance.test.ts src/lib/appearance-bootstrap.test.ts src/app/layout.test.tsx` in the candidate. Record failures from the baseline and commit only verified branding intake and the plan on the candidate. The release merge into updated main is not part of this preview task.

### Task 1: Set dark default and preserve existing appearance end-to-end

**Files:** Modify `apps/web/src/lib/appearance.ts`, `appearance-bootstrap.ts` and both tests; `apps/web/src/components/appearance-settings.tsx`; `apps/web/src/app/layout.tsx`, `layout.test.tsx`, `globals.css`; create `apps/web/e2e/academy-appearance.spec.ts`.

**Interfaces:** Keep `AppearanceMode = "system" | "light" | "dark"`, `DEFAULT_APPEARANCE`, `normalizeAppearance(input): AppearanceSettings`, `applyAppearance(settings): void`, `APPEARANCE_BOOTSTRAP`, `AppearanceSettings()` and their existing contracts. Descendants use the existing root data attributes and semantics, not a new local theme store.

- [ ] Add `defaults to dark only if no valid stored mode exists`: assert dark for no/invalid value and exact `light`, `dark`, `system` preservation, including a palette-only change serialized by the old menu. Extend bootstrap parity tests with invalid JSON and storage throws. Add browser cases: first paint in OS-light context with no setting uses dark; OS-light/OS-dark respect stored system; saved light survives link navigation, refresh and a second tab; reset returns to dark, and storage-disabled users can switch in-session.
- [ ] Run `pnpm test:web src/lib/appearance.test.ts src/lib/appearance-bootstrap.test.ts src/app/layout.test.tsx`; expect failures on no valid stored mode.
- [ ] Implement a single source of defaults and validation for HTML, bootstrap and client. Apply an SSR dark fallback without overwriting an existing parsed value before first paint. Keep the current settings panel, reduced motion and custom palette; do not rerender/remount transactional content on a theme change. Resolve explicit light/dark and system mode for both root and Academy semantic colors.
- [ ] Run the focused Web tests and `pnpm --filter @wavekb/web exec playwright test -c playwright.config.ts academy-appearance.spec.ts` against loopback only; expect PASS. Commit just the appearance contract.

### Task 2: Show the actual home and article in both modes

**Files:** Modify `apps/web/src/components/academy-navigation.ts`, `site-navigation.tsx`, `mobile-navigation.tsx` and its test, `site-header.tsx` and its test, `site-footer.tsx`, `academy-page-shell.tsx`, `appearance-settings.tsx`, `apps/web/src/app/globals.css`, `apps/web/src/app/page.tsx`, `apps/web/src/app/knowledge/[id]/page.tsx` and existing test. Create `apps/web/e2e/academy-sitewide-preview.spec.ts`.

**Interfaces:** Use a single header with the exact course workspace route marker; share public vs. course menus across desktop/mobile. The public header includes `/knowledge` and `/community/idea_sharing` plus 「订阅」 pointing to `/courses`; only desktop `/courses` has the fixed local rail. Extend `AcademyPageShell` via `variant?: "display" | "reading" | "operations"` (default `"display"` for existing callers) and keep optional slots unchanged. Use the existing real pages `/` and `/knowledge/unit-ewp-method-nominal-vs-real` for the preview.

- [ ] Add browser tests for each route: `expect(...getByRole("main")).toHaveCount(1)`; the skip link points to that landmark; home exposes knowledge/community destinations and decorative lake, article retains real heading, content, links and image/reading interactions with no lake behind the body. At 320px and desktop Rail-bottom position, assert the appearance menu's mode controls remain in the viewport or scrollable within it and Escape returns focus. At 200% using browser zoom or equivalent reduced CSS viewport, assert long Chinese headings and source-link affordances stay operable.
- [ ] Run `pnpm test:web src/components/site-header.test.tsx src/components/mobile-navigation.test.tsx src/app/knowledge` and the preview spec; expect new shell assertions to fail on the old presentation.
- [ ] Implement shared nav/shell variants with existing Button/Card and semantic tokens, slotting the original home text, counts, community links and directory data into the design. Update article layout, not source content, section IDs, anchors or generated paths. Remove duplicate page-level `main` when the root owns it, preserve heading and source semantics. Use the existing lake and crisp branded logo pad in light mode. Anchor the appearance panel to usable visual viewport space, flip/reposition where needed, and keep both focus and scrolling intact.
- [ ] Run focused Web/Chromium and existing `knowledge-reading-content.spec.ts` regression on loopback; build the Next app for preview. Save desktop dark/light for both real routes and narrow examples (320/390px) as local screenshot artifacts; confirm contrast, theme persistence and no external live writes. Commit the candidate preview. **Stop at this checkpoint to show the user the four screenshots and interactive local routes; wait for visual approval before broad rollout.**

### Task 3: Roll out marketing, reading and account templates

**Files:** `apps/web/src/components/academy-page-shell.tsx`, `academy-catalog-shell.tsx` and `globals.css`; route templates under `apps/web/src/app/{membership,courses,mentors,tools,knowledge,research,community,account,member,messages,friends,rewards,leaderboard}/` plus `login/page.tsx`, `register/page.tsx`, `recover/page.tsx`, `activate-uid/page.tsx`, `account-restricted/page.tsx`, `privacy/page.tsx`, `terms/page.tsx`. Extend `apps/web/e2e-ui/academy-commerce.spec.ts`; create `apps/web/e2e/academy-sitewide-routes.spec.ts`.

**Interfaces:** Consume the shared semantic variables and shell variants. Route inventory records a single approved variant per public/account template; dynamic pages share the verified template; data loaders and action contracts are untouched.

- [ ] Add a route inventory by source template to sitewide QA with readable representative URLs for each family. Add tests verifying light for existing membership/course/mentor layout and one switch with an in-progress demo purchase: selected plan/network and input remain. Verify a community page, article subroute, login with safe next target, and signed-in/guest navigation retain their links/states; cover empty, loading and error fixture variants.
- [ ] Run the new browser assertions first and identify routes still using the old shell/hard-coded commercial colors. Keep existing commerce purchase and accessibility assertions green apart from expected design deltas.
- [ ] Migrate public and signed-in presentation grouped by template, not rewriting the data sources or hiding original navigation. Apply display style to storefronts, reading to article/forum content, and operations to forms/inboxes. Preserve ownership/acquisition state and physical contrast for readable order status in both modes.
- [ ] Run storybook browser suite plus focused real-route tests in local fixtures; expect PASS. Commit template families separately, each with its route evidence.

### Task 4: Update dense tools, tutoring and administrator shell

**Files:** `apps/web/src/app/admin/layout.tsx`, `apps/web/src/components/admin-navigation.tsx`, `site-header.tsx`, `appearance-settings.tsx`, `apps/web/src/app/globals.css`; existing route templates in `apps/web/src/app/{admin,workbench,tutoring,mentor/manage}/`; create `apps/web/e2e/academy-admin-shell.spec.ts`.

**Interfaces:** The existing admin layout emits `data-academy-admin-shell="authorized"` from the already verified actor; the authorized shell has `AdminNavigation`, a public-site return link and the same `AppearanceSettings`, not public plus admin sidebars. Guest and unauthorized branches keep their existing public shell, status/redirect and access checks.

- [ ] Add fixture tests: authorized admin has one primary visible menu on desktop/mobile, appearance can switch and persist, no stacked table clipping, and the return link goes to `/`. Guests and unauthorized accounts never see admin links and retain public navigation and the existing login redirect/access-denied behavior. Assert trading tool and tutoring controls/table/chart remain usable in both modes with their existing action/zoom behavior.
- [ ] Run the tests and isolate existing doubled nav/token failures before editing. Implement the server-verified state marker and root layout styles that hide the public navigation only in authorized mode. Retain the account and preference affordances, focus restore and same root main. Update working surfaces with operations tokens; no change to access logic or table/chart data.
- [ ] Run the relevant current admin/workbench suites and new fixture tests without a production account. Expect PASS, commit isolated operation-shell changes.

### Task 5: Offline and whole-site acceptance

**Files:** `apps/web/public/offline.html`, `apps/web/public/sw.js`, `apps/web/src/test/service-worker.test.ts`; route audit evidence and `docs/design-system/{FOUNDATION,TOKENS,ACCEPTANCE_REPORT}.md` plus `project-profile.yaml`. Do not create a parallel source of design truth.

**Interfaces:** Standalone branded deep-blue offline fallback, identical bytes in standalone asset and embedded worker string; no dependence on online assets or a preference write. Site-wide route matrix and local acceptance report with supported modes and untested checks.

- [ ] Extend service-worker test for branded readable offline document, retry link usable without external assets, identical embedded HTML bytes, no saved theme writes and unchanged protected URL/cache boundaries. Run `pnpm test:web src/test/service-worker.test.ts` to see the relevant old fallback fail.
- [ ] Make the minimal fallback styling/brand change and sync the existing embedded HTML, keeping the worker policy untouched; run its unit/browser regressions.
- [ ] Collect both-mode real/purpose-built fixture screenshots at 320/390/768/1440px for every template family. Verify meaningful focus and contrast, appearance switch and no hidden nav/essential controls, existing route/data/real-order contract unchanged; distinguish tests, manual checks and unverified platforms.
- [ ] Run `pnpm typecheck`, `pnpm lint`, `pnpm test:web`, `pnpm build`, `pnpm storybook:build`, focused Chromium and release-contract checks on the integrated candidate when available. Update the acceptance report and old light-first docs to match the approved default; hold release on any known migration/checkout blocker. Commit only local acceptance evidence; no production actions.
