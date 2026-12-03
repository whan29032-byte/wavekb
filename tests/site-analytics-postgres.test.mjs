import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { PGlite } from "@electric-sql/pglite";

const admin = "11111111-1111-4111-8111-111111111111";
const member = "22222222-2222-4222-8222-222222222222";
const bannedAdmin = "33333333-3333-4333-8333-333333333333";
const migration = new URL("../supabase/migrations/202612030001_site_analytics.sql", import.meta.url);

async function withDatabase(run, applyMigration = true) {
  const database = new PGlite();
  try {
    await database.exec(`
      create role anon;
      create role authenticated;
      create role service_role;
      create schema auth;
      create function auth.uid() returns uuid language sql stable
      as $$ select nullif(current_setting('test.actor', true), '')::uuid $$;
      create function public.wavekb_schema_version() returns text language sql stable as $$ select '202611290007'::text $$;
      create table public.profiles(id uuid primary key, role text, account_status text);
      insert into public.profiles values ('${admin}', 'admin', 'active'),
        ('${member}', 'user', 'active'), ('${bannedAdmin}', 'admin', 'banned');
    `);
    const permissions = await readFile(new URL("../supabase/migrations/202610100001_admin_payment_hardening.sql", import.meta.url), "utf8");
    await database.exec(permissions.match(/create or replace function public\.is_admin\(\)[\s\S]+?\$\$;/)[0]);
    if (applyMigration) await database.exec(await readFile(migration, "utf8"));
    await run(database);
  } finally {
    await database.close();
  }
}

function event(overrides = {}) {
  return {
    id: randomUUID(), visitor: "a".repeat(64), session: "b".repeat(64),
    event: "page_view", area: "home", source: "direct", at: new Date().toISOString(), ...overrides,
  };
}

async function ingest(database, events) {
  return (await database.query("select public.record_site_analytics($1::jsonb) as inserted", [JSON.stringify(events)])).rows[0].inserted;
}

async function overview(database, days) {
  return (await database.query("select public.get_site_analytics($1) as overview", [days])).rows[0].overview;
}

test("only the ingestion service writes and only active administrators can read aggregates", async () => withDatabase(async (db) => {
  await db.exec("set role anon");
  await assert.rejects(ingest(db, [event()]), /permission denied/);
  await assert.rejects(overview(db, 7), /permission denied/);

  await db.exec("set role service_role");
  assert.equal(await ingest(db, [event()]), 1);
  await assert.rejects(overview(db, 7), /permission denied/);
  await assert.rejects(db.query("select * from public.site_analytics_events"), /permission denied/);

  await db.exec("set role authenticated");
  await assert.rejects(ingest(db, [event()]), /permission denied/);
  for (const caller of [member, bannedAdmin]) {
    await db.query("select set_config('test.actor', $1, false)", [caller]);
    await assert.rejects(overview(db, 7), /admin_required/);
  }

  await db.query("select set_config('test.actor', $1, false)", [admin]);
  assert.equal((await overview(db, 7)).totals.views, 1);
  await assert.rejects(overview(db, 91), /invalid_analytics_period/);
  await assert.rejects(db.query("select * from public.site_analytics_events"), /permission denied/);
}));

test("ingestion deduplicates events, bounds a session day and prunes expired rows", async () => withDatabase(async (db) => {
  const old = event({ at: new Date(Date.now() - 91 * 86_400_000).toISOString() });
  await db.query("insert into public.site_analytics_events (id, visitor, session_id, event, area, source, occurred_at) values ($1, $2, $3, $4, $5, $6, $7)", [old.id, old.visitor, old.session, old.event, old.area, old.source, old.at]);
  await db.exec("set role service_role");
  const item = event();
  assert.equal(await ingest(db, [item, item]), 1);
  assert.equal(await ingest(db, [item]), 0);
  await assert.rejects(ingest(db, Array.from({ length: 21 }, () => event())), /invalid_analytics_batch/);
  await assert.rejects(ingest(db, [event({ session: null })]), /invalid_analytics_batch/);
  await assert.rejects(ingest(db, [old]), /invalid_analytics_timestamp/);
  await assert.rejects(ingest(db, [event({ event: "free-form-text" })]), /check constraint/);
  for (let index = 0; index < 14; index++) {
    assert.equal(await ingest(db, Array.from({ length: 20 }, () => event({ at: item.at }))), 20);
  }
  assert.equal(await ingest(db, Array.from({ length: 20 }, () => event({ at: item.at }))), 19);
  assert.equal(await ingest(db, [event({ at: item.at })]), 0);
  await db.exec("reset role");
  assert.equal(Number((await db.query("select count(*) as total from public.site_analytics_events")).rows[0].total), 300);
}));

