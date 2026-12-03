begin;
set local lock_timeout = '5s';

create table if not exists public.site_analytics_events (
  id uuid primary key,
  visitor text not null check (visitor ~ '^[0-9a-f]{64}$'),
  session_id text not null check (session_id ~ '^[0-9a-f]{64}$'),
  event text not null check (event in (
    'page_view', 'reading_start', 'reading_search', 'community_open', 'post_published',
    'comment_published', 'tool_open', 'login_completed', 'sign_up_completed', 'uid_activated', 'checkout_open'
  )),
  area text not null check (area in (
    'home', 'community', 'library', 'knowledge', 'tools', 'account', 'membership', 'learning', 'research', 'other'
  )),
  source text not null check (source in ('direct', 'search', 'social', 'external', 'internal')),
  occurred_at timestamptz not null,
  occurred_day date generated always as ((occurred_at at time zone 'UTC')::date) stored
);

create index if not exists site_analytics_events_day_idx on public.site_analytics_events (occurred_day);
create index if not exists site_analytics_events_session_day_idx on public.site_analytics_events (session_id, occurred_day);

create table if not exists public.site_analytics_retention (
  singleton boolean primary key default true check (singleton),
  pruned_on date not null default '-infinity'
);
insert into public.site_analytics_retention default values on conflict (singleton) do nothing;

alter table public.site_analytics_events enable row level security;
alter table public.site_analytics_retention enable row level security;
revoke all on public.site_analytics_events, public.site_analytics_retention from public, anon, authenticated, service_role;

create or replace function public.prune_site_analytics()
returns integer language plpgsql security definer set search_path = '' as $$
declare
  utc_today date := (statement_timestamp() at time zone 'UTC')::date;
  removed integer := 0;
begin
  if exists (select 1 from public.site_analytics_retention where pruned_on < utc_today)
    and pg_try_advisory_xact_lock(hashtext('wavekb.site_analytics.retention'), 0) then
    update public.site_analytics_retention set pruned_on = utc_today where pruned_on < utc_today;
    if found then
      delete from public.site_analytics_events where occurred_day < utc_today - 89;
      get diagnostics removed = row_count;
    end if;
  end if;
  return removed;
end;
$$;

create or replace function public.record_site_analytics(p_events jsonb)
returns integer language plpgsql security definer set search_path = '' as $$
declare
  received_at timestamptz := statement_timestamp();
  quota_bucket text;
  inserted integer;
begin
  if jsonb_typeof(p_events) is distinct from 'array' then
    raise exception 'invalid_analytics_batch' using errcode = '22023';
  end if;
  if jsonb_array_length(p_events) not between 1 and 20 then
    raise exception 'invalid_analytics_batch' using errcode = '22023';
  end if;

  if exists (
    select 1 from jsonb_to_recordset(p_events) as candidate(at timestamptz)
    where candidate.at is null
      or candidate.at not between received_at - interval '1 day' and received_at + interval '1 minute'
  ) then
    raise exception 'invalid_analytics_timestamp' using errcode = '22023';
  end if;

  -- A stable lock order allows batches to contain several sessions without deadlocking.
  for quota_bucket in
    select distinct candidate.session || ':' || ((candidate.at at time zone 'UTC')::date)::text as bucket
    from jsonb_to_recordset(p_events) as candidate(session text, at timestamptz)
    order by bucket
  loop
    if quota_bucket is null then
      raise exception 'invalid_analytics_batch' using errcode = '22023';
    end if;
    perform pg_advisory_xact_lock(hashtextextended('wavekb.site_analytics.quota:' || quota_bucket, 0));
  end loop;

  with candidates as (
    select distinct on (candidate.id) candidate.*, (candidate.at at time zone 'UTC')::date as day
    from jsonb_to_recordset(p_events) as candidate(
      id uuid, visitor text, session text, event text, area text, source text, at timestamptz
    )
    where not exists (select 1 from public.site_analytics_events stored where stored.id = candidate.id)
    order by candidate.id, candidate.at
  ), numbered as (
    select candidates.*, row_number() over (partition by session, day order by at, id) as position
    from candidates
  ), quotas as (
    select bucket.session, bucket.day, 300 - (
      select count(*) from public.site_analytics_events stored
      where stored.session_id = bucket.session and stored.occurred_day = bucket.day
    ) as available
    from (select distinct session, day from numbered) as bucket
  )
  insert into public.site_analytics_events (id, visitor, session_id, event, area, source, occurred_at)
  select numbered.id, numbered.visitor, numbered.session, numbered.event, numbered.area, numbered.source, numbered.at
  from numbered join quotas on numbered.session = quotas.session and numbered.day = quotas.day
  where numbered.position <= quotas.available
  on conflict (id) do nothing;

  get diagnostics inserted = row_count;
  perform public.prune_site_analytics();
  return inserted;
