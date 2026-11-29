import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { checkoutIds as ids, checkoutMigration, checkoutQuote, createCheckoutDatabase, setCheckoutActor, submitCheckout } from "./helpers/mentor-checkout-database.mjs";

const tron = "TLa2f6VPqDgRE67v1736s7bJ8Ray5wYjU7";
const bsc = "0x1234567890abcdef1234567890abcdef12345678";
const replacement = "0x9876543210abcdef1234567890abcdef12345678";
const select = async (db, expression, parameters = []) =>
  (await db.query(`select ${expression} as value`, parameters)).rows[0].value;
const save = (db, network, address, expected = null) =>
  select(db, "public.set_mentor_usdt_address($1,$2,$3,$4)", [ids.mentor, network, address, expected]);
const methods = async (db) =>
  (await db.query("select id, network, account_value from public.list_mentor_payment_methods($1)", [ids.mentor])).rows;
const asActor = async (db, actor, role = "authenticated") => {
  await db.exec("reset role");
  await setCheckoutActor(db, actor);
  await db.exec(`set role ${role}`);
};

async function prepareCurrentCheckout(db) {
    await db.exec(`
      grant usage on schema auth to authenticated, anon;
      update profiles set role='admin' where id='${ids.other}';
      create table public.workbench_analyses(id uuid primary key,owner_id uuid not null,schema_version text default 'workbench-v1');
      create table public.ai_providers(id uuid primary key,enabled boolean default true);
      create table public.ai_models(id uuid primary key,provider_id uuid references ai_providers,enabled boolean default true);
      create table public.ai_task_routes(task_type text primary key,primary_model_id uuid references ai_models,enabled boolean default true);
      create table public.ai_provider_secrets(id uuid primary key default gen_random_uuid(),provider_id uuid references ai_providers,active boolean default true);
      create table public.user_ai_connections(id uuid primary key,owner_id uuid not null,enabled boolean default true);
      create table public.ai_jobs(id uuid primary key default gen_random_uuid(),owner_id uuid not null,analysis_id uuid,
        task_type text not null,idempotency_key text unique not null,status text not null default 'queued',input_payload jsonb not null default '{}',
        knowledge_version text,user_connection_id uuid references user_ai_connections on delete set null,connection_snapshot jsonb not null default '{}',
        created_at timestamptz not null default now(),finished_at timestamptz);
    `);
    for (const name of ["202609090001_mentor_avatar_precedence.sql", "202610100001_admin_payment_hardening.sql",
      "202610100002_membership_foundation.sql", "202610100003_membership_commerce.sql",
      "202610100004_membership_benefits.sql", "202610100005_membership_wallet_payments.sql",
      "202610220001_atomic_admin_mentor_publish.sql", "202610220002_mentor_service_lifecycle.sql",
      "202611260001_membership_wallet_bsc_usdt.sql", "202611290001_membership_visual_tiers.sql"]) {
      await db.exec(await checkoutMigration(name));
    }
}

