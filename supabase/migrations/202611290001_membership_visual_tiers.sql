-- Publish the annual Academy City membership catalog without rewriting any
-- historical order, grant, quote, or payment snapshot.
-- Applied by the ordered Academy release transaction.

insert into public.membership_plans(key,title,description,benefits,enabled,ai_daily_limit,mentor_discount_bps)
values
  ('vip','VIP 会员','年度单次购买，不自动续费；每日 50 次平台 AI 分析，导师服务享 9 折。',
    '{"ai_daily_analysis":"每日 50 次平台 AI 分析（不限制自带 Key）","mentor_discount":"导师服务享 9 折"}',true,50,1000),
  ('svip','SVIP 会员','年度单次购买，不自动续费；每日 200 次平台 AI 分析，导师服务享 8 折。',
    '{"ai_daily_analysis":"每日 200 次平台 AI 分析（不限制自带 Key）","mentor_discount":"导师服务享 8 折"}',true,200,2000)
on conflict(key) do update set
  title=excluded.title,
  description=excluded.description,
  benefits=excluded.benefits,
  enabled=excluded.enabled,
  ai_daily_limit=excluded.ai_daily_limit,
  mentor_discount_bps=excluded.mentor_discount_bps,
  revision=membership_plans.revision+1,
  updated_at=now()
where (membership_plans.title,membership_plans.description,membership_plans.benefits,membership_plans.enabled,
       membership_plans.ai_daily_limit,membership_plans.mentor_discount_bps)
  is distinct from
      (excluded.title,excluded.description,excluded.benefits,excluded.enabled,
       excluded.ai_daily_limit,excluded.mentor_discount_bps);

-- Existing monthly and noncanonical prices remain referentially available to
-- historical orders, but no longer appear in the public purchase catalog.
update public.membership_prices
set published=false,revision=revision+1,updated_at=now()
where published and not (
  currency='USD' and term_months=12 and plan_key in ('vip','svip')
);

insert into public.membership_prices(plan_key,term_months,amount_minor,currency,published)
values ('vip',12,5200,'USD',true),('svip',12,18800,'USD',true)
on conflict(plan_key,term_months,currency) do update set
  amount_minor=excluded.amount_minor,
  published=excluded.published,
  revision=membership_prices.revision+1,
  updated_at=now()
where (membership_prices.amount_minor,membership_prices.published)
  is distinct from (excluded.amount_minor,excluded.published);

-- Keep the wallet-aware source union introduced by 202610100005. Tier rank
-- and numeric benefits are intentionally independent: the highest active tier
-- wins while each quota/discount uses the greatest frozen or live value.
create or replace function public.membership_effective_entitlements(p_user_id uuid)
returns jsonb language sql stable security definer set search_path='' as $$
  with eligible as (
    select public.membership_user_is_eligible(p_user_id) as value
  ), sources as (
    select g.plan_key,p.ai_daily_limit,p.mentor_discount_bps
    from public.membership_grants g
    join public.membership_plans p on p.key=g.plan_key
    where g.user_id=p_user_id and g.status='active' and p.enabled
      and g.starts_at<=now() and g.ends_at>now()
    union all
    select g.plan_key,g.ai_daily_limit_snapshot,g.mentor_discount_bps_snapshot
    from public.membership_purchase_grants g
    join public.membership_plans p on p.key=g.plan_key
    join public.membership_orders o on o.id=g.order_id
    where g.user_id=p_user_id and g.status='active' and p.enabled
      and g.starts_at<=now() and g.ends_at>now() and o.status='paid' and o.payment_mode='live'
    union all
    select g.plan_key,g.ai_daily_limit_snapshot,g.mentor_discount_bps_snapshot
    from public.membership_wallet_grants g
    join public.membership_plans p on p.key=g.plan_key
    join public.membership_wallet_orders o on o.id=g.order_id
    where g.user_id=p_user_id and g.status='active' and p.enabled
      and g.starts_at<=now() and g.ends_at>now() and o.status='paid'
  ), recognized as (
    select * from sources where plan_key in ('vip','svip')
  ), aggregate as (
    select
      case when exists(select 1 from recognized where plan_key='svip') then 'svip'
           when exists(select 1 from recognized where plan_key='vip') then 'vip'
           else 'none' end as membership_tier,
      coalesce((select max(ai_daily_limit) from sources),0) as ai_daily_limit,
      coalesce((select max(mentor_discount_bps) from sources),0) as mentor_discount_bps
  )
  select jsonb_build_object(
    'user_id',p_user_id,
    'eligible',e.value,
    'has_vip',e.value and a.membership_tier in ('vip','svip'),
    'membership_tier',case when e.value then a.membership_tier else 'none' end,
    'ai_daily_limit',case when e.value then a.ai_daily_limit else 0 end,
    'mentor_discount_bps',case when e.value then a.mentor_discount_bps else 0 end
  )
  from eligible e cross join aggregate a;
$$;

revoke all on function public.membership_effective_entitlements(uuid) from public,anon,authenticated,service_role;

create or replace function public.wavekb_schema_version()
returns text language sql stable security definer set search_path = ''
as $$ select '202611290001'::text $$;
revoke all on function public.wavekb_schema_version() from public,anon,authenticated,service_role;
grant execute on function public.wavekb_schema_version() to anon,authenticated,service_role;
notify pgrst,'reload schema';
