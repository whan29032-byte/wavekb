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
        select exists(select 1 from public.profiles where id=auth.uid() and role='admin' and account_status='active') $$;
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
async function migrate(db) { await db.exec('reset role'); await db.exec(await load('202611290001_membership_visual_tiers.sql')); }
async function migratePolicy(db) { await migrate(db); await db.exec(await load('202611290002_membership_visual_tiers_policy.sql')); }
async function effective(db) { await actor(db,ids.buyer); return value(db,'get_effective_membership_entitlements(auth.uid())'); }
async function configurePurchases(db) {
  await db.exec(`reset role;
    update membership_commerce_settings set billing_enabled=true,payment_mode='test';
    update membership_wallet_settings set enabled=true;
    update membership_wallet_routes set recipient='0x1111111111111111111111111111111111111111',enabled=true where id='bsc-usdt';`);
}
const quote = row => ({price_id:row.id,plan_key:row.plan_key,price_revision:row.revision,plan_revision:row.plan_revision,
  amount_minor:row.amount_minor,currency:row.currency,term_months:row.term_months});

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
  assert.equal(await value(db,'wavekb_schema_version()'),'202611290001');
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
  const frozenBeforePolicy={
    commerceOrder:(await db.query('select * from membership_orders where id=$1',[historicalOrder])).rows[0],
    commerceGrant:(await db.query('select * from membership_purchase_grants where id=$1',[historicalGrant])).rows[0],
    walletOrder:(await db.query('select * from membership_wallet_orders where id=$1',[historicalWalletOrder])).rows[0],
    walletGrant:(await db.query('select * from membership_wallet_grants where id=$1',[historicalWalletGrant])).rows[0],
  };
  const policy=await load('202611290002_membership_visual_tiers_policy.sql');
  await db.exec(policy); await db.exec(policy);
  assert.equal(await value(db,'wavekb_schema_version()'),'202611290002');
  assert.deepEqual({
    commerceOrder:(await db.query('select * from membership_orders where id=$1',[historicalOrder])).rows[0],
    commerceGrant:(await db.query('select * from membership_purchase_grants where id=$1',[historicalGrant])).rows[0],
    walletOrder:(await db.query('select * from membership_wallet_orders where id=$1',[historicalWalletOrder])).rows[0],
    walletGrant:(await db.query('select * from membership_wallet_grants where id=$1',[historicalWalletGrant])).rows[0],
  },frozenBeforePolicy);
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

test('admin writes reject every noncanonical published tier price and fixed entitlement mutation',()=>fixture(async db=>{
  await migratePolicy(db);
  await db.query("update profiles set role='admin' where id=$1",[ids.owner]);
  const rows=(await db.query(`select x.*,p.revision plan_revision from membership_prices x join membership_plans p on p.key=x.plan_key
    where x.plan_key in ('vip','svip') order by x.plan_key,x.term_months`)).rows;
  const monthly=rows.find(row=>row.plan_key==='vip'&&row.term_months===1);
  const vip=rows.find(row=>row.plan_key==='vip'&&row.term_months===12);
  const svip=rows.find(row=>row.plan_key==='svip'&&row.term_months===12);
  await actor(db,ids.owner);
  const attempts=[
    [monthly.id,'vip',1,5200,'USD',true,monthly.revision,'publish monthly price','cccccccc-cccc-4ccc-8ccc-ccccccccccc1'],
    [vip.id,'vip',12,5300,'USD',true,vip.revision,'change canonical amount','cccccccc-cccc-4ccc-8ccc-ccccccccccc2'],
    ['cccccccc-cccc-4ccc-8ccc-ccccccccccc3','svip',12,18800,'CNY',true,0,'publish wrong currency','cccccccc-cccc-4ccc-8ccc-ccccccccccc4'],
  ];
  for(const attempt of attempts) await assert.rejects(
    db.query('select admin_save_membership_price($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)',[...attempt,ids.owner]),
    /membership_price_policy_invalid/);
  await assert.rejects(db.query('select admin_save_membership_entitlements($1,$2,$3,$4,$5,$6,$7)',
    ['vip',51,1000,vip.plan_revision,'change fixed quota','cccccccc-cccc-4ccc-8ccc-ccccccccccc5',ids.owner]),/membership_entitlements_policy_invalid/);
  await assert.rejects(db.query('select admin_save_membership_entitlements($1,$2,$3,$4,$5,$6,$7)',
    ['svip',200,2100,svip.plan_revision,'change fixed discount','cccccccc-cccc-4ccc-8ccc-ccccccccccc6',ids.owner]),/membership_entitlements_policy_invalid/);
}));

