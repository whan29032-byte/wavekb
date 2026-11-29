-- Applied inside the ordered Academy release transaction. No historical data is regrouped.
create table public.academy_courses (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(btrim(title)) between 1 and 160),
  description text not null default '' check (char_length(description) <= 12000),
  image_url text check (
    image_url is null or image_url ~ (
      '^/storage/v1/object/public/academy-course-covers/' || id::text ||
      '/[A-Za-z0-9_-]+[.](jpg|jpeg|png|webp)$'
    )
  ),
  sort_order integer not null default 100,
  published boolean not null default false,
  revision integer not null default 1 check (revision > 0)
);

-- A short compare-and-swap token protects edits to long text and cover references
-- without copying private draft content into PostgREST request URLs.
create function public.bump_academy_course_revision()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.revision := old.revision + 1;
  return new;
end;
$$;
revoke all on function public.bump_academy_course_revision() from public, anon, authenticated, service_role;
create trigger academy_course_revision before update on public.academy_courses
  for each row when (old.* is distinct from new.*)
  execute function public.bump_academy_course_revision();

-- Enforce ownership even if a mentor or admin later edits the underlying offer.
alter table public.mentor_offers
  add constraint mentor_offers_id_mentor_unique unique (id, mentor_id);
create table public.academy_course_instructors (
  offer_id uuid primary key,
  mentor_id uuid not null,
  course_id uuid not null references public.academy_courses(id) on delete restrict,
  sort_order integer not null default 100,
  enabled boolean not null default true,
  foreign key (offer_id, mentor_id) references public.mentor_offers(id, mentor_id) on delete cascade
);
create unique index academy_course_one_enabled_instructor
  on public.academy_course_instructors(course_id, mentor_id) where enabled;
create index academy_course_binding_order
  on public.academy_course_instructors(course_id, sort_order, offer_id);

alter table public.academy_courses enable row level security;
alter table public.academy_course_instructors enable row level security;
revoke all on public.academy_courses, public.academy_course_instructors from public, anon, authenticated;
grant select, delete on public.academy_courses to authenticated;
grant insert(id,title,description,image_url,sort_order,published) on public.academy_courses to authenticated;
grant select, insert, delete on public.academy_course_instructors to authenticated;
grant update(title, description, image_url, sort_order, published) on public.academy_courses to authenticated;
grant update(sort_order, enabled) on public.academy_course_instructors to authenticated;
create policy academy_courses_active_admin on public.academy_courses for all to authenticated
  using ((select public.mentor_is_admin())) with check ((select public.mentor_is_admin()));
create policy academy_course_instructors_active_admin on public.academy_course_instructors for all to authenticated
  using ((select public.mentor_is_admin())) with check ((select public.mentor_is_admin()));

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('academy-course-covers','academy-course-covers',true,5242880,array['image/jpeg','image/png','image/webp']);
-- Public bucket serves course images by URL; browsing metadata and uploading are admin-only.
create policy academy_course_covers_active_admin on storage.objects for all to authenticated
  using (bucket_id='academy-course-covers' and (select public.mentor_is_admin()))
  with check (
    bucket_id='academy-course-covers' and (select public.mentor_is_admin()) and exists (
      select 1 from public.academy_courses c
      where c.id::text=split_part(storage.objects.name,'/',1)
        and storage.objects.name ~ ('^' || c.id::text || '/[A-Za-z0-9_-]+[.](jpg|jpeg|png|webp)$')
    )
  );

create function public.list_academy_courses()
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'courses', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id',c.id,'title',c.title,'description',c.description,'image_url',c.image_url,'sort_order',c.sort_order,
        'instructors',coalesce((
          select jsonb_agg(jsonb_build_object(
            'mentor_id',m.id,'mentor_name',m.display_name,'mentor_headline',m.headline,'offer_id',o.id,
            'price_cents',o.price_cents,'duration_days',o.duration_days,'weekly_question_limit',o.weekly_questions
          ) order by a.sort_order,a.offer_id)
          from public.academy_course_instructors a
          join public.mentor_offers o on (o.id,o.mentor_id)=(a.offer_id,a.mentor_id)
          join public.mentor_profiles m on m.id=a.mentor_id
          join public.profiles owner_profile on owner_profile.id=m.owner_id and owner_profile.account_status='active'
          where a.course_id=c.id and a.enabled and o.active and o.currency='USDT' and o.price_cents>0 and m.active
        ),'[]'::jsonb)
      ) order by c.sort_order,c.id) from public.academy_courses c where c.published
    ),'[]'::jsonb),
    -- Only expose IDs already visible in the public mentor catalog; never expose a draft
    -- course or association here. Disabling/unpublishing alone never republishes a legacy card.
    'standalone_excluded_offer_ids',coalesce((
      select jsonb_agg(a.offer_id order by a.offer_id)
      from public.academy_course_instructors a
      join public.mentor_offers o on o.id=a.offer_id
      join public.mentor_profiles m on m.id=a.mentor_id
      where o.active and m.active
    ),'[]'::jsonb)
  );
$$;
revoke all on function public.list_academy_courses() from public;
grant execute on function public.list_academy_courses() to anon, authenticated, service_role;

create or replace function public.wavekb_schema_version()
returns text language sql stable security definer set search_path = ''
as $$ select '202611290006'::text; $$;
revoke all on function public.wavekb_schema_version() from public;
grant execute on function public.wavekb_schema_version() to anon, authenticated, service_role;
notify pgrst, 'reload schema';
