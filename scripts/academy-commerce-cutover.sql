-- Keep all Academy DDL and the annual catalog change behind one commit.
-- Run only through the production workflow with ON_ERROR_STOP enabled.
begin;
select pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('wavekb:academy-commerce-cutover',0));

do $academy_guard$
declare v_billing_enabled boolean; v_billing_changed_at timestamptz;
begin
  if public.wavekb_schema_version() is distinct from '202611270005'
    or pg_catalog.to_regclass('public.public_strategy_snapshots') is null
    or not exists (
      select 1 from information_schema.columns
      where table_schema='public' and table_name='post_comments' and column_name='marker_key'
    ) then
    raise exception 'academy_cutover_requires_live_trading_schema';
  end if;
  select billing_enabled,updated_at into v_billing_enabled,v_billing_changed_at
    from public.membership_commerce_settings where singleton for update;
  if not found or v_billing_enabled is distinct from false then
    raise exception 'academy_hosted_billing_must_be_closed';
  end if;
  if v_billing_changed_at is null or v_billing_changed_at > clock_timestamp()-interval '7 minutes' then
    raise exception 'academy_hosted_billing_drain_incomplete';
  end if;
end;
$academy_guard$;

\ir ../supabase/migrations/202611290001_membership_visual_tiers.sql
\ir ../supabase/migrations/202611290002_membership_visual_tiers_policy.sql
\ir ../supabase/migrations/202611290003_mentor_offer_covers.sql
\ir ../supabase/migrations/202611290004_mentor_usdt_networks.sql
\ir ../supabase/migrations/202611290005_membership_usdt_only.sql
\ir ../supabase/migrations/202611290006_academy_course_catalog.sql
\ir ../supabase/migrations/202611290007_academy_course_checkout.sql

commit;
