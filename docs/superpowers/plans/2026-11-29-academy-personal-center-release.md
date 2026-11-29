# Academy personal-center shortcuts implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add the five approved shortcuts to the personal center without adding them to public profiles or the homepage.

**Architecture:** Port only the personal-center UI from the approved Academy navigation design onto the verified production baseline. Both own-profile entry points render the same semantic navigation. The current release has no `/courses`, so 「订阅」 uses the existing `/membership/plans` storefront until the course hub is available.

**Tech Stack:** Next.js, shared WaveKB Button, Vitest, Chromium.

**Spec:** Academy City sitewide UI design (2026-11-28), existing user-approved personal-center navigation.

## Constraints and review focus

- No new public navigation, privileges, checkout, payment, database or account changes. Leave the current VIP management card intact.
- The five links must render for the profile owner and never on a visitor's public profile view. Each must point to an existing route.

### Task 1: Port and verify the personal-center navigation

- [x] Add route tests for the owner UID page and authenticated edit page; assert the five labels, order and paths. Test no shortcut navigation for guests, other members and invalid profile ownership.
- [x] Run both route suites and confirm the missing navigation is the reason that owner-view assertions fail.
- [x] Add `PersonalCenterShortcuts` in `apps/web/src/components/` and render it only on those owner views. Reuse shared button spacing, focus and theme styling.
- [x] Verify the relevant routes, type check, lint, unit tests and build; record separate results for isolated fixtures and production.
- [ ] Review the bounded diff and use the existing verification and publication workflows if the production gates pass.

### Task 2: Publish the approved shared brand and default appearance

- [x] Verify the owner-supplied PNG against the approved candidate hash. Add tests for the home link, existing theme preference preservation and default dark mode, then confirm the missing brand/default failures.
- [x] Reuse the exact local PNG in the shared header, footer and app icons. Keep existing navigation paths and data contracts; preserve a saved light, dark or system setting.
- [x] Recheck narrow and desktop chrome, theme switching, build, lint and tests; record production status separately.
