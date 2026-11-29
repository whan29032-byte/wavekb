-- Applied by the ordered Academy release transaction.

alter table public.mentor_offers
  add column if not exists image_url text;

alter table public.mentor_offers
  drop constraint if exists mentor_offers_image_url_check;
alter table public.mentor_offers
  add constraint mentor_offers_image_url_check check (
    image_url is null
    or image_url ~ (
      '^/storage/v1/object/public/mentor-course-covers/'
      || mentor_id::text || '/' || id::text || '/[A-Za-z0-9_-]+[.](jpg|jpeg|png|webp)$'
    )
  );

-- The existing offer-owner policy consults mentor_profiles under the caller's RLS.
drop policy if exists mentor_profiles_owner_read on public.mentor_profiles;
create policy mentor_profiles_owner_read
on public.mentor_profiles for select to authenticated
using (owner_id = (select auth.uid()));

create or replace function public.list_mentor_catalog()
returns table (
  mentor_id uuid,
  display_name text,
  headline text,
  bio text,
  avatar_url text,
  specialties text[],
  credentials text[],
  languages text[],
  verification_label text,
  offers jsonb
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    mentor.id,
    mentor.display_name,
    mentor.headline,
    mentor.bio,
    public.mentor_display_avatar(mentor.owner_id, mentor.avatar_url),
    mentor.specialties,
    mentor.credentials,
    mentor.languages,
    mentor.verification_label,
    coalesce(
      jsonb_agg(
        jsonb_build_object(
          'id', offer.id,
          'mentor_id', offer.mentor_id,
          'name', offer.name,
          'description', offer.description,
          'image_url', offer.image_url,
          'price_cents', offer.price_cents,
          'currency', offer.currency,
          'duration_days', offer.duration_days,
          'weekly_questions', offer.weekly_questions,
          'active', offer.active,
          'sort_order', offer.sort_order
        )
        order by offer.sort_order, offer.created_at
      ) filter (where offer.id is not null and offer.active),
      '[]'::jsonb
    )
  from public.mentor_profiles mentor
  left join public.mentor_offers offer on offer.mentor_id = mentor.id
  where mentor.active
  group by mentor.id
  order by mentor.sort_order, mentor.created_at;
$$;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'mentor-course-covers',
  'mentor-course-covers',
  true,
  5242880,
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists mentor_course_covers_public_read on storage.objects;
drop policy if exists mentor_course_covers_owner_read on storage.objects;
create policy mentor_course_covers_owner_read
on storage.objects for select to authenticated
using (
  bucket_id = 'mentor-course-covers'
  and (
    public.mentor_is_admin()
    or (cardinality(storage.foldername(name)) = 2 and exists (
      select 1
      from public.mentor_profiles mentor
      join public.mentor_offers offer on offer.mentor_id = mentor.id
      where mentor.id::text = (storage.foldername(storage.objects.name))[1]
        and offer.id::text = (storage.foldername(storage.objects.name))[2]
        and mentor.owner_id = auth.uid()
    ))
  )
);

drop policy if exists mentor_course_covers_owner_insert on storage.objects;
create policy mentor_course_covers_owner_insert
on storage.objects for insert to authenticated
with check (
  bucket_id = 'mentor-course-covers'
  and (
    public.mentor_is_admin()
    or (
      cardinality(storage.foldername(name)) = 2
      and exists (
        select 1
        from public.mentor_profiles mentor
        join public.mentor_offers offer on offer.mentor_id = mentor.id
        where mentor.id::text = (storage.foldername(storage.objects.name))[1]
          and offer.id::text = (storage.foldername(storage.objects.name))[2]
          and mentor.owner_id = auth.uid()
      )
    )
  )
);

drop policy if exists mentor_course_covers_owner_update on storage.objects;
create policy mentor_course_covers_owner_update
on storage.objects for update to authenticated
using (
  bucket_id = 'mentor-course-covers'
  and (
    public.mentor_is_admin()
    or (cardinality(storage.foldername(name)) = 2 and exists (
      select 1
      from public.mentor_profiles mentor
      join public.mentor_offers offer on offer.mentor_id = mentor.id
      where mentor.id::text = (storage.foldername(storage.objects.name))[1]
        and offer.id::text = (storage.foldername(storage.objects.name))[2]
        and mentor.owner_id = auth.uid()
    ))
  )
)
with check (
  bucket_id = 'mentor-course-covers'
  and (
    public.mentor_is_admin()
    or (cardinality(storage.foldername(name)) = 2 and exists (
      select 1
      from public.mentor_profiles mentor
      join public.mentor_offers offer on offer.mentor_id = mentor.id
      where mentor.id::text = (storage.foldername(storage.objects.name))[1]
        and offer.id::text = (storage.foldername(storage.objects.name))[2]
        and mentor.owner_id = auth.uid()
    ))
  )
);

drop policy if exists mentor_course_covers_owner_delete on storage.objects;
create policy mentor_course_covers_owner_delete
on storage.objects for delete to authenticated
using (
  bucket_id = 'mentor-course-covers'
  and (
    public.mentor_is_admin()
    or (cardinality(storage.foldername(name)) = 2 and exists (
      select 1
      from public.mentor_profiles mentor
      join public.mentor_offers offer on offer.mentor_id = mentor.id
      where mentor.id::text = (storage.foldername(storage.objects.name))[1]
        and offer.id::text = (storage.foldername(storage.objects.name))[2]
        and mentor.owner_id = auth.uid()
    ))
  )
);

create or replace function public.wavekb_schema_version()
returns text
language sql
stable
security definer
set search_path = ''
as $$ select '202611290003'::text; $$;

revoke all on function public.wavekb_schema_version() from public;
grant execute on function public.wavekb_schema_version() to anon, authenticated, service_role;

notify pgrst, 'reload schema';
