-- Applied by the ordered Academy release transaction.

-- The old Edge handler can use a bound receipt only to retrieve its existing Stripe
-- session. It must never receive an unbound receipt, which would trigger a Stripe POST.
create or replace function public.prepare_membership_order(p_actor_id uuid,p_price_id uuid,p_request_id uuid,p_expected_quote jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare v_order public.membership_orders;
begin
  if p_actor_id is null or p_price_id is null or p_request_id is null or p_expected_quote is null
    or jsonb_typeof(p_expected_quote)<>'object' then raise exception 'membership_input_invalid'; end if;
  perform 1 from public.profiles where id=p_actor_id for no key update;
  if not public.membership_user_is_eligible(p_actor_id) then raise exception 'account_ineligible'; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('membership_order_request:'||p_request_id::text,0));
  select * into v_order from public.membership_orders where request_id=p_request_id for update;
  if not found then raise exception 'membership_billing_unavailable'; end if;
  if v_order.buyer_id<>p_actor_id or v_order.price_id<>p_price_id or v_order.expected_quote<>p_expected_quote then
    raise exception 'request_conflict';
  end if;
  if v_order.provider_session_id is null or v_order.checkout_url is null or v_order.checkout_expires_at is null then
    raise exception 'membership_billing_unavailable';
  end if;
  return public.membership_order_receipt(v_order.id);
end;
$$;

-- Keep the original idempotent validation path available to the old Edge handler.
-- Verified webhook processing remains on its existing, independent RPC.
create or replace function public.register_membership_checkout_session(
  p_actor_id uuid,p_order_id uuid,p_session_id text,p_checkout_url text,p_expires_at timestamptz,p_livemode boolean
)
returns jsonb language plpgsql security definer set search_path='' as $$
declare v_order public.membership_orders;
begin
  perform 1 from public.profiles where id=p_actor_id for no key update;
  if p_actor_id is null or not public.membership_user_is_eligible(p_actor_id) then raise exception 'account_ineligible'; end if;
  if p_session_id is null or p_session_id !~ '^cs_[A-Za-z0-9_]+$' or p_checkout_url is null
    or p_checkout_url !~ '^https://checkout\.stripe\.com/[A-Za-z0-9_/?#=.%:+-]+$'
    or p_expires_at is null or not isfinite(p_expires_at) or p_livemode is null then raise exception 'payment_session_invalid'; end if;
  select * into v_order from public.membership_orders where id=p_order_id for update;
  if v_order.id is null or v_order.buyer_id<>p_actor_id then raise exception 'order_access_denied'; end if;
  if (v_order.payment_mode='live') is distinct from p_livemode then raise exception 'payment_mode_mismatch'; end if;
  if v_order.provider_session_id is null or v_order.checkout_url is null or v_order.checkout_expires_at is null then
    raise exception 'membership_billing_unavailable';
  end if;
  if v_order.provider_session_id<>p_session_id or v_order.checkout_url<>p_checkout_url or v_order.checkout_expires_at<>p_expires_at then
    raise exception 'order_payment_route_invalid';
  end if;
  return public.membership_order_receipt(v_order.id);
end;
$$;

revoke all on function public.prepare_membership_order(uuid,uuid,uuid,jsonb),
  public.register_membership_checkout_session(uuid,uuid,text,text,timestamptz,boolean) from public,anon,authenticated;
grant execute on function public.prepare_membership_order(uuid,uuid,uuid,jsonb),
  public.register_membership_checkout_session(uuid,uuid,text,text,timestamptz,boolean) to service_role;

-- The legacy Edge only returned a checkout URL after registering all three
-- session fields. Retain wholly unbound rows without blocking wallet checkout;
-- even partial linkage still blocks a second pending order for the same tier.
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
    -- Replays keep the original invoice. Annual purchase policy applies below to new orders only.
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
    or exists(select 1 from public.membership_orders where buyer_id=p_actor_id and plan_key=v_plan.key and status='pending'
      and (provider_session_id is not null or checkout_url is not null or checkout_expires_at is not null)) then
    raise exception 'membership_pending_order_exists';
  end if;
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

create or replace function public.wavekb_schema_version()
returns text language sql stable security definer set search_path = ''
as $$ select '202611290005'::text $$;
revoke all on function public.wavekb_schema_version() from public,anon,authenticated,service_role;
grant execute on function public.wavekb_schema_version() to anon,authenticated,service_role;

notify pgrst,'reload schema';
