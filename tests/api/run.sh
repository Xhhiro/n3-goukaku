#!/bin/bash
# Uji integrasi API: PostgreSQL + PostgREST asli + supabase-js. Jalankan sebagai root dari akar proyek:
#   bash tests/api/run.sh      (butuh postgresql dan biner PostgREST di /tmp/postgrest)
cd "$(dirname "$0")/../.."
service postgresql start >/dev/null 2>&1 || pg_ctlcluster 16 main start; sleep 3
bash -c 'source <(sed -n "/^cat > \/tmp\/stub.sql/,/^STUB$/p" tests/run-sql.sh); true' >/dev/null 2>&1
sed -n "/<<'STUB'/,/^STUB$/p" tests/run-sql.sh | sed '1d;$d' > /tmp/stub.sql
su postgres -c "psql -q -c 'drop database if exists t' -c 'create database t'" 2>&1 | grep -v NOTICE
for f in /tmp/stub.sql supabase/migrations/001_schema.sql supabase/migrations/002_content_review.sql supabase/seed/00[3-6]_*.sql; do
  su postgres -c "psql -q -v ON_ERROR_STOP=1 -d t -f $(readlink -f $f)" >/tmp/out.txt 2>&1; grep -q ERROR /tmp/out.txt && { echo "SETUP GAGAL $f"; head -3 /tmp/out.txt; exit 1; }
done
su postgres -c "psql -q -d t" <<'SQL'
do $$ begin if not exists (select 1 from pg_roles where rolname='authenticator') then create role authenticator login password 'pw' noinherit; end if; end $$;
grant anon, authenticated to authenticator;
grant usage on schema public to anon, authenticated;
grant execute on all functions in schema public to authenticated;
insert into auth.users(id,email,raw_user_meta_data) values
 ('00000000-0000-0000-0000-0000000000a1','admin@x.id','{"full_name":"Admin"}'),
 ('00000000-0000-0000-0000-0000000000b1','s1@x.id','{"full_name":"Siti"}'),
 ('00000000-0000-0000-0000-0000000000b2','s2@x.id','{"full_name":"Budi"}'),
 ('00000000-0000-0000-0000-0000000000b3','s3@x.id','{"full_name":"Rina"}');
update public.profiles set role='admin' where email='admin@x.id';
SQL
export JWT_SECRET="rahasia-uji-minimal-32-karakter-aman-123"
cat > /tmp/pgrst.conf <<CONF
db-uri = "postgres://authenticator:pw@127.0.0.1:5432/t"
db-schemas = "public"
db-anon-role = "anon"
jwt-secret = "$JWT_SECRET"
server-port = 3000
CONF
/tmp/postgrest /tmp/pgrst.conf >/tmp/pgrst.log 2>&1 &
PID=$!; for i in $(seq 1 20); do curl -s -o /dev/null http://127.0.0.1:3000/ && break; sleep 0.5; done
node tests/api/proxy.mjs & PROXY=$!; sleep 1
export API_URL=http://127.0.0.1:3001
node tests/api/api.test.mjs; RC=$?
[ $RC -eq 0 ] && { node tests/api/pages-run.mjs 2>&1 | grep -v 'not wrapped in act'; RC=${PIPESTATUS[0]}; }
kill $PID $PROXY 2>/dev/null; exit $RC
