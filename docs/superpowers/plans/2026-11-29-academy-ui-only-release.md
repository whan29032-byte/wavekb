# Academy UI-only Release Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Release the approved homepage quotation, tool directory, and four community tabs on current production main without carrying the separate commerce branch.

**Architecture:** Port the approved landing surfaces onto the live SHA in an isolated worktree. Preserve the production shell, theme settings, routes and authorization; add the tools entry to its existing navigation. Keep database-facing board identifiers intact and separate the displayed tabs from accepted identifiers.

**Tech Stack:** Next.js, CSS, shared WaveKB UI, Vitest, Playwright, GitHub Actions.

**Spec:** Approved local homepage/tool screenshots and community board change; the payment, membership and database release is excluded.

## Global Constraints

- Start from the commit verified against production health and GitHub main.
- No database migrations, gateway, release workflow, credentials, wallet, or membership files.
- No missing course or purchase links: retain existing live destinations.
- Keep original branch and worktree unchanged. Validate on a non-deploying branch before any merge.

## Review Focus

- Verify the original four display destinations, existing six allowed slugs, and full quote, including punctuation.
- Verify the public homepage, tools accessibility, and existing member-only community redirect.
- Verify mobile and desktop navigation still expose production mentor and tools destinations.
- Verify the diff contains no payment, environment, or deployment files.
- Require the Ubuntu release gate and confirm the exact deployed SHA before reporting production success.

## Task 1: Port approved surfaces

- [ ] Update the existing community and browser tests to assert the approved visible destinations and legacy compatibility; run red first.
- [ ] Port the homepage, tools, scoped landing styles/assets, and community labels; preserve PostPage additions from main.
- [ ] Run type check, lint, Web and Domain tests, build, and smoke-check the two public routes and mobile navigation.

## Task 2: Publish through the existing release process

- [ ] Review the complete UI-only diff against the exact current main SHA.
- [ ] Push the isolated branch, open a PR, and wait for the existing Ubuntu verification.
- [ ] Only after clean checks, merge and monitor the current production workflow; no backend workflows or database commands.
- [ ] Check version and read-only public journeys; record PASS / FAIL / BLOCKED / NOT TESTED in the acceptance report.
