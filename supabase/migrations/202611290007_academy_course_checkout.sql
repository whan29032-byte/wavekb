-- Applied inside the ordered Academy release transaction.
-- A nullable immutable historical reference; no FK to mutable course assignments.
alter table public.mentor_orders add column academy_course_id uuid;

create function public.academy_course_offer_available(p_course_id uuid,p_mentor_id uuid,p_offer_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.academy_courses c
    join public.academy_course_instructors a on a.course_id=c.id
    join public.mentor_offers o on (o.id,o.mentor_id)=(a.offer_id,a.mentor_id)
    join public.mentor_profiles m on m.id=a.mentor_id
    join public.profiles p on p.id=m.owner_id and p.account_status='active'
    where c.id=p_course_id and m.id=p_mentor_id and o.id=p_offer_id
      and c.published and a.enabled and o.active and o.currency='USDT' and o.price_cents>0 and m.active
  );
$$;
revoke all on function public.academy_course_offer_available(uuid,uuid,uuid) from public;
grant execute on function public.academy_course_offer_available(uuid,uuid,uuid) to anon,authenticated,service_role;

create function public.submit_academy_course_payment(
  p_course_id uuid,p_mentor_id uuid,p_offer_id uuid,p_payment_method_id uuid,
  p_buyer_note text,p_request_id uuid,p_expected_quote jsonb
)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_actor uuid:=auth.uid(); v_existing public.mentor_orders%rowtype; v_receipt jsonb;
begin
  if v_actor is null then raise exception 'authentication_required'; end if;
  if not public.account_is_active() then raise exception 'account_ineligible'; end if;
  if p_request_id is null then raise exception 'request_id_required'; end if;
  if p_course_id is null or p_mentor_id is null or p_offer_id is null then raise exception 'academy_course_offer_unavailable'; end if;

  -- Same lock order as the existing checkout: offer, then buyer/mentor lock.
  perform 1 from public.mentor_offers where id=p_offer_id and mentor_id=p_mentor_id for share;
  if not found then raise exception 'academy_course_offer_unavailable'; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(v_actor::text||':'||p_mentor_id::text,0));
  select * into v_existing from public.mentor_orders where idempotency_key=p_request_id for update;
  if found then
    -- An exact replay remains possible even when the course or assignment is gone.
    if v_existing.buyer_id<>v_actor or v_existing.mentor_id<>p_mentor_id or v_existing.offer_id<>p_offer_id
       or v_existing.academy_course_id is distinct from p_course_id then raise exception 'request_conflict'; end if;
    return public.submit_manual_mentor_payment(p_offer_id,p_payment_method_id,p_buyer_note,p_request_id,p_expected_quote);
  end if;

  -- Re-read and lock the valid combination in the same transaction as the
  -- existing payment-method, quote, order and claim guards; no TOCTOU check in UI.
  perform 1 from public.academy_courses c
  join public.academy_course_instructors a on a.course_id=c.id
  join public.mentor_offers o on (o.id,o.mentor_id)=(a.offer_id,a.mentor_id)
  join public.mentor_profiles m on m.id=a.mentor_id
  join public.profiles p on p.id=m.owner_id and p.account_status='active'
  where c.id=p_course_id and m.id=p_mentor_id and o.id=p_offer_id
    and c.published and a.enabled and o.active and o.currency='USDT' and o.price_cents>0 and m.active
  for share of c,a,o,m,p;
  if not found then raise exception 'academy_course_offer_unavailable'; end if;

  v_receipt:=public.submit_manual_mentor_payment(p_offer_id,p_payment_method_id,p_buyer_note,p_request_id,p_expected_quote);
  update public.mentor_orders set academy_course_id=p_course_id
    where id=(v_receipt->>'order_id')::uuid and academy_course_id is null;
  if not found then raise exception 'request_conflict'; end if;
  return v_receipt;
end;
$$;
revoke all on function public.submit_academy_course_payment(uuid,uuid,uuid,uuid,text,uuid,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.submit_academy_course_payment(uuid,uuid,uuid,uuid,text,uuid,jsonb) to authenticated;

create or replace function public.wavekb_schema_version()
returns text language sql stable security definer set search_path = ''
as $$ select '202611290007'::text; $$;
revoke all on function public.wavekb_schema_version() from public;
grant execute on function public.wavekb_schema_version() to anon, authenticated, service_role;
notify pgrst, 'reload schema';