test('active historical custom grants contribute numeric benefits without minting a named tier',()=>fixture(async db=>{
  await db.exec(`insert into membership_plans(key,title,enabled,ai_daily_limit,mentor_discount_bps)
    values('legacy','历史授予',true,345,2789),('inactive_legacy','已关闭历史授予',false,500,3000)`);
  await db.query(`insert into membership_grants(user_id,plan_key,status,starts_at,ends_at)
    values($1,'legacy','active',now()-interval '1 day',now()+interval '1 year'),
          ($1,'inactive_legacy','active',now()-interval '1 day',now()+interval '1 year')`,[ids.buyer]);
  await migrate(db);
  assert.deepEqual(await effective(db),{user_id:ids.buyer,eligible:true,has_vip:false,membership_tier:'none',ai_daily_limit:345,mentor_discount_bps:2789});
  await db.exec('reset role');
  await db.query("insert into membership_grants(user_id,plan_key,status,starts_at,ends_at) values($1,'svip','active',now()-interval '1 day',now()+interval '1 year')",[ids.buyer]);
  assert.deepEqual(await effective(db),{user_id:ids.buyer,eligible:true,has_vip:true,membership_tier:'svip',ai_daily_limit:345,mentor_discount_bps:2789});
  await db.exec('reset role');
  await db.query("update profiles set account_status='banned' where id=$1",[ids.buyer]);
  assert.deepEqual(await effective(db),{user_id:ids.buyer,eligible:false,has_vip:false,membership_tier:'none',ai_daily_limit:0,mentor_discount_bps:0});
}));

for (const afterHostedRetirement of [false,true]) test(`replays a frozen monthly wallet receipt at tier cutover (hosted retired: ${afterHostedRetirement}) without allowing a new monthly order`,()=>fixture(async db=>{
  await configurePurchases(db);
  const monthly=(await db.query(`select x.*,p.revision plan_revision from membership_prices x join membership_plans p on p.key=x.plan_key
    where x.plan_key='vip' and x.term_months=1 and x.currency='USD'`)).rows[0];
  const routeRevision=await value(db,"(select revision from membership_wallet_routes where id='bsc-usdt')");
  const expected={...quote(monthly),route_revision:routeRevision};
  const prepare=(actorId,request,quoteValue=expected)=>value(db,'prepare_membership_wallet_order($1,$2,$3,$4,$5::jsonb)',
    [actorId,monthly.id,'bsc-usdt',request,JSON.stringify(quoteValue)]);
  await actor(db,null,'service_role');
  const historical=await prepare(ids.buyer,ids.request);
  assert.equal(historical.term_months,1);
  assert.equal(historical.status,'pending');

  await migratePolicy(db);
  if (afterHostedRetirement) await db.exec(await load('202611290005_membership_usdt_only.sql'));
  await actor(db,null,'service_role');
  assert.deepEqual(await prepare(ids.buyer,ids.request),historical);
  await assert.rejects(prepare(ids.other,ids.request),/request_conflict/);
  await assert.rejects(prepare(ids.buyer,ids.request,{...expected,amount_minor:9999}),/request_conflict/);
  await assert.rejects(prepare(ids.buyer,ids.request2),/membership_price_unavailable/);
  await db.exec('reset role');
  assert.equal(await value(db,'(select count(*)::integer from membership_wallet_orders)'),1);
}));

