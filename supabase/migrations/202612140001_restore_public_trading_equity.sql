-- Restore the existing per-connection public balance preference after multi-account aggregation.
-- Keep the RPC signature and existing grants. No account or snapshot is updated.
begin;

do $guard$
begin
  if public.wavekb_schema_version() is distinct from '202611290007' then
    raise exception 'public_trading_equity_requires_academy_schema';
  end if;
end;
$guard$;

create or replace function public.list_trading_leaderboard(
  p_period text default 'realtime',
  p_limit integer default 50
)
returns table (
  rank_no bigint,
  user_id uuid,
  public_uid integer,
  display_name text,
  avatar_url text,
  display_title text,
  nameplate_style text,
  return_rate numeric,
  current_equity_usdt text,
  cumulative_profit_usdt text,
  tracking_started_at timestamptz,
  last_synced_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  with eligible as (
    select
      connection.owner_id,
      connection.started_at,
      connection.last_synced_at,
      summary.return_factor - 1 as connection_return,
      -- Apply a public display override separately for each eligible connection.
      -- Performance weights, P&L and private balances stay on the synced amounts.
      coalesce(connection.public_display_equity_usdt, summary.current_equity_usdt) as current_equity_usdt,
      summary.cumulative_profit_usdt,
      greatest(summary.current_equity_usdt - summary.cumulative_profit_usdt, 0) as baseline_equity
    from public.exchange_connections connection
    join public.trading_return_summaries summary on summary.connection_id = connection.id
    where connection.status in ('active', 'error')
      and connection.data_hidden_at is null
      and connection.public_enabled
      and connection.public_amounts_consented_at is not null
      and connection.last_synced_at >= now() - interval '6 hours'
      and not (
        connection.status = 'error'
        and connection.last_error_code in (
          'binance_multi_asset_not_supported',
          'binance_transfer_asset_not_supported',
          'binance_income_window_too_large',
          'exchange_sync_gap_too_large'
        )
      )
  ), rolled as (
    select
      eligible.owner_id,
      sum(eligible.current_equity_usdt) as current_equity_usdt,
      sum(eligible.cumulative_profit_usdt) as cumulative_profit_usdt,
      case
        when sum(eligible.baseline_equity) > 0 then
          sum(eligible.connection_return * eligible.baseline_equity) / sum(eligible.baseline_equity)
        else avg(eligible.connection_return)
      end as return_rate,
      min(eligible.started_at) as tracking_started_at,
      min(eligible.last_synced_at) as last_synced_at
    from eligible group by eligible.owner_id
  ), ranked as (
    select
      profile.id as user_id,
      profile.public_uid,
      profile.display_name,
      profile.avatar_url,
      profile.display_title,
      profile.nameplate_style,
      rolled.return_rate,
      rolled.current_equity_usdt,
      rolled.cumulative_profit_usdt,
      rolled.tracking_started_at,
      rolled.last_synced_at
    from rolled
    join public.profiles profile on profile.id = rolled.owner_id
    where profile.public_uid is not null and profile.account_status = 'active'
  )
  select
    row_number() over (order by ranked.return_rate desc, ranked.tracking_started_at asc),
    ranked.user_id,
    ranked.public_uid,
    ranked.display_name,
    ranked.avatar_url,
    ranked.display_title,
    ranked.nameplate_style,
    ranked.return_rate,
    ranked.current_equity_usdt::text,
    ranked.cumulative_profit_usdt::text,
    ranked.tracking_started_at,
    ranked.last_synced_at
  from ranked
  order by ranked.return_rate desc, ranked.tracking_started_at asc
  limit least(greatest(coalesce(p_limit, 50), 3), 100);
$$;

revoke all on function public.list_trading_leaderboard(text, integer) from public;
grant execute on function public.list_trading_leaderboard(text, integer) to anon, authenticated;

create or replace function public.wavekb_schema_version()
returns text language sql stable security definer set search_path = ''
as $$ select '202612140001'::text; $$;
revoke all on function public.wavekb_schema_version() from public;
grant execute on function public.wavekb_schema_version() to anon, authenticated, service_role;
notify pgrst, 'reload schema';
commit;
