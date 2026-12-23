#!/bin/bash
# Uji SQL di PostgreSQL lokal (butuh postgresql terpasang & berjalan; skema auth ditiru).
# Tiap berkas diuji pada database baru. Jalankan sebagai root:  bash tests/run-sql.sh
cd "$(dirname "$0")/.."
cat > /tmp/stub.sql <<'STUB'
create schema auth;
create table auth.users (id uuid primary key default gen_random_uuid(), email text, raw_user_meta_data jsonb default '{}');
create function auth.uid() returns uuid language sql stable as $$ select coalesce(nullif(current_setting('request.jwt.claim.sub', true),''), nullif(current_setting('request.jwt.claims', true),'')::jsonb ->> 'sub')::uuid $$;
do $$ begin
  if not exists (select 1 from pg_roles where rolname='authenticated') then create role authenticated nologin; end if;
  if not exists (select 1 from pg_roles where rolname='anon') then create role anon nologin; end if;
end $$;
grant usage on schema public, auth to authenticated, anon;
alter default privileges in schema public grant all on tables to authenticated;
alter default privileges in schema public grant execute on functions to public;
STUB
for t in tests/sql/*.sql; do
  su postgres -c "psql -q -c 'drop database if exists t' -c 'create database t'" 2>&1 | grep -v NOTICE
  for f in /tmp/stub.sql supabase/migrations/001_schema.sql supabase/migrations/002_content_review.sql supabase/seed/003_seed_structure.sql supabase/seed/004_seed_kanji.sql supabase/seed/005_seed_kotoba.sql supabase/seed/006_seed_bunpou.sql; do
    su postgres -c "psql -q -v ON_ERROR_STOP=1 -d t -f $(readlink -f $f)" >/tmp/out.txt 2>&1; grep -q ERROR /tmp/out.txt && { echo "SETUP GAGAL $f"; head -3 /tmp/out.txt; exit 1; }
  done
  echo "=== $t"; su postgres -c "psql -d t -f $(readlink -f $t)" 2>&1 | grep -E "^---|ERROR" 
done
