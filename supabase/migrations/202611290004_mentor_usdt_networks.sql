-- Applied by the ordered Academy release transaction.

-- Only a method already labelled as USDT with a canonical network/address can
-- stay live. Do not infer an asset/destination from legacy free-form columns.
create function public.mentor_usdt_method_valid(p_kind text, p_label text, p_network text, p_address text)
returns boolean language sql immutable set search_path = '' as $$
  select coalesce(p_kind = 'crypto' and p_label = 'USDT ' || p_network and case p_network
    when 'TRC20' then public.membership_wallet_tron_address_valid(p_address)
    when 'BEP20' then p_address ~ '^0x[0-9a-f]{40}$' and p_address <> '0x' || repeat('0', 40)
    else false end, false);
$$;

update public.mentor_payment_methods
set active = false, updated_at = now()
where active and not public.mentor_usdt_method_valid(kind, label, network, account_value);

with ranked as (
  select id, row_number() over (
    partition by mentor_id, network order by updated_at desc, created_at desc, id desc
  ) as position
  from public.mentor_payment_methods where active
)
update public.mentor_payment_methods method set active = false, updated_at = now()
from ranked where ranked.id = method.id and ranked.position > 1;

alter table public.mentor_payment_methods
  add constraint mentor_payment_methods_active_usdt
  check (not active or public.mentor_usdt_method_valid(kind, label, network, account_value));

create unique index mentor_payment_methods_one_active_network
  on public.mentor_payment_methods(mentor_id, network) where active;

-- Existing claims/orders keep their method references. Only the scoped RPC can
-- change the active choice; previously issued destination rows stay intact.
drop policy if exists mentor_payment_methods_owner_write on public.mentor_payment_methods;
revoke insert, update, delete, truncate on public.mentor_payment_methods from public, anon, authenticated, service_role;
create policy mentor_payment_methods_order_participant_read on public.mentor_payment_methods
for select to authenticated using (exists (
  select 1 from public.mentor_orders orders
  where orders.payment_method_id = mentor_payment_methods.id and orders.buyer_id = auth.uid()
));

create function public.set_mentor_usdt_address(
  p_mentor_id uuid, p_network text, p_address text, p_expected_method_id uuid
)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_actor uuid := auth.uid();
  v_network text := upper(btrim(p_network));
  v_address text := btrim(p_address);
  v_label text := 'USDT ' || v_network;
  v_mentor public.mentor_profiles%rowtype;
  v_current public.mentor_payment_methods%rowtype;
begin
  if v_actor is null then raise exception 'authentication_required'; end if;
  if not public.account_is_active() then raise exception 'account_ineligible'; end if;
  -- Serialize address edits for this mentor, including first-time configuration.
  select * into v_mentor from public.mentor_profiles where id = p_mentor_id for no key update;
  if v_mentor.id is null or (v_mentor.owner_id is distinct from v_actor and not public.mentor_is_admin())
    then raise exception 'mentor_payment_access_denied'; end if;
  if v_network is null or v_network not in ('TRC20', 'BEP20')
    then raise exception 'mentor_usdt_network_invalid'; end if;
  if v_network = 'BEP20' then v_address := lower(v_address); end if;
  if v_address is not null and not public.mentor_usdt_method_valid('crypto', v_label, v_network, v_address)
    then raise exception 'mentor_usdt_address_invalid'; end if;

  select * into v_current from public.mentor_payment_methods
    where mentor_id = p_mentor_id and network = v_network and active;
  if v_current.id is not null and v_current.account_value = v_address then return to_jsonb(v_current); end if;
  if v_current.id is null and v_address is null then return null; end if;
  if v_current.id is distinct from p_expected_method_id then raise exception 'mentor_usdt_address_changed'; end if;

  update public.mentor_payment_methods set active = false, updated_at = now() where id = v_current.id;
  if v_address is null then return null; end if;
  insert into public.mentor_payment_methods(mentor_id, kind, label, account_value, network, sort_order)
    values(p_mentor_id, 'crypto', v_label, v_address, v_network, case v_network when 'TRC20' then 10 else 20 end)
    returning * into v_current;
  return to_jsonb(v_current);
end;
$$;

create or replace function public.list_mentor_payment_methods(p_mentor_id uuid)
returns table (
  id uuid, kind text, label text, account_name text, account_value text, network text, instructions text
)
language sql stable security definer set search_path = '' as $$
  select method.id, method.kind, method.label, method.account_name,
    method.account_value, method.network, method.instructions
  from public.mentor_payment_methods method
  join public.mentor_profiles mentor on mentor.id = method.mentor_id
  where method.mentor_id = p_mentor_id and method.active and mentor.active and mentor.owner_id is not null
    and public.mentor_usdt_method_valid(method.kind, method.label, method.network, method.account_value)
  order by case method.network when 'TRC20' then 0 else 1 end;
$$;

-- Retain the canonical membership quote and the idempotency branch above the
-- live payment-method check. Only new orders require the currently active row.
create or replace function public.mentor_checkout_order(
  p_offer_id uuid,p_payment_method_id uuid,p_request_id uuid,p_expected_quote jsonb default null
)
returns uuid language plpgsql security definer set search_path='' as $$
declare v_actor uuid:=auth.uid(); v_offer public.mentor_offers%rowtype; v_method public.mentor_payment_methods%rowtype;
  v_order public.mentor_orders%rowtype; v_mentor public.mentor_profiles%rowtype; v_quote jsonb;