end;
$$;

create or replace function public.get_site_analytics(p_days integer)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  utc_today date := (statement_timestamp() at time zone 'UTC')::date;
  start_day date;
  report jsonb;
begin
  if public.is_admin() is not true then
    raise exception 'admin_required' using errcode = '42501';
  end if;
  if p_days is null or p_days not between 1 and 90 then
    raise exception 'invalid_analytics_period' using errcode = '22023';
  end if;
  start_day := utc_today - (p_days - 1);

  with range_events as materialized (
    select * from public.site_analytics_events where occurred_day between start_day and utc_today
  ), page_views as materialized (
    select * from range_events where event = 'page_view'
  ), entrances as materialized (
    select distinct on (session_id) session_id, source, occurred_at
    from page_views order by session_id, occurred_at, id
  ), signups as materialized (
    select e.session_id, min(e.occurred_at) as occurred_at
    from range_events e join entrances using (session_id)
    where e.event = 'sign_up_completed' and e.occurred_at >= entrances.occurred_at
    group by e.session_id
  ), activations as (
    select distinct e.session_id from range_events e join signups using (session_id)
    where e.event = 'uid_activated' and e.occurred_at >= signups.occurred_at
  ), day_counts as (
    select occurred_day, count(*) as views, count(distinct visitor) as visitors
    from page_views group by occurred_day
  ), area_counts as (
    select area as key, count(*) as views, count(distinct visitor) as visitors
    from page_views group by area
  ), source_counts as (
    select source as key, count(*) as sessions from entrances group by source
  ), event_counts as (
    select event as key, count(*) as count, count(distinct session_id) as sessions
    from range_events group by event
  )
  select jsonb_build_object(
    'days', p_days,
    'totals', (select jsonb_build_object(
      'views', count(*), 'visitors', count(distinct visitor), 'sessions', count(distinct session_id)
    ) from page_views),
    'trend', (select jsonb_agg(jsonb_build_object(
      'date', to_char((start_day + offsets.n)::timestamp, 'YYYY-MM-DD'),
      'views', coalesce(day_counts.views, 0), 'visitors', coalesce(day_counts.visitors, 0)
    ) order by offsets.n)
    from generate_series(0, p_days - 1) offsets(n)
    left join day_counts on day_counts.occurred_day = start_day + offsets.n),
    'areas', coalesce((select jsonb_agg(to_jsonb(area_counts) order by views desc, key) from area_counts), '[]'::jsonb),
    'sources', coalesce((select jsonb_agg(to_jsonb(source_counts) order by sessions desc, key) from source_counts), '[]'::jsonb),
    'events', coalesce((select jsonb_agg(to_jsonb(event_counts) order by count desc, key) from event_counts), '[]'::jsonb),
    'funnel', jsonb_build_array(
      jsonb_build_object('key', 'visited', 'sessions', (select count(*) from entrances)),
      jsonb_build_object('key', 'signup', 'sessions', (select count(*) from signups)),
      jsonb_build_object('key', 'activated', 'sessions', (select count(*) from activations))
    )
  ) into report;
  return report;
end;
$$;

revoke all on function public.prune_site_analytics(), public.record_site_analytics(jsonb), public.get_site_analytics(integer)
  from public, anon, authenticated, service_role;
grant execute on function public.prune_site_analytics(), public.record_site_analytics(jsonb) to service_role;
grant execute on function public.get_site_analytics(integer) to authenticated;

-- Analytics is additive and does not change the Academy commerce schema marker.
notify pgrst, 'reload schema';
commit;
