#!/usr/bin/env node
/**
 * Setup Supabase satu perintah: jalankan migrasi + seed, buat akun admin, (opsional) publikasikan hari awal.
 * Dijalankan SEKALI di komputer Anda. Kunci rahasia dibaca dari lingkungan, tidak disimpan, tidak masuk frontend.
 *
 *   DATABASE_URL="postgresql://postgres:***@db.<ref>.supabase.co:5432/postgres" \
 *   SUPABASE_URL="https://<ref>.supabase.co" SUPABASE_SERVICE_ROLE_KEY="..." \
 *   ADMIN_EMAIL="admin@contoh.id" ADMIN_PASSWORD="minimal-8-karakter" \
 *   node scripts/bootstrap.mjs [--publish=1] [--no-admin] [--no-seed]
 *
 * --publish=N  publikasikan hari 1..N (mis. --publish=3). Tanpa opsi ini semua materi tetap draft.
 */
import fs from 'fs'
import path from 'path'
import pg from 'pg'

const args = Object.fromEntries(process.argv.slice(2).map((a) => { const [k, v] = a.replace(/^--/, '').split('='); return [k, v ?? true] }))
const need = (k) => { if (!process.env[k]) { console.error(`Variabel ${k} belum diisi.`); process.exit(1) } return process.env[k] }
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..')
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8')

const client = new pg.Client({ connectionString: need('DATABASE_URL'), ssl: process.env.DATABASE_SSL === 'off' ? false : { rejectUnauthorized: false } })
await client.connect()
const q = (sql, p) => client.query(sql, p)
const step = (m) => console.log('•', m)

try {
  // 1. migrasi (lewati bila sudah ada)
  const has = (await q("select to_regclass('public.profiles') as t")).rows[0].t
  if (has) step('Skema sudah ada — migrasi dilewati')
  else {
    for (const f of ['supabase/migrations/001_schema.sql', 'supabase/migrations/002_content_review.sql']) { step(`Menjalankan ${path.basename(f)}`); await q(read(f)) }
  }
  // 2. seed (idempotent)
  if (!args['no-seed']) {
    for (const f of fs.readdirSync(path.join(root, 'supabase/seed')).filter((x) => /^00[3-6].*\.sql$/.test(x)).sort()) { step(`Seed ${f}`); await q(read('supabase/seed/' + f)) }
  }
  // 3. admin via Auth Admin API (service role hanya dipakai di sini)
  if (!args['no-admin']) {
    const url = need('SUPABASE_URL').replace(/\/$/, ''), key = need('SUPABASE_SERVICE_ROLE_KEY')
    const email = need('ADMIN_EMAIL').trim().toLowerCase(), password = need('ADMIN_PASSWORD')
    if (password.length < 8) { console.error('ADMIN_PASSWORD minimal 8 karakter.'); process.exit(1) }
    const res = await fetch(`${url}/auth/v1/admin/users`, {
      method: 'POST', headers: { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password, email_confirm: true, user_metadata: { full_name: 'Admin' } }),
    })
    if (res.ok) step(`Akun ${email} dibuat`)
    else {
      const body = await res.text()
      if (res.status === 422 || /already|registered/i.test(body)) step(`Akun ${email} sudah ada — dipakai ulang`)
      else { console.error('Gagal membuat admin:', res.status, body); process.exit(1) }
    }
    const r = await q("update public.profiles set role = 'admin', full_name = case when full_name = '' then 'Admin' else full_name end where email = $1", [email])
    if (r.rowCount !== 1) { console.error('Profil admin tidak ditemukan setelah dibuat.'); process.exit(1) }
    step(`${email} dijadikan admin`)
  }
  // 4. publikasi hari awal (opsional)
  const n = Number(args.publish)
  if (n > 0) {
    await q('begin')
    await q("update public.study_days set status = 'published' where day_number <= $1", [n])
    await q("update public.kanji set status='published' where id in (select kanji_id from public.study_day_kanji sd join public.study_days d on d.id = sd.study_day_id where d.day_number <= $1)", [n])
    await q("update public.vocabulary set status='published' where id in (select vocabulary_id from public.study_day_vocabulary sd join public.study_days d on d.id = sd.study_day_id where d.day_number <= $1)", [n])
    await q("update public.grammar set status='published' where id in (select grammar_id from public.study_day_grammar sd join public.study_days d on d.id = sd.study_day_id where d.day_number <= $1)", [n])
    await q("update public.study_plans set status = 'published'")
    await q('commit')
    step(`Hari 1–${n} dipublikasikan`)
  }
  const c = (await q('select (select count(*) from public.kanji) k, (select count(*) from public.vocabulary) v, (select count(*) from public.grammar) g, (select count(*) from public.study_days where status = \'published\') p')).rows[0]
  console.log(`\nSelesai. Kanji ${c.k} · Kotoba ${c.v} · Bunpou ${c.g} · hari terpublikasi ${c.p}`)
} catch (e) { console.error('GAGAL:', e.message); process.exitCode = 1 } finally { await client.end() }
