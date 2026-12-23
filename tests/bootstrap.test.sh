#!/bin/bash
# Uji skrip bootstrap terhadap PostgreSQL lokal + server Auth palsu. Jalankan sebagai root dari akar proyek.
cd "$(dirname "$0")/.."
service postgresql start >/dev/null 2>&1 || pg_ctlcluster 16 main start; sleep 3
sed -n "/<<'STUB'/,/^STUB$/p" tests/run-sql.sh | sed '1d;$d' > /tmp/stub.sql
su postgres -c "psql -q -c 'drop database if exists b' -c 'create database b'" 2>&1 | grep -v NOTICE
su postgres -c "psql -q -d b -f /tmp/stub.sql"
su postgres -c "psql -q -c \"alter role postgres password 'pw'\"" >/dev/null
cat > /tmp/mockauth.mjs <<'JS'
import http from 'http'; import pg from '/home/claude/n3-goukaku/node_modules/pg/lib/index.js'
const db = new pg.Client({ connectionString: 'postgres://postgres:pw@127.0.0.1:5432/b' }); await db.connect()
http.createServer(async (req, res) => {
  let body = ''; for await (const c of req) body += c
  if (req.headers.authorization !== 'Bearer SERVICE-KEY') { res.writeHead(401); return res.end('{}') }
  const { email } = JSON.parse(body)
  if ((await db.query('select 1 from auth.users where email = $1', [email])).rowCount) { res.writeHead(422); return res.end('{"msg":"User already registered"}') }
  await db.query('insert into auth.users(email) values ($1)', [email]); res.writeHead(200); res.end('{}')
}).listen(3002, '127.0.0.1')
JS
node /tmp/mockauth.mjs & MOCK=$!; sleep 1
export DATABASE_URL="postgres://postgres:pw@127.0.0.1:5432/b" DATABASE_SSL=off SUPABASE_URL="http://127.0.0.1:3002" SUPABASE_SERVICE_ROLE_KEY="SERVICE-KEY" ADMIN_EMAIL="Admin@Contoh.id" ADMIN_PASSWORD="rahasia123"
echo "--- jalan 1 (kosong -> lengkap, publish 3 hari)"; node scripts/bootstrap.mjs --publish=3 || FAIL=1
echo "--- jalan 2 (idempotent: tidak boleh error / duplikat)"; node scripts/bootstrap.mjs --publish=3 || FAIL=1
echo "--- hasil"; su postgres -c "psql -d b -Atc \"select (select role from profiles where email='admin@contoh.id'), (select count(*) from profiles), (select count(*) from kanji where status='published'), (select count(*) from study_days where status='published'), (select count(*) from kanji), (select count(*) from vocabulary), (select count(*) from grammar)\""
echo "--- kunci salah harus ditolak"; SUPABASE_SERVICE_ROLE_KEY=SALAH node scripts/bootstrap.mjs --no-seed 2>&1 | tail -1
kill $MOCK 2>/dev/null; exit ${FAIL:-0}
