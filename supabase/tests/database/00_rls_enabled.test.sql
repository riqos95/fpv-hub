-- Każda tabela w schemacie public ma włączone RLS (bez wyjątków).
begin;
create extension if not exists pgtap with schema extensions;
select plan(2);

select is(
  (select count(*)::int from pg_tables where schemaname = 'public' and not rowsecurity),
  0,
  'RLS enabled on every table in public schema'
);

select is(
  (select array_agg(tablename::text order by tablename) from pg_tables where schemaname = 'public' and not rowsecurity),
  null,
  'no public table without RLS (lists offenders on failure)'
);

select * from finish();
rollback;
