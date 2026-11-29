import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { PGlite } from "@electric-sql/pglite";

const migrationUrl = new URL("../supabase/migrations/202611290003_mentor_offer_covers.sql", import.meta.url);
const ownerId = "11111111-1111-4111-8111-111111111111";
const strangerId = "22222222-2222-4222-8222-222222222222";
const mentorId = "33333333-3333-4333-8333-333333333333";
const offerId = "44444444-4444-4444-8444-444444444444";

async function createDatabase() {
  const database = new PGlite();
  await database.exec(`
    create role anon;
    create role authenticated;
    create role service_role;
    create schema auth;
    create schema storage;
    create function auth.uid() returns uuid language sql stable as $$
      select nullif(current_setting('test.actor', true), '')::uuid
    $$;
    create function storage.foldername(path text) returns text[] language sql immutable as $$
      select string_to_array(regexp_replace(path, '/[^/]+$', ''), '/')
    $$;
    create table public.profiles (id uuid primary key, avatar_url text);
    create table public.mentor_profiles (
      id uuid primary key, owner_id uuid, display_name text, headline text default '', bio text default '',
      avatar_url text, specialties text[] default '{}', credentials text[] default '{}', languages text[] default '{}',
      verification_label text default '', active boolean default true, sort_order integer default 100,
      created_at timestamptz default now(), updated_at timestamptz default now()
    );
    create table public.mentor_offers (
      id uuid primary key, mentor_id uuid not null references public.mentor_profiles(id), name text not null,
      description text not null default '', price_cents integer not null, currency text not null default 'USDT',
      duration_days integer not null, weekly_questions integer not null, active boolean not null default true,
      sort_order integer not null default 100, created_at timestamptz default now(), updated_at timestamptz default now()
    );
    create table storage.buckets (
      id text primary key, name text not null, public boolean not null default false,
      file_size_limit bigint, allowed_mime_types text[]
    );
    create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text not null, name text not null);
    alter table storage.objects enable row level security;
    alter table public.mentor_profiles enable row level security;
    alter table public.mentor_offers enable row level security;
    create function public.mentor_is_admin() returns boolean language sql stable as $$
      select current_setting('test.admin', true) = 'true'
    $$;
    create policy mentor_profiles_admin_all on public.mentor_profiles for all to authenticated
      using (public.mentor_is_admin()) with check (public.mentor_is_admin());
    create policy mentor_offers_owner_write on public.mentor_offers for all
      using (public.mentor_is_admin() or exists (
        select 1 from public.mentor_profiles profile where profile.id = mentor_id and profile.owner_id = auth.uid()
      ))
      with check (public.mentor_is_admin() or exists (
        select 1 from public.mentor_profiles profile where profile.id = mentor_id and profile.owner_id = auth.uid()
      ));
    create function public.mentor_display_avatar(uuid, text) returns text language sql stable as $$ select $2 $$;
    create function public.wavekb_schema_version() returns text language sql stable as $$ select '202611290002'::text $$;
    create function public.get_my_mentor_settings() returns jsonb language sql stable security definer set search_path = public as $$
      select jsonb_build_object('profile', to_jsonb(m), 'offers', coalesce((select jsonb_agg(to_jsonb(o) order by o.sort_order) from public.mentor_offers o where o.mentor_id=m.id), '[]'::jsonb), 'payment_methods', '[]'::jsonb)
      from public.mentor_profiles m where m.owner_id=auth.uid()
    $$;
    create function public.admin_list_mentor_catalog_v2() returns table (id uuid, mentor_offers jsonb) language sql stable security definer set search_path = public as $$
      select m.id, coalesce((select jsonb_agg(to_jsonb(o) order by o.sort_order) from public.mentor_offers o where o.mentor_id=m.id), '[]'::jsonb)
      from public.mentor_profiles m where public.mentor_is_admin()
    $$;
    insert into public.profiles(id) values ('${ownerId}'), ('${strangerId}');
    insert into public.mentor_profiles(id, owner_id, display_name, active, sort_order)
      values ('${mentorId}', '${ownerId}', '封面导师', true, 10);
    insert into public.mentor_offers(id, mentor_id, name, description, price_cents, duration_days, weekly_questions, sort_order)
      values ('${offerId}', '${mentorId}', '封面课程', '真实方案说明', 12800, 30, 3, 20);
  `);
  await database.exec(await readFile(migrationUrl, "utf8"));
  await database.exec(`
    grant usage on schema auth, storage to anon, authenticated;
    grant execute on function auth.uid() to authenticated;
    grant select, insert, update, delete on storage.objects to anon, authenticated;
    grant select on public.mentor_profiles to authenticated;
    grant select, insert, update on public.mentor_offers to authenticated;
  `);
  return database;
}