test("the release gate checks real privileges and the migration replays without data or marker changes", async () => withDatabase(async (db) => {
  const workflow = await readFile(new URL("../.github/workflows/deploy-backend-production.yml", import.meta.url), "utf8");
  const readiness = workflow.match(/analytics_schema_ready=\$\(psql[^\n]*<<'SQL'[^\n]*\n([\s\S]*?)\n\s+SQL\s*\r?\n/)?.[1];
  assert.ok(readiness, "the approved backend workflow should contain the analytics readiness query");
  const isReady = async () => (await db.query(readiness)).rows[0].ready;
  const sql = await readFile(migration, "utf8");

  assert.equal(await isReady(), false);
  await db.exec(sql);
  assert.equal(await isReady(), true);

  const existing = event();
  await db.exec("set role service_role");
  assert.equal(await ingest(db, [existing]), 1);
  await db.exec("reset role; grant select on public.site_analytics_events to anon;");
  assert.equal(await isReady(), false);

  await db.exec(sql);
  assert.equal(await isReady(), true);
  assert.deepEqual((await db.query("select id from public.site_analytics_events")).rows, [{ id: existing.id }]);
  assert.equal((await db.query("select public.wavekb_schema_version() as version")).rows[0].version, "202611290007");
}, false));

test("UTC rollups distinguish visitors and sessions and require ordered funnel stages", async () => withDatabase(async (db) => {
  await db.exec("set role service_role");
  const base = Date.now() - 1_000;
  const timed = (offset, props) => event({ at: new Date(base + offset).toISOString(), ...props });
  const secondSession = "c".repeat(64);
  const thirdSession = "d".repeat(64);

  await ingest(db, [
    timed(100, { source: "search" }),
    timed(200, { area: "community", source: "internal" }),
    timed(300, { event: "sign_up_completed", area: "account" }),
    timed(400, { event: "uid_activated", area: "account" }),
    timed(110, { session: secondSession, area: "library", source: "social" }),
    timed(210, { session: secondSession, event: "uid_activated", area: "account" }),
    timed(310, { session: secondSession, event: "sign_up_completed", area: "account" }),
    timed(120, { visitor: "e".repeat(64), session: thirdSession, event: "reading_start", area: "library" }),
  ]);

  await db.exec("set role authenticated");
  await db.query("select set_config('test.actor', $1, false)", [admin]);
  const report = await overview(db, 7);
  assert.equal(report.days, 7);
  assert.deepEqual(report.totals, { views: 3, visitors: 1, sessions: 2 });
  assert.equal(report.trend.length, 7);
  assert.equal(report.trend[0].views, 0);
  assert.equal(report.trend.reduce((sum, day) => sum + day.views, 0), 3);
  assert.deepEqual(report.areas.map(({ key }) => key).sort(), ["community", "home", "library"]);
  assert.deepEqual(report.sources, [{ key: "search", sessions: 1 }, { key: "social", sessions: 1 }]);
  assert.deepEqual(report.events.find(({ key }) => key === "reading_start"), { key: "reading_start", count: 1, sessions: 1 });
  assert.deepEqual(report.funnel, [{ key: "visited", sessions: 2 }, { key: "signup", sessions: 2 }, { key: "activated", sessions: 1 }]);
}));
