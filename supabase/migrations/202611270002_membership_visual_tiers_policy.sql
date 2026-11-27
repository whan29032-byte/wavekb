-- Enforce the annual VIP/SVIP product contract at every new-write and
-- checkout boundary. Existing orders, grants, and snapshots remain untouched.
begin;

create or replace function public.membership_price_policy_is_canonical(
  p_plan_key text,p_term_months integer,p_amount_minor bigint,p_currency text)
returns boolean language sql immutable parallel safe set search_path='' as $$
  select p_term_months=12 and p_currency='USD' and (
    (p_plan_key='vip' and p_amount_minor=5200) or
    (p_plan_key='svip' and p_amount_minor=18800)
  );
$$;

create or replace function public.membership_entitlements_policy_is_canonical(
  p_plan_key text,p_ai_daily_limit integer,p_mentor_discount_bps integer)
returns boolean language sql immutable parallel safe set search_path='' as $$
  select (p_plan_key='vip' and p_ai_daily_limit=50 and p_mentor_discount_bps=1000)
    or (p_plan_key='svip' and p_ai_daily_limit=200 and p_mentor_discount_bps=2000);
$$;

create or replace function public.membership_order_policy_is_canonical(
  p_plan_key text,p_term_months integer,p_amount_minor bigint,p_currency text,
  p_ai_daily_limit integer,p_mentor_discount_bps integer)
returns boolean language sql immutable parallel safe set search_path='' as $$
  select public.membership_price_policy_is_canonical(p_plan_key,p_term_months,p_amount_minor,p_currency)
    and public.membership_entitlements_policy_is_canonical(p_plan_key,p_ai_daily_limit,p_mentor_discount_bps);
$$;

create or replace function public.guard_membership_price_policy()
returns trigger language plpgsql security definer set search_path='' as $$
begin
  if new.plan_key in ('vip','svip') and (
    (new.published and not public.membership_price_policy_is_canonical(new.plan_key,new.term_months,new.amount_minor,new.currency))
    or (new.term_months=12 and new.currency='USD'
      and not public.membership_price_policy_is_canonical(new.plan_key,new.term_months,new.amount_minor,new.currency))
  ) then raise exception 'membership_price_policy_invalid'; end if;
  return new;
end;
$$;

drop trigger if exists membership_price_policy_guard on public.membership_prices;
create trigger membership_price_policy_guard before insert or update on public.membership_prices
for each row execute function public.guard_membership_price_policy();

create or replace function public.guard_membership_entitlements_policy()
returns trigger language plpgsql security definer set search_path='' as $$
begin
  if new.key in ('vip','svip') and not public.membership_entitlements_policy_is_canonical(
    new.key,new.ai_daily_limit,new.mentor_discount_bps
  ) then raise exception 'membership_entitlements_policy_invalid'; end if;
  return new;
end;
$$;

drop trigger if exists membership_entitlements_policy_guard on public.membership_plans;
create trigger membership_entitlements_policy_guard before insert or update on public.membership_plans
for each row execute function public.guard_membership_entitlements_policy();

create or replace function public.guard_membership_purchase_policy()
returns trigger language plpgsql security definer set search_path='' as $$
begin
  if not public.membership_order_policy_is_canonical(new.plan_key,new.term_months,new.amount_minor,new.currency,
    new.ai_daily_limit_snapshot,new.mentor_discount_bps_snapshot)
  then raise exception 'membership_purchase_policy_invalid'; end if;
  return new;
end;
$$;

drop trigger if exists membership_order_policy_guard on public.membership_orders;
create trigger membership_order_policy_guard before insert on public.membership_orders
for each row execute function public.guard_membership_purchase_policy();
drop trigger if exists membership_wallet_order_policy_guard on public.membership_wallet_orders;
create trigger membership_wallet_order_policy_guard before insert on public.membership_wallet_orders
for each row execute function public.guard_membership_purchase_policy();