test("mentor settlement preserves older claims and atomically replaces only explicitly selected USDT networks", async () => {
  const db = await createCheckoutDatabase();
  try {
    await prepareCurrentCheckout(db);
    const historical = await submitCheckout(db);
    if (!process.env.MENTOR_USDT_BASELINE) {
      await db.exec(await checkoutMigration("202611290004_mentor_usdt_networks.sql"));
    }
    await asActor(db, null, "anon");
    assert.deepEqual(await methods(db), []);
    await assert.rejects(save(db, "TRC20", tron), /permission denied/);

    await asActor(db, ids.buyer);
    assert.deepEqual(await submitCheckout(db), historical, "an identical declaration replays through the retired method");
    assert.deepEqual(await db.query("select account_value, active from public.mentor_payment_methods where id=$1", [ids.method]).then((r) => r.rows), [{ account_value: "123456789", active: false }]);
    await assert.rejects(submitCheckout(db, ids.request2), /payment_method_unavailable/);
    await assert.rejects(save(db, "TRC20", tron), /mentor_payment_access_denied/);

    await asActor(db, ids.owner);
    await assert.rejects(db.query("update public.mentor_payment_methods set active=true where id=$1", [ids.method]), /permission denied/);
    await assert.rejects(db.query("delete from public.mentor_payment_methods where id=$1", [ids.method]), /permission denied/);
    await assert.rejects(db.query("insert into public.mentor_payment_methods(mentor_id,kind,label,account_value) values($1,'crypto','USDT','bad')", [ids.mentor]), /permission denied/);
    for (const [network, address, error] of [
      ["ERC20", bsc, /mentor_usdt_network_invalid/],
      ["TRC20", tron.slice(0, -1) + "8", /mentor_usdt_address_invalid/],
      ["TRC20", bsc, /mentor_usdt_address_invalid/],
      ["BEP20", tron, /mentor_usdt_address_invalid/],
      ["BEP20", "0x" + "0".repeat(40), /mentor_usdt_address_invalid/],
    ]) {
      await assert.rejects(save(db, network, address), error);
    }
    const trc = await save(db, " trc20 ", ` ${tron} `);
    const first = await save(db, " bep20 ", ` 0X${bsc.slice(2).toUpperCase()} `);
    assert.equal(first.account_value, bsc);
    assert.equal(trc.account_value, tron);
    assert.equal((await save(db, "BEP20", bsc)).id, first.id);
    assert.deepEqual((await methods(db)).map((row) => row.network), ["TRC20", "BEP20"]);
    const settings = await select(db, "public.get_my_mentor_settings()");
    assert.ok(settings.payment_methods.some((method) => method.id === ids.method && method.account_value === "123456789" && !method.active));
    await select(db, "public.review_mentor_payment_claim($1,false)", [historical.claim_id]);

    await asActor(db, ids.buyer);
    const request = randomUUID();
    const submit = (methodId, requestId) => select(db, "public.submit_manual_mentor_payment($1,$2,'new USDT declaration',$3,$4::jsonb)", [ids.offer, methodId, requestId, JSON.stringify(checkoutQuote)]);
    const receipt = await submit(first.id, request);
    assert.ok(receipt.order_id && receipt.claim_id);

    await asActor(db, ids.other);
    const next = await save(db, "BEP20", replacement, first.id);
    assert.notEqual(next.id, first.id);
    assert.equal((await save(db, "BEP20", replacement, first.id)).id, next.id, "an identical late save retry is harmless");
    await assert.rejects(save(db, "BEP20", bsc, first.id), /mentor_usdt_address_changed/);
    assert.deepEqual(await methods(db), [
      { id: trc.id, network: "TRC20", account_value: tron },
      { id: next.id, network: "BEP20", account_value: replacement },
    ]);

    await asActor(db, ids.buyer);
    assert.deepEqual(await submit(first.id, request), receipt);
    assert.equal(await select(db, "public.submit_mentor_payment_claim($1,'new USDT declaration')", [receipt.order_id]), receipt.claim_id);
    await assert.rejects(submit(first.id, randomUUID()), /payment_method_unavailable/);

    await asActor(db, ids.owner);
    assert.ok(await select(db, "public.review_mentor_payment_claim($1,true)", [receipt.claim_id]));
    assert.equal(await save(db, "TRC20", null, trc.id), null);
    assert.deepEqual((await methods(db)).map((row) => row.network), ["BEP20"]);
    assert.equal(await save(db, "TRC20", null, trc.id), null);
    assert.equal(await select(db, "wavekb_schema_version()"), "202611290004");
    await db.exec("reset role");
    assert.deepEqual((await db.query(`
      select orders.payment_method_id, method.account_value, claim.status
      from mentor_orders orders join mentor_payment_claims claim on claim.order_id=orders.id
      join mentor_payment_methods method on method.id=claim.payment_method_id where orders.id=$1
    `, [receipt.order_id])).rows, [{ payment_method_id: first.id, account_value: bsc, status: "confirmed" }]);
  } finally {
    await db.close();
  }
});

