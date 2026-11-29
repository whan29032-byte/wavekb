# Academy full production release implementation plan

> **For agentic workers:** use superpowers:executing-plans for sequential integration and independent read-only review at payment and release gates.

**Goal:** Ship the approved Academy City site, annual VIP/SVIP, USDT-only mentor/plan purchases, and per-course instructor choices on the current WaveKB release.

**Architecture:** Use the deployed source `76e3c6d` as the first parent. Integrate the approved Academy preview into an isolated candidate; keep live TradeX, community, privacy, PWA, and release capabilities. Reconcile the unpublished Academy migrations after the live trading migration chain. A course has a stable identity and its own cover; its instructor choices point at existing offers and cannot reroute a new order when the chosen offer becomes unavailable.

**Spec:** [Sitewide UI](../specs/2026-11-28-academy-sitewide-ui-design.md) and [course instructor selection](../specs/2026-11-28-course-instructor-selection-design.md), plus the user's full-release authorization.

## Global constraints and review focus

- No unrelated production changes, demo content, real test transfers, discarded orders, or rewritten payment snapshots. Preserve existing session, route, rights, legacy receipt/refund recovery, trading, and published community paths. Use the approved PNG; preserve saved light/dark/system preferences.
- Exact four public links: 知识库、社区、工具、订阅, with `/courses` for 订阅; course-only desktop rail. The personal center keeps its five links. Staff chrome must be based on existing verified authorization.
- VIP 52 USDT/year, SVIP 188 USDT/year; payments only on TRC20 and BEP20. Teacher addresses editable only by the authorized teacher or existing administrator flow. Use server quotes, exact address/chain snapshots, and no real transfer during tests.
- Change only unpublished Academy migration numbers. No ambiguous marker; preserve old files and established rollback contracts. Prove there is no intermediate hosted-payment window before any live schema update.
- Verify old app compatibility during backend/web handoff, fail closed when necessary, and check the exact live SHA and stable schema after activation.

### Task 1: Reconcile approved local preview with live source

- [x] Merge the saved preview commits on the live source without replacing production features. Resolve common shell conflicts; incorporate only approved dirty preview edits that are not already on live. Hold migrations in the candidate, never deploy this intermediate tree.
- [x] Verify four desktop/mobile links, course-only rail, home quote/no stats, community and TradeX preservation; add tests for any missing assertions. Record desktop and narrow browser results.

### Task 2: Reconcile commerce migrations and release contract

- [x] Witness failing unique-number/ordered migration contract. Move the five unpublished commerce migrations to `202611290001`–`202611290005` with matching markers and tests; keep trading `202611270001`–`005` intact. Explicitly prohibit deploying an intermediate migration set that can create Stripe sessions. Demonstrate legacy claims/order recovery and both chains against an isolated database.
- [ ] Extend fail-closed database and edge release sequencing, version checks, and tested recovery strategy for confirmed additive migrations; leave current production untouched until full acceptance. Test old client behavior after the migration before attempting cutover.

### Task 3: Implement grouped-course persistence and contextual checkout

- [x] Add a separately versioned course catalog, course-owned admin cover storage, and relationship to verified mentor offers. The same mentor occupies one enabled position per course; one offer can be assigned to one course. Public RPC/DTO returns only published display data. Preserve standalone offers without guessing grouping.
- [x] Keep course+mentor+offer in return URL and client state. New order write locks and validates the combination in the same transaction; stale selections fail closed and existing confirmations/snapshots do not depend on the relationship. Added proof of invalid combinations, permission boundaries and historical recovery in isolated Postgres tests. No concurrent production checkout was attempted.

### Task 4: Finish course, admin and shared page templates

- [x] Implement grouped carousel and backend listing/editor/cover and binding controls. Cover zero/one/two available tutors, keyboard, 320px, switching without losing course content, unchanged login return, quote updates and exact checkout target.
- [ ] Complete the sitewide design QA matrix for reading, marketing, account, dense operations, offline and authorized admin shell. Keep admin links behind the existing actor checks and retain protected SW cache policy.

### Task 5: Verify and publish the complete candidate

- [ ] Run type, lint, full tests, isolated database and both-mode browser regression, build and release preflight. Record PASS / FAIL / BLOCKED / NOT TESTED. Have an independent reviewer verify exact production inputs, history compatibility, migration sequencing and rollback scope.
- [ ] Verify sequence/maintenance protection, confirmed backup readiness and deployment authority. Publish through the existing guarded workflow, monitoring through final success and independently verify exact web and backend version, both public plan prices and available networks; do not pay or create demo production records.
