import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import test from "node:test";

const migrations = new URL("../supabase/migrations/", import.meta.url);
const academyFiles = [
  "202611290001_membership_visual_tiers.sql",
  "202611290002_membership_visual_tiers_policy.sql",
  "202611290003_mentor_offer_covers.sql",
  "202611290004_mentor_usdt_networks.sql",
  "202611290005_membership_usdt_only.sql",
  "202611290006_academy_course_catalog.sql",
  "202611290007_academy_course_checkout.sql",
];

test("Academy commerce comes after live trading with no duplicate migration identifiers", async () => {
  const names = (await readdir(migrations)).filter((name) => /^\d+_.*\.sql$/.test(name)).sort();
  const ids = names.map((name) => name.split("_", 1)[0]);
  assert.equal(new Set(ids).size, ids.length, "each SQL migration must have an unambiguous version number");
  const trading = names.indexOf("202611270005_strategy_marker_comments.sql");
  assert.notEqual(trading, -1);
  assert.deepEqual(names.slice(trading + 1, trading + 1 + academyFiles.length), academyFiles);
});

test("the one Academy cutover requires the live trading schema and closed hosted billing", async () => {
  const cutover = await readFile(new URL("../scripts/academy-commerce-cutover.sql", import.meta.url), "utf8");
  const includes = [...cutover.matchAll(/^\\ir \.\.\/supabase\/migrations\/(\S+)$/gm)].map((m) => m[1]);
  assert.deepEqual(includes, academyFiles);
  assert.match(cutover, /^begin;/mi);
  assert.match(cutover, /commit;\s*$/i);
  assert.match(cutover, /wavekb_schema_version\(\) is distinct from '202611270005'/i);
  assert.match(cutover, /billing_enabled.*[\s\S]*for update[\s\S]*academy_hosted_billing_must_be_closed/i);
  const workflow = await readFile(new URL("../.github/workflows/deploy-backend-production.yml", import.meta.url), "utf8");
  assert.ok(workflow.indexOf("Verify recovery-only mentor Edge") < workflow.indexOf("Pause AI worker"));
  assert.match(workflow, /x-wavekb-mentor-checkout: recovery-only-v1/i);
  assert.match(workflow, /for attempt in 1 2 3 4 5 6 7 8; do[\s\S]*if \[\[ "\$attempt" -lt 8 \]\]; then sleep 60; fi/);
  assert.match(cutover, /clock_timestamp\(\)-interval '7 minutes'/);
  assert.match(workflow, /-v ON_ERROR_STOP=1 -f scripts\/academy-commerce-cutover\.sql/);
});

test("new markers preserve pinned security and leave one outer cutover transaction", async () => {
  for (const name of academyFiles) {
    const source = await readFile(new URL(name, migrations), "utf8");
    const version = name.split("_", 1)[0];
    assert.match(source, /create or replace function public\.wavekb_schema_version\(\)[\s\S]{0,150}stable\s+security definer\s+set search_path = ''/i);
    assert.ok(source.includes(`select '${version}'::text`), `marker must match ${name}`);
    assert.match(source, /grant execute on function public\.wavekb_schema_version\(\) to anon,\s*authenticated,\s*service_role/i);
    assert.doesNotMatch(source, /^\s*(begin|commit)\s*;\s*$/im, `${name} must not publish intermediate changes`);
  }
});