test('both real checkout paths reject a corrupt published monthly row even if the price write guard is bypassed',()=>fixture(async db=>{
  await migratePolicy(db); await configurePurchases(db);
  const monthly=(await db.query(`select x.*,p.revision plan_revision from membership_prices x join membership_plans p on p.key=x.plan_key
    where x.plan_key='vip' and x.term_months=1 and x.currency='USD'`)).rows[0];
  const hasGuard=await value(db,"exists(select 1 from pg_trigger where tgname='membership_price_policy_guard' and not tgisinternal)");
  if(hasGuard) await db.exec('alter table membership_prices disable trigger membership_price_policy_guard');
  await db.query('update membership_prices set published=true where id=$1',[monthly.id]);
  if(hasGuard) await db.exec('alter table membership_prices enable trigger membership_price_policy_guard');
  const expected=JSON.stringify(quote(monthly));
  const routeRevision=await value(db,"(select revision from membership_wallet_routes where id='bsc-usdt')");
  await actor(db,null,'service_role');
  await assert.rejects(db.query('select prepare_membership_order($1,$2,$3,$4::jsonb)',
    [ids.buyer,monthly.id,'dddddddd-dddd-4ddd-8ddd-ddddddddddd1',expected]),/membership_purchase_policy_invalid/);
  const walletExpected=JSON.stringify({...quote(monthly),route_revision:routeRevision});
  await assert.rejects(db.query('select prepare_membership_wallet_order($1,$2,$3,$4,$5::jsonb)',
    [ids.other,monthly.id,'bsc-usdt','dddddddd-dddd-4ddd-8ddd-ddddddddddd2',walletExpected]),/membership_purchase_policy_invalid/);
  await db.exec('reset role');
  assert.equal(await value(db,"(select count(*)::integer from membership_orders where request_id='dddddddd-dddd-4ddd-8ddd-ddddddddddd1')"),0);
  assert.equal(await value(db,"(select count(*)::integer from membership_wallet_orders where request_id='dddddddd-dddd-4ddd-8ddd-ddddddddddd2')"),0);
}));

test('canonical annual VIP and SVIP can be unpublished, republished, and purchased without rewriting history',()=>fixture(async db=>{
  await migratePolicy(db); await configurePurchases(db);
  assert.equal(await value(db,'wavekb_schema_version()'),'202611290002');
  await db.query("update profiles set role='admin' where id=$1",[ids.owner]);
  const prices=(await db.query(`select x.*,p.revision plan_revision from membership_prices x join membership_plans p on p.key=x.plan_key
    where x.published and x.term_months=12 order by x.plan_key`)).rows;
  const svip=prices.find(row=>row.plan_key==='svip'),vip=prices.find(row=>row.plan_key==='vip');
  await actor(db,ids.owner);
  for(const [index,row] of [vip,svip].entries()) {
    await db.query('select admin_save_membership_price($1,$2,$3,$4,$5,false,$6,$7,$8,$9)',
      [row.id,row.plan_key,12,row.amount_minor,'USD',row.revision,'temporarily unpublish',`eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee${index*2+1}`,ids.owner]);
    await db.exec('reset role');
    const unpublished=(await db.query('select * from membership_prices where id=$1',[row.id])).rows[0];
    assert.equal(unpublished.published,false);
    await actor(db,ids.owner);
    await db.query('select admin_save_membership_price($1,$2,$3,$4,$5,true,$6,$7,$8,$9)',
      [row.id,row.plan_key,12,row.amount_minor,'USD',unpublished.revision,'restore canonical annual',`eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee${index*2+2}`,ids.owner]);
    await db.exec('reset role');
  }
  const current=(await db.query(`select x.*,p.revision plan_revision from membership_prices x join membership_plans p on p.key=x.plan_key
    where x.published and x.term_months=12 order by x.plan_key`)).rows;
  const currentSvip=current.find(row=>row.plan_key==='svip'),currentVip=current.find(row=>row.plan_key==='vip');
  const routeRevision=await value(db,"(select revision from membership_wallet_routes where id='bsc-usdt')");
  await actor(db,null,'service_role');
  const commerce=(await db.query('select prepare_membership_order($1,$2,$3,$4::jsonb) receipt',
    [ids.buyer,currentVip.id,'ffffffff-ffff-4fff-8fff-fffffffffff1',JSON.stringify(quote(currentVip))])).rows[0].receipt;
  assert.equal(commerce.amount_minor,5200); assert.equal(commerce.term_months,12); assert.equal(commerce.plan_key,'vip');
  const wallet=(await db.query('select prepare_membership_wallet_order($1,$2,$3,$4,$5::jsonb) receipt',
    [ids.other,currentSvip.id,'bsc-usdt','ffffffff-ffff-4fff-8fff-fffffffffff2',JSON.stringify({...quote(currentSvip),route_revision:routeRevision})])).rows[0].receipt;
  assert.equal(wallet.amount_minor,18800); assert.equal(wallet.term_months,12); assert.equal(wallet.plan_key,'svip');
}));