create or replace function public.prepare_membership_order(p_actor_id uuid,p_price_id uuid,p_request_id uuid,p_expected_quote jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare v_order public.membership_orders; v_price public.membership_prices; v_plan public.membership_plans; v_settings public.membership_commerce_settings; v_quote jsonb;
begin
  if p_actor_id is null or p_price_id is null or p_request_id is null or p_expected_quote is null or jsonb_typeof(p_expected_quote)<>'object' then raise exception 'membership_input_invalid'; end if;
  perform 1 from public.profiles where id=p_actor_id for no key update;
  if not public.membership_user_is_eligible(p_actor_id) then raise exception 'account_ineligible'; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('membership_order_request:'||p_request_id::text,0));
  select * into v_order from public.membership_orders where request_id=p_request_id for update;
  if found then
    if v_order.buyer_id<>p_actor_id or v_order.price_id<>p_price_id or v_order.expected_quote<>p_expected_quote then raise exception 'request_conflict'; end if;
    if not public.membership_order_policy_is_canonical(v_order.plan_key,v_order.term_months,v_order.amount_minor,v_order.currency,
      v_order.ai_daily_limit_snapshot,v_order.mentor_discount_bps_snapshot) then raise exception 'membership_purchase_policy_invalid'; end if;
    if v_order.status='pending' then
      select * into v_settings from public.membership_commerce_settings where singleton for share;
      if not v_settings.billing_enabled then raise exception 'membership_billing_unavailable'; end if;
      if v_settings.payment_mode<>v_order.payment_mode then raise exception 'payment_mode_mismatch'; end if;
      select * into v_plan from public.membership_plans where key=v_order.plan_key for share;
      if v_plan.key is null or not v_plan.enabled then raise exception 'membership_plan_disabled'; end if;
    end if;
    return public.membership_order_receipt(v_order.id);
  end if;
  select * into v_settings from public.membership_commerce_settings where singleton for share;
  if not v_settings.billing_enabled then raise exception 'membership_billing_unavailable'; end if;
  select * into v_price from public.membership_prices where id=p_price_id for share;
  if v_price.id is null or not v_price.published then raise exception 'membership_price_unavailable'; end if;
  select * into v_plan from public.membership_plans where key=v_price.plan_key for share;
  if not v_plan.enabled then raise exception 'membership_plan_disabled'; end if;
  if not public.membership_order_policy_is_canonical(v_plan.key,v_price.term_months,v_price.amount_minor,v_price.currency,
    v_plan.ai_daily_limit,v_plan.mentor_discount_bps) then raise exception 'membership_purchase_policy_invalid'; end if;
  v_quote:=jsonb_build_object('price_id',v_price.id,'plan_key',v_plan.key,'price_revision',v_price.revision,'plan_revision',v_plan.revision,
    'amount_minor',v_price.amount_minor,'currency',v_price.currency,'term_months',v_price.term_months);
  if p_expected_quote<>v_quote then raise exception 'membership_quote_changed'; end if;
  if exists(select 1 from public.membership_orders where buyer_id=p_actor_id and plan_key=v_plan.key and status='pending') then raise exception 'membership_pending_order_exists'; end if;
  insert into public.membership_orders(buyer_id,request_id,price_id,plan_key,price_revision,plan_revision,amount_minor,currency,term_months,payment_mode,
    title_snapshot,description_snapshot,benefits_snapshot,ai_daily_limit_snapshot,mentor_discount_bps_snapshot,expected_quote)
    values(p_actor_id,p_request_id,v_price.id,v_plan.key,v_price.revision,v_plan.revision,v_price.amount_minor,v_price.currency,v_price.term_months,v_settings.payment_mode,
      v_plan.title,v_plan.description,v_plan.benefits,v_plan.ai_daily_limit,v_plan.mentor_discount_bps,v_quote) returning * into v_order;
  return public.membership_order_receipt(v_order.id);
end;
$$;