test("cover migration publishes nullable image_url through public, owner, and admin catalog paths", async () => {
  const database = await createDatabase();
  try {
    const imageUrl = "/storage/v1/object/public/mentor-course-covers/33333333-3333-4333-8333-333333333333/44444444-4444-4444-8444-444444444444/cover.webp";
    assert.equal((await database.query("select offers from public.list_mentor_catalog()")).rows[0].offers[0].image_url, null);
    await database.query("select set_config('test.actor',$1,false)", [ownerId]);
    await database.exec("set role authenticated");
    const written = await database.query("update public.mentor_offers set image_url=$1 where id=$2 returning id", [imageUrl, offerId]);
    assert.deepEqual(written.rows, [{ id: offerId }]);
    await database.exec("reset role");
    const publicCatalog = await database.query("select offers from public.list_mentor_catalog()");
    assert.equal(publicCatalog.rows[0].offers[0].image_url, imageUrl);

    const owner = await database.query("select public.get_my_mentor_settings() as settings");
    assert.equal(owner.rows[0].settings.offers[0].image_url, imageUrl);

    await database.query("select set_config('test.admin','true',false)");
    const admin = await database.query("select mentor_offers from public.admin_list_mentor_catalog_v2()");
    assert.equal(admin.rows[0].mentor_offers[0].image_url, imageUrl);
    assert.equal((await database.query("select public.wavekb_schema_version() as version")).rows[0].version, "202611290003");
  } finally {
    await database.close();
  }
});

test("cover downloads are public while metadata and writes are owner/admin scoped", async () => {
  const database = await createDatabase();
  try {
    const bucket = (await database.query("select public,file_size_limit,allowed_mime_types from storage.buckets where id='mentor-course-covers'")).rows[0];
    assert.deepEqual(bucket, {
      public: true,
      file_size_limit: 5 * 1024 * 1024,
      allowed_mime_types: ["image/jpeg", "image/png", "image/webp"],
    });

    const validPath = `${mentorId}/${offerId}/cover.webp`;
    await database.query("select set_config('test.actor',$1,false)", [ownerId]);
    await database.exec("set role authenticated");
    await database.query("insert into storage.objects(bucket_id,name) values('mentor-course-covers',$1)", [validPath]);
    assert.deepEqual((await database.query("select name from storage.objects")).rows, [{ name: validPath }]);
    await database.exec("reset role");

    await database.exec("set role anon");
    assert.deepEqual((await database.query("select name from storage.objects")).rows, []);
    await database.exec("reset role");

    await database.query("select set_config('test.actor',$1,false)", [strangerId]);
    await database.exec("set role authenticated");
    assert.deepEqual((await database.query("select name from storage.objects")).rows, []);
    await assert.rejects(database.query("insert into storage.objects(bucket_id,name) values('mentor-course-covers',$1)", [validPath]), /row-level security/i);
    assert.equal((await database.query("delete from storage.objects where name=$1 returning name", [validPath])).rows.length, 0);
    assert.equal((await database.query("update storage.objects set name=name where name=$1 returning name", [validPath])).rows.length, 0);
    assert.equal((await database.query("update public.mentor_offers set image_url=null where id=$1 returning id", [offerId])).rows.length, 0);
    await database.exec("reset role");

    await database.query("select set_config('test.admin','true',false)");
    await database.exec("set role authenticated");
    assert.deepEqual((await database.query("select name from storage.objects")).rows, [{ name: validPath }]);
    assert.deepEqual((await database.query("delete from storage.objects where name=$1 returning name", [validPath])).rows, [{ name: validPath }]);
    await database.exec("reset role");
  } finally {
    await database.close();
  }
});

test("an offer accepts only a canonical cover reference belonging to its own mentor and offer", async () => {
  const database = await createDatabase();
  const prefix = "/storage/v1/object/public/mentor-course-covers";
  try {
    await database.query("select set_config('test.actor',$1,false)", [ownerId]);
    await database.exec("set role authenticated");
    for (const reference of [
      `https://untrusted.example${prefix}/${mentorId}/${offerId}/cover.webp`,
      `${prefix}/${strangerId}/${offerId}/cover.webp`,
      `${prefix}/${mentorId}/55555555-5555-4555-8555-555555555555/cover.webp`,
      `${prefix}/${mentorId}/${offerId}/../cover.webp`,
      `${prefix}/${mentorId}/${offerId}/cover.webp?token=untrusted`,
      `${prefix}/${mentorId}/${offerId}/cover.svg`,
    ]) {
      await assert.rejects(database.query("update public.mentor_offers set image_url=$1 where id=$2", [reference, offerId]), /mentor_offers_image_url_check/);
    }
  } finally {
    await database.close();
  }
});

test("cover policy rejects malformed and cross-offer paths even for a mentor owner", async () => {
  const database = await createDatabase();
  try {
    await database.query("select set_config('test.actor',$1,false)", [ownerId]);
    await database.exec("set role authenticated");
    for (const path of [
      `${mentorId}/not-a-uuid/cover.webp`,
      `${strangerId}/${offerId}/cover.webp`,
      `${mentorId}/55555555-5555-4555-8555-555555555555/cover.webp`,
      `${mentorId}/${offerId}/nested/cover.webp`,
    ]) {
      await assert.rejects(database.query("insert into storage.objects(bucket_id,name) values('mentor-course-covers',$1)", [path]), /row-level security/i);
    }
    await database.exec("reset role");
  } finally {
    await database.close();
  }
});
