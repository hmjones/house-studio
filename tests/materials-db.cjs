// Optional isolated migration test. Use @electric-sql/pglite on the Node module path.
const {PGlite}=require('@electric-sql/pglite')
const {readFileSync}=require('node:fs')
const assert=require('node:assert/strict')
;(async()=>{
 const db=new PGlite()
 try{
  const a='10000000-0000-4000-8000-000000000001',b='10000000-0000-4000-8000-000000000002',c='10000000-0000-4000-8000-000000000003'
  await db.exec(`
   create schema auth;
   create role anon; create role authenticated;
   grant usage on schema auth to authenticated;
   create table auth.users(id uuid primary key);
   insert into auth.users values ('${a}'), ('${b}'), ('${c}');
   create function auth.uid() returns uuid language sql stable as $$ select current_setting('test.account')::uuid $$;
   create type public.app_role as enum ('admin');
   create function public.has_role(uuid,public.app_role) returns boolean language sql stable as $$ select $1 <> '${c}'::uuid $$;
  `)
  await db.exec(readFileSync('supabase/migrations/20261214193314_studio_user_materials.sql','utf8'))
  const account=id=>db.exec(`reset role; set role authenticated; set test.account='${id}'`)
  const add=name=>db.query("insert into studio_user_materials(kind,name,color,pattern,mortar) values('brick',$1,'#111122','painted',null) returning id",[name])
  await account(a)
  const id=(await add('My paint')).rows[0].id
  await assert.rejects(add('MY PAINT'),{code:'23505'})
  await account(b)
  assert.equal((await db.query('select * from studio_user_materials')).rows.length,0)
  await add('My paint')
  assert.equal((await db.query("update studio_user_materials set color='#fedcab',rev=2 where id=$1 returning id",[id])).rows.length,0)
  assert.equal((await db.query('delete from studio_user_materials where id=$1 returning id',[id])).rows.length,0)
  await assert.rejects(db.query('update studio_user_materials set user_id=$1',[a]),{code:'42501'})
  await account(c)
  await assert.rejects(add('No access'),{code:'42501'})
  await account(a)
  const edit=await db.query("update studio_user_materials set name='New',rev=2 where id=$1 and rev=1 returning id",[id])
  assert.equal(edit.rows.length,1)
  assert.equal((await db.query('delete from studio_user_materials returning id')).rows.length,1)
  await db.exec('reset role; set role anon')
  await assert.rejects(db.query('select * from studio_user_materials'),{code:'42501'})
  console.log('Isolated material migration, user separation, preview access and ownership checks passed')
 }finally{await db.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
