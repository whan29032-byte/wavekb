import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import { createCheckoutDatabase, checkoutIds as ids } from './helpers/mentor-checkout-database.mjs';

const load=name=>readFile(new URL(`../supabase/migrations/${name}`,import.meta.url),'utf8');
const value=async(db,sql,args=[]) => (await db.query(`select ${sql} as value`,args)).rows[0].value;
async function actor(db,id,role='authenticated') {
  await db.exec(`reset role; set role ${role};`);
  await db.query("select set_config('test.actor',$1,false)",[id||'']);
}
async function fixture(run) {
  const db=await createCheckoutDatabase();
  try {
    await db.exec(`grant usage on schema auth to anon,authenticated,service_role;
      create function public.is_admin() returns boolean language sql stable security definer as $$
        select exists(select 1 from profiles where id=auth.uid() and role='admin' and account_status='active') $$;
      create table public.workbench_analyses(id uuid primary key,owner_id uuid not null,schema_version text default 'workbench-v1');
      create table public.ai_providers(id uuid primary key,enabled boolean default true);
      create table public.ai_models(id uuid primary key,provider_id uuid references ai_providers,enabled boolean default true);
      create table public.ai_task_routes(task_type text primary key,primary_model_id uuid references ai_models,enabled boolean default true);
      create table public.ai_provider_secrets(id uuid primary key default gen_random_uuid(),provider_id uuid references ai_providers,active boolean default true);
      create table public.user_ai_connections(id uuid primary key,owner_id uuid not null,enabled boolean default true);
      create table public.ai_jobs(id uuid primary key default gen_random_uuid(),owner_id uuid not null,analysis_id uuid,
        task_type text not null,idempotency_key text unique not null,status text not null default 'queued',input_payload jsonb not null default '{}',
        knowledge_version text,user_connection_id uuid references user_ai_connections on delete set null,connection_snapshot jsonb not null default '{}',
        created_at timestamptz not null default now(),finished_at timestamptz);`);
    for(const name of ['202610100002_membership_foundation.sql','202610100003_membership_commerce.sql','202610100004_membership_benefits.sql',
      '202610100005_membership_wallet_payments.sql','202611260001_membership_wallet_bsc_usdt.sql']) await db.exec(await load(name));
    await run(db);
  } finally { await db.close(); }
}
async function migrate(db) { await db.exec('reset role'); await db.exec(await load('202611270001_membership_visual_tiers.sql')); }
async function effective(db) { await actor(db,ids.buyer); return value(db,'get_effective_membership_entitlements(auth.uid())'); }