begin
  if v_actor is null then raise exception 'authentication_required'; end if;
  if not public.account_is_active() then raise exception 'account_ineligible'; end if;
  if p_request_id is null then raise exception 'request_id_required'; end if;
  select * into v_offer from public.mentor_offers where id=p_offer_id for share;
  if v_offer.id is null then raise exception 'offer_unavailable'; end if;
  perform pg_advisory_xact_lock(hashtextextended(v_actor::text||':'||v_offer.mentor_id::text,0));
  select * into v_order from public.mentor_orders where idempotency_key=p_request_id for update;
  if v_order.id is not null then
    if v_order.buyer_id<>v_actor or v_order.offer_id<>p_offer_id or v_order.payment_method_id is distinct from p_payment_method_id
      then raise exception 'request_conflict'; end if;
    v_quote:=jsonb_build_object('price_cents',v_order.amount_cents,'currency',v_order.currency,
      'duration_days',v_order.duration_days_snapshot,'weekly_questions',v_order.weekly_questions_snapshot);
    if p_expected_quote is not null and p_expected_quote is distinct from v_quote then raise exception 'request_conflict'; end if;
    return v_order.id;
  end if;
  select * into v_mentor from public.mentor_profiles where id=v_offer.mentor_id for share;
  if not coalesce(v_mentor.active,false) or v_mentor.owner_id is null then raise exception 'mentor_unavailable'; end if;
  if v_mentor.owner_id=v_actor then raise exception 'mentor_self_purchase'; end if;
  select * into v_offer from public.mentor_offers where id=p_offer_id for share;
  if not v_offer.active then raise exception 'offer_unavailable'; end if;
  v_quote:=public.membership_mentor_offer_quote(v_actor,p_offer_id)-'base_price_cents'-'discount_bps';
  if v_quote->>'currency' <> 'USDT' then raise exception 'offer_unavailable'; end if;
  if p_expected_quote is not null and p_expected_quote is distinct from v_quote then raise exception 'offer_changed'; end if;
  select * into v_method from public.mentor_payment_methods where id=p_payment_method_id for share;
  if v_method.id is null or not v_method.active or v_method.mentor_id<>v_offer.mentor_id
    or not public.mentor_usdt_method_valid(v_method.kind,v_method.label,v_method.network,v_method.account_value)
    then raise exception 'payment_method_unavailable'; end if;
  if exists(select 1 from public.mentor_entitlements where student_id=v_actor and mentor_id=v_offer.mentor_id and status='active' and ends_at>now())
    then raise exception 'mentor_access_active'; end if;
  if exists(select 1 from public.mentor_orders orders where buyer_id=v_actor and mentor_id=v_offer.mentor_id and status='pending'
    and not exists(select 1 from public.mentor_payment_claims claims where claims.order_id=orders.id and claims.status in ('rejected','cancelled')))
    then raise exception 'checkout_pending_exists'; end if;
  insert into public.mentor_orders(buyer_id,mentor_id,offer_id,amount_cents,currency,payment_provider,payment_method_id,idempotency_key)
    values(v_actor,v_offer.mentor_id,v_offer.id,(v_quote->>'price_cents')::integer,v_quote->>'currency','manual',v_method.id,p_request_id)
    returning * into v_order;
  -- The INSERT trigger rechecks executable membership rights. A concurrent
  -- refund/config change may alter that second quote: never return an order
  -- whose sealed amount differs from the buyer-confirmed quote above.
  if jsonb_build_object('price_cents',v_order.amount_cents,'currency',v_order.currency,
    'duration_days',v_order.duration_days_snapshot,'weekly_questions',v_order.weekly_questions_snapshot) is distinct from v_quote
    then raise exception 'offer_changed'; end if;
  return v_order.id;
end;
$$;

revoke all on function public.mentor_usdt_method_valid(text,text,text,text),
  public.mentor_checkout_order(uuid,uuid,uuid,jsonb),
  public.set_mentor_usdt_address(uuid,text,text,uuid) from public, anon, authenticated, service_role;
grant execute on function public.set_mentor_usdt_address(uuid,text,text,uuid) to authenticated;

-- The legacy RPC remains a lookup for an already-issued pending order. All new
-- checkouts go through the manual USDT route above. Bound provider events and
-- cancellation of unbound orders retain their existing dedicated RPCs.
create or replace function public.create_mentor_order(p_offer_id uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_actor uuid := auth.uid(); v_existing uuid;
begin
  if v_actor is null then raise exception 'authentication_required'; end if;
  if not public.account_is_active() then raise exception 'account_ineligible'; end if;
  select id into v_existing from public.mentor_orders
  where buyer_id = v_actor and offer_id = p_offer_id and status = 'pending'
    and payment_method_id is null and (payment_provider is null or payment_provider = 'stripe')
  order by created_at desc, id limit 1;
  if v_existing is null then raise exception 'hosted_mentor_checkout_closed'; end if;
  return v_existing;
end;
$$;
revoke all on function public.register_mentor_checkout_session(uuid,uuid,text) from service_role;

create or replace function public.wavekb_schema_version()
returns text language sql stable security definer set search_path = ''
as $$ select '202611290004'::text $$;
revoke all on function public.wavekb_schema_version() from public,anon,authenticated,service_role;
grant execute on function public.wavekb_schema_version() to anon,authenticated,service_role;