test('wallet-only cutover blocks Stripe allocation and retains registered receipts and both wallet routes',()=>fixture(async db=>{
  await migratePolicy(db);
  await configurePurchases(db);
  await db.exec("update membership_wallet_routes set recipient='TLa2f6VPqDgRE67v1736s7bJ8Ray5wYjU7',enabled=true where id='tron-usdt'");
  const prices=(await db.query(`select x.*,p.revision plan_revision from membership_prices x join membership_plans p on p.key=x.plan_key
    where x.published and x.term_months=12`)).rows;
  const vip=prices.find(row=>row.plan_key==='vip'),svip=prices.find(row=>row.plan_key==='svip');
  const expiresAt='2099-11-27T12:00:00Z';
  const url='https://checkout.stripe.com/c/pay/cs_registered';
  const prepare=(actor,row,request,expected=quote(row))=>value(db,'prepare_membership_order($1,$2,$3,$4::jsonb)',[actor,row.id,request,JSON.stringify(expected)]);
  const register=(actor,order,session,checkoutUrl=url)=>value(db,'register_membership_checkout_session($1,$2,$3,$4,$5,false)',[actor,order,session,checkoutUrl,expiresAt]);
  await actor(db,null,'service_role');
  const bound=await prepare(ids.buyer,vip,ids.request);
  await register(ids.buyer,bound.id,'cs_registered');
  const unbound=await prepare(ids.buyer,svip,ids.request2);
  const partialRequest='eeeeeeee-1111-4111-8111-eeeeeeeeeee5';
  const partial=await prepare(ids.owner,svip,partialRequest);
  await db.exec('reset role');
  await db.query("update public.membership_orders set checkout_url=$2 where id=$1",[partial.id,'https://checkout.stripe.com/c/pay/cs_partial']);
  const held=(await db.query('select * from public.membership_orders order by id')).rows;
  assert.equal(held.length,3);
  assert.equal(await value(db,"(select billing_enabled from public.membership_commerce_settings where singleton)"),true);
  await db.exec(await load('202611290005_membership_usdt_only.sql'));
  assert.equal(await value(db,'wavekb_schema_version()'),'202611290005');

  await actor(db,null,'service_role');
  await assert.rejects(prepare(ids.other,vip,'eeeeeeee-1111-4111-8111-eeeeeeeeeee1'),/membership_billing_unavailable/);
  await assert.rejects(prepare(ids.buyer,svip,ids.request2),/membership_billing_unavailable/);
  await assert.rejects(prepare(ids.owner,svip,partialRequest),/membership_billing_unavailable/);
  await assert.rejects(register(ids.buyer,unbound.id,'cs_fresh'),/membership_billing_unavailable/);
  await assert.rejects(prepare(ids.other,vip,ids.request),/request_conflict/);
  await assert.rejects(prepare(ids.buyer,vip,ids.request,{...quote(vip),amount_minor:5400}),/request_conflict/);
  await assert.rejects(register(ids.buyer,bound.id,'cs_different'),/order_payment_route_invalid/);
  const recovered=await prepare(ids.buyer,vip,ids.request);
  assert.equal(recovered.provider_session_id,'cs_registered');
  assert.equal(recovered.checkout_url,url);
  assert.deepEqual(await register(ids.buyer,bound.id,'cs_registered'),recovered);

  await actor(db,ids.buyer);
  await assert.rejects(prepare(ids.buyer,vip,ids.request),/permission denied/);
  const history=await value(db,'get_my_membership_commerce($1)',[ids.buyer]);
  assert.deepEqual(history.orders.map(row=>row.id).sort(),[bound.id,unbound.id].sort());
  await db.exec('reset role');
  assert.deepEqual((await db.query('select * from public.membership_orders order by id')).rows,held);
  const routes=(await db.query("select id,revision from membership_wallet_routes where id in ('tron-usdt','bsc-usdt') order by id")).rows;
  await actor(db,null,'service_role');
  for(const [index, route] of routes.entries()) {
    const row=index===0?svip:vip;
    const wallet=await value(db,'prepare_membership_wallet_order($1,$2,$3,$4,$5::jsonb)',[
      index===0?ids.buyer:ids.other,row.id,route.id,`eeeeeeee-1111-4111-8111-eeeeeeeeeee${index+2}`,JSON.stringify({...quote(row),route_revision:route.revision}),
    ]);
    assert.equal(wallet.route_id,route.id);
    assert.equal(wallet.amount_minor,row.amount_minor);
    assert.equal(wallet.status,'pending');
    assert.ok(BigInt(wallet.amount_units)>BigInt(wallet.base_amount_units));
  }
  const tron=routes.find(route=>route.id==='tron-usdt');
  await assert.rejects(value(db,'prepare_membership_wallet_order($1,$2,$3,$4,$5::jsonb)',[
    ids.buyer,vip.id,tron.id,'eeeeeeee-1111-4111-8111-eeeeeeeeeee4',JSON.stringify({...quote(vip),route_revision:tron.revision}),
  ]),/membership_pending_order_exists/);
  await assert.rejects(value(db,'prepare_membership_wallet_order($1,$2,$3,$4,$5::jsonb)',[
    ids.owner,svip.id,tron.id,'eeeeeeee-1111-4111-8111-eeeeeeeeeee6',JSON.stringify({...quote(svip),route_revision:tron.revision}),
  ]),/membership_pending_order_exists/);
  await value(db,'apply_verified_membership_payment_event($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,now())',[
    'evt_legacy_paid','checkout.session.completed',bound.id,ids.buyer,'cs_registered','pi_legacy_paid',5200,'USD','paid',false,
  ]);
  await actor(db,ids.buyer);
  assert.equal((await value(db,'get_my_membership_commerce($1)',[ids.buyer])).orders.find(row=>row.id===bound.id).status,'paid');
  await actor(db,null,'service_role');
  await value(db,'apply_verified_membership_refund_event($1,$2,$3,$4,$5,$6,$7,$8,$9)',[
    'evt_legacy_refund',bound.id,ids.buyer,'pi_legacy_paid','re_legacy',5200,'USD','succeeded',false,
  ]);
  await actor(db,ids.buyer);
  assert.equal((await value(db,'get_my_membership_commerce($1)',[ids.buyer])).orders.find(row=>row.id===bound.id).status,'refunded');
}));