test('annual VIP/SVIP catalog migration preserves historical rows and increments revisions only for actual changes',()=>fixture(async db=>{
  const beforePrices=(await db.query("select * from membership_prices where plan_key='vip' and currency='USD' order by term_months")).rows;
  const monthly=beforePrices.find(row=>row.term_months===1),annual=beforePrices.find(row=>row.term_months===12);
  const beforeVip=(await db.query("select * from membership_plans where key='vip'")).rows[0];
  const historicalOrder='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1',historicalGrant='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2';
  const historicalWalletOrder='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa4',historicalWalletGrant='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa5';
  await db.query(`insert into membership_orders(id,buyer_id,request_id,price_id,plan_key,price_revision,plan_revision,amount_minor,currency,term_months,
      payment_mode,status,title_snapshot,description_snapshot,benefits_snapshot,ai_daily_limit_snapshot,mentor_discount_bps_snapshot,expected_quote,
      provider_session_id,provider_payment_intent_id,paid_at)
    values($1,$2,'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa3',$3,'vip',$4,$5,$6,'USD',12,'live','paid','历史 VIP','历史说明',
      '{"legacy":"历史权益快照"}',73,1234,'{"historical":true}','cs_historical','pi_historical',now()-interval '2 years')`,
    [historicalOrder,ids.owner,annual.id,annual.revision,beforeVip.revision,annual.amount_minor]);
  await db.query(`insert into membership_purchase_grants(id,order_id,user_id,plan_key,status,starts_at,ends_at,title_snapshot,benefits_snapshot,
      ai_daily_limit_snapshot,mentor_discount_bps_snapshot)
    values($1,$2,$3,'vip','active',now()-interval '2 years',now()-interval '1 year','历史 VIP','{"legacy":"历史权益快照"}',73,1234)`,
    [historicalGrant,historicalOrder,ids.owner]);
  await db.query(`insert into membership_wallet_orders(id,buyer_id,request_id,price_id,plan_key,price_revision,plan_revision,route_id,route_revision,
      chain,asset,contract,recipient,amount_minor,currency,term_months,token_decimals,base_amount_units,amount_units,title_snapshot,description_snapshot,
      benefits_snapshot,ai_daily_limit_snapshot,mentor_discount_bps_snapshot,expected_quote,status,created_at,expires_at,paid_at)
    values($1,$2,'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa6',$3,'vip',$4,$5,'tron-usdt',1,'tron','USDT',
      'TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t','TLa2f6VPqDgRE67v1736s7bJ8Ray5wYjU7',52000,'USD',12,6,520000000,520000001,
      '历史钱包 VIP','历史钱包说明','{"legacy":"历史钱包权益快照"}',91,2345,'{"historical":true}','paid',
      now()-interval '2 years',now()-interval '2 years'+interval '30 minutes',now()-interval '2 years'+interval '10 minutes')`,
    [historicalWalletOrder,ids.owner,annual.id,annual.revision,beforeVip.revision]);
  await db.query(`insert into membership_wallet_grants(id,order_id,user_id,plan_key,status,starts_at,ends_at,title_snapshot,benefits_snapshot,
      ai_daily_limit_snapshot,mentor_discount_bps_snapshot)
    values($1,$2,$3,'vip','active',now()-interval '2 years',now()-interval '1 year','历史钱包 VIP','{"legacy":"历史钱包权益快照"}',91,2345)`,
    [historicalWalletGrant,historicalWalletOrder,ids.owner]);

  await migrate(db);
  assert.equal(await value(db,'wavekb_schema_version()'),'202611270001');
  await actor(db,null,'anon');
  const catalog=await value(db,'list_membership_catalog()');
  assert.deepEqual(catalog.plans.map(plan=>[plan.key,plan.ai_daily_limit,plan.mentor_discount_bps,
    plan.prices.map(price=>[price.term_months,price.amount_minor,price.currency])]),[
    ['svip',200,2000,[[12,18800,'USD']]],
    ['vip',50,1000,[[12,5200,'USD']]],
  ]);

  await db.exec('reset role');
  const afterMonthly=(await db.query('select * from membership_prices where id=$1',[monthly.id])).rows[0];
  const afterAnnual=(await db.query('select * from membership_prices where id=$1',[annual.id])).rows[0];
  assert.equal(afterMonthly.published,false); assert.equal(afterMonthly.revision,monthly.revision+1);
  assert.equal(afterAnnual.amount_minor,5200); assert.equal(afterAnnual.published,true); assert.equal(afterAnnual.revision,annual.revision+1);
  assert.equal(await value(db,"(select count(*)::integer from membership_prices where plan_key='svip' and term_months=1)"),0);
  assert.equal(await value(db,"(select count(*)::integer from membership_prices where published and not (currency='USD' and term_months=12 and ((plan_key='vip' and amount_minor=5200) or (plan_key='svip' and amount_minor=18800))))"),0);
  const history=await db.query('select amount_minor,title_snapshot,description_snapshot,benefits_snapshot,ai_daily_limit_snapshot,mentor_discount_bps_snapshot from membership_orders where id=$1',[historicalOrder]);
  assert.deepEqual(history.rows[0],{amount_minor:52000,title_snapshot:'历史 VIP',description_snapshot:'历史说明',benefits_snapshot:{legacy:'历史权益快照'},ai_daily_limit_snapshot:73,mentor_discount_bps_snapshot:1234});
  assert.deepEqual((await db.query('select title_snapshot,benefits_snapshot,ai_daily_limit_snapshot,mentor_discount_bps_snapshot from membership_purchase_grants where id=$1',[historicalGrant])).rows[0],
    {title_snapshot:'历史 VIP',benefits_snapshot:{legacy:'历史权益快照'},ai_daily_limit_snapshot:73,mentor_discount_bps_snapshot:1234});
  assert.deepEqual((await db.query('select amount_minor,title_snapshot,description_snapshot,benefits_snapshot,ai_daily_limit_snapshot,mentor_discount_bps_snapshot from membership_wallet_orders where id=$1',[historicalWalletOrder])).rows[0],
    {amount_minor:52000,title_snapshot:'历史钱包 VIP',description_snapshot:'历史钱包说明',benefits_snapshot:{legacy:'历史钱包权益快照'},ai_daily_limit_snapshot:91,mentor_discount_bps_snapshot:2345});
  assert.deepEqual((await db.query('select title_snapshot,benefits_snapshot,ai_daily_limit_snapshot,mentor_discount_bps_snapshot from membership_wallet_grants where id=$1',[historicalWalletGrant])).rows[0],
    {title_snapshot:'历史钱包 VIP',benefits_snapshot:{legacy:'历史钱包权益快照'},ai_daily_limit_snapshot:91,mentor_discount_bps_snapshot:2345});

  const once={plans:(await db.query('select key,revision from membership_plans order by key')).rows,
    prices:(await db.query('select id,revision from membership_prices order by id')).rows};
  await migrate(db);
  assert.deepEqual((await db.query('select key,revision from membership_plans order by key')).rows,once.plans);
  assert.deepEqual((await db.query('select id,revision from membership_prices order by id')).rows,once.prices);
  assert.equal((await db.query("select revision from membership_plans where key='vip'")).rows[0].revision,beforeVip.revision+1);
}));

