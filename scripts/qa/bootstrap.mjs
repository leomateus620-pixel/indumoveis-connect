// Executar uma vez em um banco vazio de um cluster de teste isolado.
// O emulador implementa apenas o contrato de Auth e Storage necessário às migrações.
import { readFile, readdir } from "node:fs/promises";
import assert from "node:assert/strict";
import { db as sql } from "./isolated.mjs";
try {
  assert.equal(
    (await sql`select count(*)::int n from pg_tables where schemaname='public'`)[0].n,
    0,
    "O banco deve estar vazio",
  );
  const files = async (dir) =>
    (await readdir(dir))
      .filter((p) => p.endsWith(".sql"))
      .sort()
      .map((p) => dir + "/" + p);
  const migrations = [
    ...(await files("supabase/migrations")).filter(
      (p) =>
        !p.endsWith("20261203190000_historical_sales_2027.sql") &&
        !p.endsWith("20261203191000_commercial_sale_records.sql"),
    ),
    ...(await files("drizzle/migrations")),
  ];
  const bootstrap = `
create role authenticated nologin;
create role anon nologin;
create role service_role nologin bypassrls;
create schema supabase_migrations; create table supabase_migrations.schema_migrations(version text primary key,name text,statements text[]); create schema auth; create schema storage; create schema extensions;
create extension pgcrypto with schema extensions;
create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
create function auth.role() returns text language sql stable as $$select coalesce(nullif(current_setting('request.jwt.claim.role',true),''),current_role)$$;
create table auth.users(id uuid primary key, email text,banned_until timestamptz,deleted_at timestamptz,invited_at timestamptz, raw_user_meta_data jsonb default '{}', raw_app_meta_data jsonb default '{}',email_confirmed_at timestamptz);
create table auth.identities(user_id uuid,provider text,identity_data jsonb);
create table storage.buckets(id text primary key,name text,public boolean);
create table storage.objects(id uuid primary key default gen_random_uuid(),bucket_id text,name text,metadata jsonb,owner uuid);
alter table storage.objects enable row level security;
grant usage on schema auth,storage,public,extensions to authenticated, anon, service_role;
grant select,insert,delete,update on storage.objects to authenticated,service_role;
alter default privileges in schema public grant all on tables to service_role;
alter default privileges in schema public grant select,insert,delete,update on tables to authenticated;
alter default privileges in schema public grant execute on functions to service_role,authenticated;
alter default privileges in schema public grant usage on sequences to service_role,authenticated;
create table _test_migrations(file text primary key);
revoke all on _test_migrations from authenticated, anon;
`;

  const roles =
    await sql`select rolname from pg_roles where rolname in ('anon','authenticated','service_role')`;
  assert.ok(roles.length === 0 || roles.length === 3);
  await sql.unsafe(roles.length ? bootstrap.slice(bootstrap.indexOf("create schema")) : bootstrap);
  for (const file of migrations) {
    const body = await readFile(file, "utf8");
    await sql.begin(async (t) => {
      await t.unsafe(body.replace(/^(begin|commit);$/gim, ""));
      await t`insert into _test_migrations(file) values (${file})`;
    });
  }
  console.log("Banco de teste pronto", migrations.length, "migrações");
} finally {
  await sql.end();
}