create or replace function public.prepare_membership_wallet_order(p_actor_id uuid,p_price_id uuid,p_route_id text,p_request_id uuid,p_expected_quote jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare v_order public.membership_wallet_orders; v_price public.membership_prices; v_plan public.membership_plans;
  v_route public.membership_wallet_routes; v_settings public.membership_wallet_settings; v_quote jsonb;
  v_base numeric(78,0); v_units numeric(78,0); v_scale numeric(78,0); v_seed integer; v_tail integer;
begin
  if p_actor_id is null or p_price_id is null or p_route_id is null or p_request_id is null or p_expected_quote is null or jsonb_typeof(p_expected_quote)<>'object' then raise exception 'membership_input_invalid'; end if;
  perform 1 from public.profiles where id=p_actor_id for no key update;
  if not public.membership_user_is_eligible(p_actor_id) then raise exception 'account_ineligible'; end if;
  perform pg_advisory_xact_lock(hashtextextended('wallet_order_request:'||p_request_id::text,0));
  select * into v_order from public.membership_wallet_orders where request_id=p_request_id for update;
  if found then
    if v_order.buyer_id<>p_actor_id or v_order.price_id<>p_price_id or v_order.route_id<>p_route_id or v_order.expected_quote<>p_expected_quote then raise exception 'request_conflict'; end if;
    if not public.membership_order_policy_is_canonical(v_order.plan_key,v_order.term_months,v_order.amount_minor,v_order.currency,
      v_order.ai_daily_limit_snapshot,v_order.mentor_discount_bps_snapshot) then raise exception 'membership_purchase_policy_invalid'; end if;
    if v_order.status='pending' and v_order.expires_at<=now() then update public.membership_wallet_orders set status='expired',updated_at=now() where id=v_order.id; end if;
    return public.membership_wallet_order_receipt(v_order.id);
  end if;
  select * into v_settings from public.membership_wallet_settings where singleton for share;
  select * into v_route from public.membership_wallet_routes where id=p_route_id for share;
  if not v_settings.enabled or v_route.id not in ('tron-usdt','bsc-usdt') or not v_route.enabled or v_route.recipient is null or v_route.asset<>'USDT' then raise exception 'membership_wallet_unavailable'; end if;
  select * into v_price from public.membership_prices where id=p_price_id for share;
  if v_price.id is null or not v_price.published or v_price.currency<>'USD' then raise exception 'membership_price_unavailable'; end if;
  select * into v_plan from public.membership_plans where key=v_price.plan_key for share;
  if not v_plan.enabled then raise exception 'membership_plan_disabled'; end if;
  if not public.membership_order_policy_is_canonical(v_plan.key,v_price.term_months,v_price.amount_minor,v_price.currency,
    v_plan.ai_daily_limit,v_plan.mentor_discount_bps) then raise exception 'membership_purchase_policy_invalid'; end if;
  v_quote:=jsonb_build_object('price_id',v_price.id,'plan_key',v_plan.key,'price_revision',v_price.revision,'plan_revision',v_plan.revision,
    'amount_minor',v_price.amount_minor,'currency','USD','term_months',v_price.term_months,'route_revision',v_route.revision);
  if p_expected_quote<>v_quote then raise exception 'membership_wallet_quote_changed'; end if;
  update public.membership_wallet_orders set status='expired',updated_at=now() where buyer_id=p_actor_id and plan_key=v_plan.key and status='pending' and expires_at<=now();
  if exists(select 1 from public.membership_wallet_orders where buyer_id=p_actor_id and plan_key=v_plan.key and status in ('pending','review') and expires_at>now())
    or exists(select 1 from public.membership_orders where buyer_id=p_actor_id and plan_key=v_plan.key and status='pending') then raise exception 'membership_pending_order_exists'; end if;
  v_scale:=power(10::numeric,v_route.decimals-6); v_base:=v_price.amount_minor::numeric*10000::numeric*v_scale;
  perform pg_advisory_xact_lock(hashtextextended('wallet_amount:'||v_route.chain||':'||v_route.contract||':'||v_route.recipient||':'||v_base::text,0));
  v_seed:=((hashtextextended(gen_random_uuid()::text,0)&9223372036854775807)%9999)::integer;
  for i in 0..9998 loop
    v_tail:=(v_seed+i)%9999+1; v_units:=v_base+v_tail::numeric*v_scale;
    exit when not exists(select 1 from public.membership_wallet_orders where chain=v_route.chain and contract=v_route.contract and recipient=v_route.recipient and amount_units=v_units);
    v_units:=null;
  end loop;
  if v_units is null then raise exception 'membership_wallet_amount_pool_exhausted'; end if;
  insert into public.membership_wallet_orders(buyer_id,request_id,price_id,plan_key,price_revision,plan_revision,route_id,route_revision,chain,asset,contract,recipient,
    amount_minor,term_months,token_decimals,base_amount_units,amount_units,title_snapshot,description_snapshot,benefits_snapshot,ai_daily_limit_snapshot,mentor_discount_bps_snapshot,expected_quote)
    values(p_actor_id,p_request_id,v_price.id,v_plan.key,v_price.revision,v_plan.revision,v_route.id,v_route.revision,v_route.chain,v_route.asset,v_route.contract,v_route.recipient,
      v_price.amount_minor,v_price.term_months,v_route.decimals,v_base,v_units,v_plan.title,v_plan.description,v_plan.benefits,v_plan.ai_daily_limit,v_plan.mentor_discount_bps,v_quote) returning * into v_order;
  return public.membership_wallet_order_receipt(v_order.id);
end;
$$;

revoke all on function public.membership_price_policy_is_canonical(text,integer,bigint,text),
  public.membership_entitlements_policy_is_canonical(text,integer,integer),
  public.membership_order_policy_is_canonical(text,integer,bigint,text,integer,integer),
  public.guard_membership_price_policy(),public.guard_membership_entitlements_policy(),public.guard_membership_purchase_policy()
  from public,anon,authenticated,service_role;

create or replace function public.wavekb_schema_version()
returns text language sql stable as $$ select '202611270002'; $$;
revoke all on function public.wavekb_schema_version() from public,anon,authenticated,service_role;
grant execute on function public.wavekb_schema_version() to anon,authenticated,service_role;
notify pgrst,'reload schema';
commit;
