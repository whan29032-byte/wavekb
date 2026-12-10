import assert from "node:assert/strict";
import { test } from "node:test";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";

const moduleUrl = new URL("../scripts/deploy-preflight.mjs", import.meta.url);
const api = fs.existsSync(moduleUrl) ? await import(moduleUrl.href) : {};

test("explicit read-only approval skips posting without bypassing schema or gateway safety", (t) => {
  const input = fixture(t, "apps/web/src/components/site-header.tsx");
  assert.equal(api.planRelease(input).postingRequired, true);
  assert.equal(api.planRelease({ ...input, readOnlyApproved: true }).postingRequired, false);
  assert.equal(api.planRelease({ ...input, readOnlyApproved: "true" }).postingRequired, true);
  assert.throws(() => api.planRelease({ ...input, readOnlyApproved: true, schemaVersion: "202608140005" }), /schema/);
  assert.throws(() => api.planRelease({ ...fixture(t, "ai-gateway/src/server.ts"), readOnlyApproved: true }), /gateway/);
  assert.equal(api.planRelease({ ...fixture(t, "ai-gateway/src/server.ts"), gatewayReleaseApproved: true }).gatewayChanged, true);
  assert.throws(() => api.planRelease({ ...fixture(t, "ai-gateway/src/server.ts"), gatewayReleaseApproved: "true" }), /gateway/);
});
function fixture(t, changedFile) {
  const cwd = fs.mkdtempSync(path.join(os.tmpdir(), "wavekb-preflight-test-"));
  t.after(() => fs.rmSync(cwd, { recursive: true, force: true }));
  const git = (...args) => execFileSync("git", args, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
  git("init", "-q"); git("config", "user.email", "fixture@example.invalid"); git("config", "user.name", "Fixture");
  fs.writeFileSync(path.join(cwd, "README.md"), "fixture"); git("add", "."); git("commit", "-qm", "base");
  const baseSha = git("rev-parse", "HEAD");
  fs.mkdirSync(path.dirname(path.join(cwd, changedFile)), { recursive: true }); fs.writeFileSync(path.join(cwd, changedFile), "changed");
  git("add", "."); git("commit", "-qm", "candidate");
  return { cwd, baseSha, sha: git("rev-parse", "HEAD"), schemaVersion: "202608210002", requiredSchema: "202608210002" };
}

test("knowledge-only release skips production posting based on the live base, not event.before", (t) => {
  assert.equal(typeof api.planRelease, "function", "read-only preflight must exist");
  const result = api.planRelease(fixture(t, "packages/knowledge/src/book.ts"));
  assert.equal(result.postingRequired, false);
  assert.equal(result.gatewayChanged, false);
});

test("community repository pagination triggers real posting acceptance", (t) => {
  assert.equal(typeof api.planRelease, "function", "read-only preflight must exist");
  const result = api.planRelease(fixture(t, "apps/web/src/lib/community/server-repository.ts"));
  assert.equal(result.postingRequired, true);
});

test("YouTube automatic publishing changes are classified as posting acceptance", (t) => {
  for (const filename of ["apps/web/src/components/youtube-connection.tsx", "apps/web/src/lib/youtube/client.ts", "apps/web/src/app/api/youtube/callback/route.ts"]) {
    assert.equal(api.planRelease(fixture(t, filename)).postingRequired, true, filename);
  }
});

test("membership grant UI, account reads and admin writes require authenticated posting acceptance", (t) => {
  for (const filename of [
    "apps/web/src/components/membership-panel.tsx",
    "apps/web/src/components/admin-membership.tsx",
    "apps/web/src/lib/membership/client-repository.ts",
    "apps/web/src/lib/admin/membership-client-repository.ts",
    "apps/web/src/app/member/membership/page.tsx",
    "apps/web/src/app/membership/page.tsx",
    "apps/web/src/app/admin/membership/page.tsx",
    "apps/web/src/app/admin/memberships/page.tsx",
    "apps/web/src/app/api/membership/route.ts",
  ]) assert.equal(api.planRelease(fixture(t, filename)).postingRequired, true, filename);
});

test("shared identity and dependency changes cannot silently skip posting", (t) => {
  assert.equal(typeof api.planRelease, "function", "read-only preflight must exist");
  assert.equal(api.planRelease(fixture(t, "packages/ui/src/identity.tsx")).postingRequired, true);
  assert.equal(api.planRelease(fixture(t, "pnpm-lock.yaml")).postingRequired, true);
});

test("unknown base or incompatible schema aborts, without a migration fallback", (t) => {
  assert.equal(typeof api.planRelease, "function", "read-only preflight must exist");
  const input = fixture(t, "README.md");
  assert.throws(() => api.planRelease({ ...input, baseSha: "development" }), /base SHA/);
  assert.throws(() => api.planRelease({ ...input, baseSha: "0".repeat(40) }), /available/);
  assert.throws(() => api.planRelease({ ...input, schemaVersion: "202608140005" }), /schema/);
});

test("CLI-generated fourteen digit migrations require exact equality just like legacy markers", (t) => {
  const input = fixture(t, "README.md");
  assert.doesNotThrow(() => api.planRelease({ ...input, schemaVersion: "20261010223739", requiredSchema: "20261010223739" }));
  for (const schemaVersion of ["202610102237", "202610102237390", "20261010223738", "invalid"]) {
    assert.throws(() => api.planRelease({ ...input, schemaVersion, requiredSchema: "20261010223739" }), /schema/);
  }
});

test("the reviewed analytics add-on preserves the runtime marker without ignoring newer migrations", () => {
  const runtime = "202611290007_academy_course_checkout.sql";
  const analytics = "202612030001_site_analytics.sql";
  assert.equal(api.requiredRuntimeSchema([analytics, runtime, "README.md"]), "202611290007");
  assert.equal(api.requiredRuntimeSchema([runtime, analytics, "20261204080000_new_schema.sql"]), "20261204080000");
  assert.equal(api.requiredRuntimeSchema([runtime, "202612030001_other_migration.sql"]), "202612030001");
});

test("the analytics migration itself requires a completed backend release", (t) => {
  const input = fixture(t, "supabase/migrations/202612030001_site_analytics.sql");
  assert.throws(() => api.planRelease({ ...input, readOnlyApproved: true }), /separate.*backend/i);
  assert.throws(() => api.planRelease({ ...input, gatewayReleaseApproved: "true" }), /separate.*backend/i);
  assert.doesNotThrow(() => api.planRelease({ ...input, gatewayReleaseApproved: true }));
  assert.throws(() => api.planRelease({ ...input, gatewayReleaseApproved: true, schemaVersion: "202612030001" }), /schema/);
});

test("community engagement frontend waits for the exact new database marker and approved gateway release", (t) => {
  const input = { ...fixture(t, "ai-gateway/src/youtube/service.ts"), requiredSchema: "202610190001", gatewayReleaseApproved: true };
  assert.equal(api.planRelease({ ...input, schemaVersion: "202610190001" }).gatewayChanged, true);
  for (const schemaVersion of ["20261011152711", "202610190000", "202610190002", "2026101900010", "unknown"]) {
    assert.throws(() => api.planRelease({ ...input, schemaVersion }), /schema/);
  }
  assert.throws(() => api.planRelease({ ...input, schemaVersion: "202610190001", gatewayReleaseApproved: false }), /gateway/);
});

test("gateway source changes require a separately approved deployment", (t) => {
  assert.equal(typeof api.planRelease, "function", "read-only preflight must exist");
  assert.throws(() => api.planRelease(fixture(t, "ai-gateway/src/server.ts")), /gateway.*separate/i);
  const approved = api.planRelease({ ...fixture(t, "ai-gateway/src/server.ts"), gatewayReleaseApproved: true });
  assert.equal(approved.gatewayChanged, true);
  assert.equal(approved.gatewayReleaseApproved, true);
});

test("moving a community file out of its old path still triggers posting acceptance", (t) => {
  const input = fixture(t, "apps/web/src/lib/community/server-repository.ts");
  input.baseSha = input.sha;
  execFileSync("git", ["mv", "apps/web/src/lib/community/server-repository.ts", "moved-file.txt"], { cwd: input.cwd });
  execFileSync("git", ["commit", "-qm", "move"], { cwd: input.cwd });
  input.sha = execFileSync("git", ["rev-parse", "HEAD"], { cwd: input.cwd, encoding: "utf8" }).trim();
  assert.equal(api.planRelease(input).postingRequired, true);
});

test("posting media, timeline, lightbox and shared account identity dependencies trigger acceptance", (t) => {
  for (const filename of ["research-body.tsx", "research-media.tsx", "research-lightbox.tsx", "research-timeline-composer.tsx", "account-navigation.tsx", "nameplate.tsx", "avatar-frame.tsx"]) {
    const result = api.planRelease(fixture(t, `apps/web/src/components/${filename}`));
    assert.equal(result.postingRequired, true, `${filename} is part of the real posting journey`);
  }
});