test('effective tier selects SVIP over VIP while each benefit takes the maximum manual, commerce, or wallet value',()=>fixture(async db=>{
  await migrate(db);
  const svip=(await db.query("select x.*,p.revision plan_revision from membership_prices x join membership_plans p on p.key=x.plan_key where x.plan_key='svip' and x.term_months=12 and x.currency='USD'")).rows[0];
  const vip=(await db.query("select x.*,p.revision plan_revision from membership_prices x join membership_plans p on p.key=x.plan_key where x.plan_key='vip' and x.term_months=12 and x.currency='USD'")).rows[0];
  const commerceOrder='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1',commerceGrant='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb2';
  await db.query(`insert into membership_orders(id,buyer_id,request_id,price_id,plan_key,price_revision,plan_revision,amount_minor,currency,term_months,
      payment_mode,status,title_snapshot,description_snapshot,benefits_snapshot,ai_daily_limit_snapshot,mentor_discount_bps_snapshot,expected_quote,
      provider_session_id,provider_payment_intent_id,paid_at)
    values($1,$2,'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb3',$3,'svip',$4,$5,18800,'USD',12,'live','paid','SVIP 会员','年度会员','{}',200,2000,
      '{}','cs_svip','pi_svip',now()-interval '1 day')`,[commerceOrder,ids.buyer,svip.id,svip.revision,svip.plan_revision]);
  await db.query(`insert into membership_purchase_grants(id,order_id,user_id,plan_key,status,starts_at,ends_at,title_snapshot,benefits_snapshot,
      ai_daily_limit_snapshot,mentor_discount_bps_snapshot) values($1,$2,$3,'svip','active',now()-interval '1 day',now()+interval '1 year','SVIP 会员','{}',200,2000)`,
    [commerceGrant,commerceOrder,ids.buyer]);
  assert.deepEqual(await effective(db),{user_id:ids.buyer,eligible:true,has_vip:true,membership_tier:'svip',ai_daily_limit:200,mentor_discount_bps:2000});

  await db.exec('reset role');
  await db.query("insert into membership_grants(user_id,plan_key,status,starts_at,ends_at) values($1,'vip','active',now()-interval '1 day',now()+interval '1 year')",[ids.buyer]);
  const walletOrder='cccccccc-cccc-4ccc-8ccc-ccccccccccc1',walletGrant='cccccccc-cccc-4ccc-8ccc-ccccccccccc2';
  await db.query(`insert into membership_wallet_orders(id,buyer_id,request_id,price_id,plan_key,price_revision,plan_revision,route_id,route_revision,
      chain,asset,contract,recipient,amount_minor,currency,term_months,token_decimals,base_amount_units,amount_units,title_snapshot,description_snapshot,
      benefits_snapshot,ai_daily_limit_snapshot,mentor_discount_bps_snapshot,expected_quote,status,created_at,expires_at,paid_at)
    values($1,$2,'cccccccc-cccc-4ccc-8ccc-ccccccccccc3',$3,'vip',$4,$5,'bsc-usdt',1,'bsc','USDT',
      '0x55d398326f99059ff775485246999027b3197955','0x1111111111111111111111111111111111111111',5200,'USD',12,18,
      52000000000000000000,52000001000000000000,'VIP 会员','年度会员','{}',300,1500,'{}','paid',now()-interval '1 day',now()-interval '1 day'+interval '30 minutes',now()-interval '1 day'+interval '10 minutes')`,
    [walletOrder,ids.buyer,vip.id,vip.revision,vip.plan_revision]);
  await db.query(`insert into membership_wallet_grants(id,order_id,user_id,plan_key,status,starts_at,ends_at,title_snapshot,benefits_snapshot,
      ai_daily_limit_snapshot,mentor_discount_bps_snapshot) values($1,$2,$3,'vip','active',now()-interval '1 day',now()+interval '1 year','VIP 会员','{}',300,1500)`,
    [walletGrant,walletOrder,ids.buyer]);
  assert.deepEqual(await effective(db),{user_id:ids.buyer,eligible:true,has_vip:true,membership_tier:'svip',ai_daily_limit:300,mentor_discount_bps:2000});

  await db.exec('reset role');
  await db.query("update membership_purchase_grants set status='revoked' where id=$1",[commerceGrant]);
  assert.deepEqual(await effective(db),{user_id:ids.buyer,eligible:true,has_vip:true,membership_tier:'vip',ai_daily_limit:300,mentor_discount_bps:1500});
  await db.exec('reset role');
  await db.query("update profiles set account_status='banned' where id=$1",[ids.buyer]);
  assert.deepEqual(await effective(db),{user_id:ids.buyer,eligible:false,has_vip:false,membership_tier:'none',ai_daily_limit:0,mentor_discount_bps:0});
  await db.exec('reset role');
  await db.query("update profiles set account_status='active' where id=$1",[ids.buyer]);
  await db.query("update membership_grants set status='revoked' where user_id=$1",[ids.buyer]);
  await db.query("update membership_wallet_grants set status='revoked' where id=$1",[walletGrant]);
  assert.deepEqual(await effective(db),{user_id:ids.buyer,eligible:true,has_vip:false,membership_tier:'none',ai_daily_limit:0,mentor_discount_bps:0});
}));
