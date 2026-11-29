import assert from "node:assert/strict";
import test from "node:test";
import { randomUUID } from "node:crypto";
import { checkoutIds as ids, checkoutMigration, createCheckoutDatabase, setCheckoutActor } from "./helpers/mentor-checkout-database.mjs";

test("grouping is explicit, persists across unpublishing, and only active admins control course data and covers", async () => {
  const db = await createCheckoutDatabase();
  const rows = async (sql, params = []) => (await db.query(sql, params)).rows;
  const catalog = async () => (await rows("select public.list_academy_courses() as result"))[0].result;
  const actor = async (id, role = "authenticated") => {
    await db.exec("reset role");
    await setCheckoutActor(db, id);
    await db.exec(`set role ${role}`);
  };
  const course = randomUUID(), hidden = randomUUID(), otherOffer = randomUUID(), mentor2 = randomUUID(), offer2 = randomUUID();
  const addCourse = (id, title, published) => rows("insert into academy_courses(id,title,published) values ($1,$2,$3)", [id,title,published]);
  const bind = (courseId, mentorId, offerId, order = 10) => rows("insert into academy_course_instructors(course_id,mentor_id,offer_id,sort_order) values ($1,$2,$3,$4)", [courseId,mentorId,offerId,order]);
  const upload = (name) => rows("insert into storage.objects(bucket_id,name) values ('academy-course-covers',$1)", [name]);
  try {
    await db.exec(await checkoutMigration("202609090001_mentor_avatar_precedence.sql"));
    await db.exec(await checkoutMigration("202610100001_admin_payment_hardening.sql"));
    await db.exec(`
      create schema storage;
      create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
      create table storage.objects(bucket_id text,name text);
      alter table storage.objects enable row level security;
      grant usage on schema auth,storage to anon,authenticated;
      grant select,insert,update,delete on storage.objects to anon,authenticated;
      update profiles set role='admin' where id='${ids.other}';
      insert into mentor_profiles(id,owner_id,display_name,active) values ('${mentor2}','${ids.buyer}','第二导师',true);
      insert into mentor_offers(id,mentor_id,name,price_cents) values ('${otherOffer}','${ids.mentor}','其他方案',20000), ('${offer2}','${mentor2}','第二方案',35000);
    `);
    await db.exec(await checkoutMigration("202611290006_academy_course_catalog.sql"));
    assert.deepEqual(await rows("select public,file_size_limit,allowed_mime_types from storage.buckets where id='academy-course-covers'"), [
      {public:true,file_size_limit:5242880,allowed_mime_types:["image/jpeg","image/png","image/webp"]},
    ]);
    await actor(ids.owner);
    await assert.rejects(addCourse(course,"课程",true), /row-level security/);
    await actor(ids.other);
    await addCourse(course,"课程",true);
    await addCourse(hidden,"隐藏",false);
    assert.deepEqual(await rows("select revision from academy_courses where id=$1",[hidden]), [{revision:1}]);
    await assert.rejects(rows("update academy_courses set revision=4 where id=$1",[hidden]), /permission denied/);
    await assert.rejects(rows("insert into academy_courses(title,revision) values ('禁止',4)"), /permission denied/);
    assert.deepEqual(await rows("update academy_courses set description=$2 where id=$1 and revision=1 returning revision",[hidden,"长".repeat(12000)]), [{revision:2}]);
    assert.deepEqual(await rows("update academy_courses set title='过期' where id=$1 and revision=1 returning title",[hidden]), []);
    assert.deepEqual(await rows("update academy_courses set description=description where id=$1 returning revision",[hidden]), [{revision:2}]);
    await bind(course,ids.mentor,ids.offer,20);
    await bind(course,mentor2,offer2,10);
    await assert.rejects(bind(hidden,mentor2,otherOffer), /foreign key/);
    await assert.rejects(bind(hidden,ids.mentor,ids.offer), /duplicate key/);
    await assert.rejects(bind(course,ids.mentor,otherOffer), /duplicate key/);
    const path = `${course}/a.webp`, cover = `/storage/v1/object/public/academy-course-covers/${path}`;
    for (const bad of [randomUUID()+"/a.webp",course+"/folder/a.webp",course+"/a.svg"]) await assert.rejects(upload(bad), /row-level security/);
    await upload(path);
    assert.deepEqual(await rows("update academy_courses set image_url=$1 where id=$2 and revision=1 returning revision", [cover,course]), [{revision:2}]);
    assert.deepEqual(await rows("update academy_courses set image_url=null where id=$1 and revision=1 returning revision", [course]), []);
    await assert.rejects(rows("update academy_courses set image_url=$1 where id=$2", [cover,hidden]), /check constraint/);
    await actor(null,"anon");
    await assert.rejects(rows("select * from academy_courses"), /permission denied/);
    assert.deepEqual(await rows("select name from storage.objects"),[]);
    assert.deepEqual(await rows("select wavekb_schema_version() as version"),[{version:"202611290006"}]);
    const expected = {id:course,title:"课程",description:"",image_url:cover,sort_order:100,instructors:[
      {mentor_id:mentor2,mentor_name:"第二导师",mentor_headline:"",offer_id:offer2,price_cents:35000,duration_days:30,weekly_question_limit:3},
      {mentor_id:ids.mentor,mentor_name:"验收导师",mentor_headline:"",offer_id:ids.offer,price_cents:10000,duration_days:30,weekly_question_limit:3},
    ]};
    assert.deepEqual(await catalog(),{courses:[expected],standalone_excluded_offer_ids:[ids.offer,offer2].sort()});
    await actor(ids.owner);
    assert.deepEqual(await rows("select * from academy_courses"), []);
    assert.deepEqual(await rows("delete from academy_course_instructors returning offer_id"), []);
    await assert.rejects(upload(path),/row-level security/);
    await db.exec("reset role");
    await rows("update mentor_offers set currency='CNY' where id=$1",[ids.offer]);
    await rows("update mentor_profiles set active=false where id=$1",[mentor2]);
    assert.deepEqual((await catalog()).courses[0].instructors, []);
    assert.ok(!(await catalog()).standalone_excluded_offer_ids.includes(offer2));
    await rows("update mentor_offers set currency='USDT' where id=$1",[ids.offer]);
    await rows("update mentor_offers set price_cents=0 where id=$1",[ids.offer]);
    assert.deepEqual((await catalog()).courses[0].instructors, [], "zero-price offers cannot enter the paid checkout");
    await rows("update mentor_offers set price_cents=10000 where id=$1",[ids.offer]);
    await rows("update mentor_profiles set active=true where id=$1",[mentor2]);
    await rows("update mentor_offers set active=false where id=$1",[ids.offer]);
    await rows("update profiles set account_status='suspended' where id=$1",[ids.buyer]);
    await actor(ids.other);
    assert.deepEqual((await catalog()).courses[0].instructors, []);
    await assert.rejects(bind(course,ids.mentor,otherOffer), /duplicate key/);
    await db.exec("reset role");
    await rows("update mentor_offers set active=true where id=$1",[ids.offer]);
    await actor(ids.other);
    assert.deepEqual((await catalog()).courses[0].instructors, [expected.instructors[1]]);
    await rows("update academy_course_instructors set enabled=false where offer_id=$1",[ids.offer]);
    assert.deepEqual((await catalog()).courses[0].instructors, []);
    await bind(course,ids.mentor,otherOffer);
    assert.deepEqual((await catalog()).courses[0].instructors.map(i=>i.offer_id), [otherOffer]);
    await assert.rejects(rows("update academy_course_instructors set enabled=true where offer_id=$1",[ids.offer]), /duplicate key/);
    await rows("update academy_courses set published=false where id=$1",[course]);
    assert.deepEqual((await catalog()).courses, []);
    assert.ok((await catalog()).standalone_excluded_offer_ids.includes(ids.offer));
    await assert.rejects(rows("delete from academy_courses where id=$1",[course]), /foreign key/);
    await rows("delete from academy_course_instructors where offer_id=$1",[ids.offer]);
    assert.ok(!(await catalog()).standalone_excluded_offer_ids.includes(ids.offer));
    await db.exec("reset role");
    await rows("update profiles set account_status='suspended' where id=$1",[ids.other]);
    await actor(ids.other);
    await assert.rejects(addCourse(randomUUID(),"禁止",false),/row-level security/);
    await assert.rejects(upload(path),/row-level security/);
  } finally { await db.close(); }
});