test("hosted allocation closes while historical Stripe settlement and unbound cancellation still work", async () => {
  const db = await createCheckoutDatabase();
  try {
    await prepareCurrentCheckout(db);
    await db.query("update mentor_offers set currency='USD' where id=$1", [ids.offer]);
    const hosted = () => select(db, "public.create_mentor_order($1)", [ids.offer]);
    await asActor(db, ids.other);
    const registered = await hosted();
    await asActor(db, null, "service_role");
    await db.query("select public.register_mentor_checkout_session($1,$2,'cs_task5_historical')", [ids.other, registered]);
    await asActor(db, ids.buyer);
    const unbound = await hosted();
    await db.exec("reset role");
    await db.exec(await checkoutMigration("202611290004_mentor_usdt_networks.sql"));

    await asActor(db, null, "service_role");
    await assert.rejects(db.query("select public.register_mentor_checkout_session($1,$2,'cs_task5_new')", [ids.buyer, unbound]), /permission denied/);
    await asActor(db, ids.buyer);
    assert.equal(await hosted(), unbound);
    assert.equal(await select(db, "public.cancel_unsubmitted_mentor_order($1, true)", [unbound]), unbound);
    await assert.rejects(hosted(), /hosted_mentor_checkout_closed/);
    assert.deepEqual((await db.query("select id,status,currency from mentor_orders where buyer_id=$1",[ids.buyer])).rows,
      [{ id: unbound, status: "cancelled", currency: "USD" }]);
    await asActor(db, ids.other);
    assert.equal(await hosted(), registered);
    await asActor(db, null, "service_role");
    const settle = () => select(db, "public.apply_verified_mentor_payment_event('evt_task5_historical','checkout.session.completed',$1,'cs_task5_historical',10000,'USD','paid')", [registered]);
    assert.equal((await settle()).status, "paid");
    assert.equal((await settle()).duplicate, true);
    await asActor(db, ids.other);
    assert.deepEqual((await db.query("select id,status,currency,provider_order_id from mentor_orders where id=$1",[registered])).rows,
      [{ id: registered, status: "paid", currency: "USD", provider_order_id: "cs_task5_historical" }]);
  } finally {
    await db.close();
  }
});

test("course checkout locks the exact mentor offer and preserves its existing declaration after unpublish", async () => {
  const db = await createCheckoutDatabase();
  const course = randomUUID();
  const otherCourse = randomUUID();
  const request = randomUUID();
  try {
    await prepareCurrentCheckout(db);
    await db.exec(await checkoutMigration("202611290004_mentor_usdt_networks.sql"));
    await db.exec(`
      create schema storage;
      create table storage.buckets(id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
      create table storage.objects(bucket_id text, name text);
      alter table storage.objects enable row level security;
    `);
    await db.exec(await checkoutMigration("202611290006_academy_course_catalog.sql"));
    if (!process.env.ACADEMY_COURSE_CHECKOUT_BASELINE) {
      await db.exec(await checkoutMigration("202611290007_academy_course_checkout.sql"));
    }
    await db.query("insert into public.academy_courses(id,title,published) values ($1,'Course A',true),($2,'Course B',true)", [course, otherCourse]);
    await db.query("insert into public.academy_course_instructors(course_id,mentor_id,offer_id) values($1,$2,$3)", [course, ids.mentor, ids.offer]);
    await asActor(db, ids.owner);
    const payment = await save(db, "BEP20", bsc);
    const available = (courseId, mentorId = ids.mentor) => select(db, "public.academy_course_offer_available($1,$2,$3)", [courseId, mentorId, ids.offer]);
    const submit = (courseId, requestId = request) => select(db, "public.submit_academy_course_payment($1,$2,$3,$4,'course claim',$5,$6::jsonb)",
      [courseId, ids.mentor, ids.offer, payment.id, requestId, JSON.stringify(checkoutQuote)]);
    await asActor(db, null, "anon");
    assert.equal(await available(course), true);
    assert.equal(await available(course, ids.other), false);
    await assert.rejects(submit(course), /permission denied/);
    await asActor(db, ids.buyer);
    await assert.rejects(submit(otherCourse), /academy_course_offer_unavailable/);
    const receipt = await submit(course);
    assert.ok(receipt.order_id && receipt.claim_id);
    await db.exec("reset role");
    assert.equal(await select(db, "(select academy_course_id from public.mentor_orders where id = $1)", [receipt.order_id]), course);
    await db.query("update public.academy_courses set published=false where id=$1", [course]);
    await asActor(db, ids.buyer);
    assert.equal(await available(course), false);
    await assert.rejects(submit(course, randomUUID()), /academy_course_offer_unavailable/);
    await assert.rejects(submit(otherCourse), /request_conflict/);
    assert.deepEqual(await submit(course), receipt);
    assert.equal(await select(db, "public.submit_mentor_payment_claim($1,'course claim')", [receipt.order_id]), receipt.claim_id);
    assert.equal(await select(db, "public.wavekb_schema_version()"), "202611290007");
  } finally {
    await db.close();
  }
});

test("the real ordered Academy transaction fails closed on hosted billing and leaves legacy receipts intact", async () => {
  const db = await createCheckoutDatabase();
  try {
    await prepareCurrentCheckout(db);
    const existing = await submitCheckout(db);
    await db.exec(`
      create schema storage;
      create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
      create table storage.objects(bucket_id text,name text);
      create function storage.foldername(name text) returns text[] language sql immutable as $$
        select (string_to_array(name,'/'))[1:cardinality(string_to_array(name,'/'))-1];
      $$;
      alter table storage.objects enable row level security;
      create table public.public_strategy_snapshots(id uuid);
      create table public.post_comments(marker_key text);
      create or replace function public.wavekb_schema_version()
        returns text language sql stable as $$ select '202611270005'::text $$;
      update public.membership_commerce_settings set billing_enabled=true where singleton;
    `);
    let transaction = await readFile(new URL("../scripts/academy-commerce-cutover.sql", import.meta.url), "utf8");
    for (const match of [...transaction.matchAll(/^\\ir \.\.\/supabase\/migrations\/(\S+)$/gm)]) {
      const migration = await checkoutMigration(match[1]);
      transaction = transaction.replace(match[0], () => migration);
    }
    const marker = () => select(db, "public.wavekb_schema_version()");
    await assert.rejects(db.exec(transaction), /academy_hosted_billing_must_be_closed/);
    await db.exec("rollback");
    assert.equal(await marker(), "202611270005");
    await db.exec("update public.membership_commerce_settings set billing_enabled=false,updated_at=now() where singleton");
    await assert.rejects(db.exec(transaction), /academy_hosted_billing_drain_incomplete/);
    await db.exec("rollback");
    assert.equal(await marker(), "202611270005");
    await db.exec("update public.membership_commerce_settings set updated_at=now()-interval '10 minutes' where singleton");
    await assert.rejects(db.exec(transaction.replace(/\ncommit;\s*$/, "\nselect 1/0;\ncommit;\n")), /division by zero/);
    await db.exec("rollback");
    assert.equal(await marker(), "202611270005");
    assert.equal(await select(db, "to_regclass('public.academy_courses')"), null);
    await db.exec(transaction);
    assert.equal(await marker(), "202611290007");
    assert.equal(await select(db, "(select billing_enabled from public.membership_commerce_settings where singleton)"), false);
    await asActor(db, ids.buyer);
    assert.deepEqual(await submitCheckout(db), existing);
  } finally {
    await db.close();
  }
});
