// Uji integrasi: supabase-js ASLI -> PostgREST -> PostgreSQL (RLS aktif), dengan JWT yang ditandatangani.
// Memverifikasi bentuk query yang dipakai frontend (embedded select, count, rpc). Dijalankan oleh tests/api/run.sh
import { createClient } from '@supabase/supabase-js'
import crypto from 'crypto'

const URL = process.env.API_URL || 'http://127.0.0.1:3000', SECRET = process.env.JWT_SECRET
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url')
const jwt = (sub) => { const h = b64({ alg: 'HS256', typ: 'JWT' }), p = b64({ role: 'authenticated', sub, aud: 'authenticated', exp: Math.floor(Date.now() / 1000) + 3600 })
  return `${h}.${p}.${crypto.createHmac('sha256', SECRET).update(`${h}.${p}`).digest('base64url')}` }
const client = (sub) => createClient(URL, 'anon-key-tidak-dipakai', { global: { headers: { Authorization: `Bearer ${jwt(sub)}` } }, auth: { persistSession: false, autoRefreshToken: false } })
const ADMIN = '00000000-0000-0000-0000-0000000000a1', S1 = '00000000-0000-0000-0000-0000000000b1', S2 = '00000000-0000-0000-0000-0000000000b2'
let fail = 0; const ok = (c, m, extra = '') => { if (!c) { fail++; console.log('GAGAL:', m, extra) } else console.log('ok  :', m) }
const A = client(ADMIN), S = client(S1), T = client(S2)

// ---------- admin: publikasi
for (const n of [1, 2]) {
  const { data: d } = await A.from('study_days').select('id').eq('day_number', n).single()
  const r = await A.rpc('admin_publish_day', { p_day_id: d.id, p_publish: true }); ok(!r.error, `admin publikasi hari ${n}`, r.error?.message)
}
const meta = await A.from('study_days').select('id,day_number,status,study_day_kanji(count),study_day_vocabulary(count),study_day_grammar(count)').order('day_number')
ok(!meta.error && meta.data.length === 42, 'admin: query hari + 3 count embedded (42 hari)', meta.error?.message)
ok(meta.data[0].study_day_kanji[0].count === 8 && meta.data[0].study_day_vocabulary[0].count > 10 && meta.data[0].study_day_grammar[0].count === 3, 'admin: hitungan materi hari 1 benar', JSON.stringify(meta.data[0]))
const fl = await A.from('kanji').select('source_day').eq('needs_review', true); ok(!fl.error && fl.data.length === 4, 'admin: 4 kanji bertanda', fl.error?.message)
const items = await A.from('grammar').select('*').eq('source_day', 1).order('source_order'); ok(!items.error && items.data.length === 3, 'admin: item grammar hari 1')
const up = await A.from('kanji').update({ meaning_id: 'diedit admin', needs_review: false, review_note: null }).eq('character', '係'); ok(!up.error, 'admin: edit kanji', up.error?.message)

// ---------- murid: query persis seperti hooks/pages
const days = await S.from('study_days').select('id,day_number,title,study_weeks(week_number),study_day_kanji(count),study_day_vocabulary(count),study_day_grammar(count)').eq('status', 'published').order('day_number')
ok(!days.error && days.data.length === 2, 'murid: hanya 2 hari terpublikasi', days.error?.message)
ok(days.data[0].study_weeks?.week_number === 1, 'murid: embed study_weeks (many-to-one) terbaca', JSON.stringify(days.data[0].study_weeks))
const day1 = days.data[0].id
ok((await T.from('kanji').select('id', { count: 'exact', head: true })).count === 16, 'murid: hanya kanji hari 1-2 terlihat (16)')
const sk = await S.from('study_day_kanji').select('position,kanji(*)').eq('study_day_id', day1).order('position')
ok(!sk.error && sk.data.length === 8 && sk.data[0].kanji.character === '駐', 'murid: study_day_kanji + kanji(*) berurutan', sk.error?.message)
const sv = await S.from('study_day_vocabulary').select('position,vocabulary(*)').eq('study_day_id', day1).order('position'); ok(!sv.error && sv.data.length > 10 && sv.data[0].vocabulary.reading_hiragana, 'murid: vocabulary(*)')
const sg = await S.from('study_day_grammar').select('position,grammar(*)').eq('study_day_id', day1).order('position'); ok(!sg.error && sg.data.length === 3 && Array.isArray(sg.data[0].grammar.examples), 'murid: grammar(*) dengan examples jsonb')
const tit = await S.from('grammar').select('pattern').eq('status', 'published'); ok(!tit.error && tit.data.length > 3, 'murid: daftar judul grammar')
const plan = await S.from('study_plans').select('id,name').eq('status', 'published').order('created_at').limit(1).maybeSingle(); ok(!plan.error && plan.data?.name === 'N3 GOUKAKU', 'murid: plan terpublikasi (maybeSingle)', plan.error?.message)

// ---------- murid: aksi
const k0 = sk.data[0].kanji
let r = await S.rpc('submit_review', { p_item_type: 'kanji', p_item_id: k0.id, p_remembered: true, p_mode: 'flashcard', p_study_day_id: day1 })
ok(!r.error && r.data.xp === 5 && r.data.interval_days === 1, 'rpc submit_review benar -> +5 XP, interval 1', r.error?.message)
r = await S.rpc('submit_review', { p_item_type: 'vocabulary', p_item_id: sv.data[0].vocabulary.id, p_remembered: false, p_mode: 'tebak_arti', p_study_day_id: day1 })
ok(!r.error && r.data.interval_days === 0, 'rpc submit_review salah -> reset', r.error?.message)
const due = await S.from('daily_reviews').select('*', { count: 'exact', head: true }).eq('user_id', S1).lte('due_at', new Date(Date.now() + 11 * 60_000).toISOString()); ok(!due.error && due.count === 1, 'count head daily_reviews jatuh tempo dalam 11 menit = 1 (kosakata salah; kanji benar jatuh tempo besok)', due.error?.message)
const wrong = await S.from('daily_reviews').select('item_id,source_study_day_id').eq('user_id', S1).eq('item_type', 'vocabulary').eq('last_result', 'wrong'); ok(!wrong.error && wrong.data.length === 1, 'query review kosakata salah')
const g0 = sg.data[0].grammar
r = await S.rpc('submit_game_answer', { p_grammar_id: g0.id, p_question_key: `${g0.id}:0:sentence_order`, p_correct: true, p_type: 'sentence_order', p_study_day_id: day1 }); ok(!r.error && r.data.xp === 3, 'rpc submit_game_answer +3 XP', r.error?.message)
r = await S.rpc('submit_game_answer', { p_grammar_id: g0.id, p_question_key: `${g0.id}:0:sentence_order`, p_correct: true, p_type: 'sentence_order' }); ok(!r.error && r.data.xp === 0, 'ulang soal sama -> 0 XP (anti farming)')
r = await S.rpc('submit_game_answer', { p_grammar_id: g0.id, p_question_key: `${g0.id}:0:fill_blank:x`, p_correct: true, p_type: 'fill_blank' }); ok(!!r.error, 'kunci palsu ditolak server')
r = await S.rpc('complete_day_part', { p_study_day_id: day1, p_part: 'kanji' }); ok(!r.error && r.data.day_completed === false, 'complete_day_part kanji (hari belum selesai)', r.error?.message)
await S.rpc('complete_day_part', { p_study_day_id: day1, p_part: 'kotoba' }); r = await S.rpc('complete_day_part', { p_study_day_id: day1, p_part: 'bunpou' })
ok(!r.error && r.data.day_completed === true && r.data.xp === 20, 'tiga bagian selesai -> hari selesai +20 XP', r.error?.message)
const prog = await S.from('student_progress').select('study_day_id,kanji_done,kotoba_done,grammar_done,completed_at').eq('user_id', S1); ok(!prog.error && prog.data.length === 1 && prog.data[0].completed_at, 'progres terbaca murid')
const prof = await S.from('profiles').select('*').eq('id', S1).maybeSingle(); ok(prof.data?.xp_total === 5 + 1 + 3 + 20 && prof.data.current_streak === 1, `profil: XP ${prof.data?.xp_total} (5 kanji + 1 salah + 3 game + 20 hari), streak 1`, JSON.stringify(prof.data))
const lb = await S.rpc('get_leaderboard', { p_limit: 20 }); ok(!lb.error && lb.data[0].xp_total === 29 && !('email' in lb.data[0]), 'leaderboard tanpa email', lb.error?.message)

// ---------- query halaman Review, Minggu, admin murid
const rk = await S.from('kanji').select('*').in('id', [k0.id]); ok(!rk.error && rk.data.length === 1, 'Review: kanji .in(id)', rk.error?.message)
const rg = await S.from('grammar').select('*').in('id', [g0.id]); ok(!rg.error && rg.data.length === 1, 'Review: grammar .in(id)')
const wk = await S.from('study_day_vocabulary').select('vocabulary(*)').in('study_day_id', [day1]); ok(!wk.error && wk.data.length > 10, 'Minggu: vocabulary via .in(study_day_id)', wk.error?.message)
const wd = await S.from('study_days').select('id,day_number,study_weeks(week_number)').eq('status', 'published').order('day_number'); ok(!wd.error && wd.data.length === 2, 'Minggu: hari + minggu')
const stu = await A.from('profiles').select('id,email,full_name,is_active,xp_total,level,current_streak,last_active_date').eq('role', 'student').order('created_at', { ascending: false }); ok(!stu.error && stu.data.length === 3, 'Admin: daftar murid (3)', stu.error?.message)
const tog = await A.from('profiles').update({ is_active: false }).eq('id', S2); ok(!tog.error, 'Admin: nonaktifkan murid', tog.error?.message)
await A.from('profiles').update({ is_active: true }).eq('id', S2)
const sp = await A.from('student_progress').select('*'); ok(!sp.error && sp.data.length === 1, 'Admin: melihat progres semua murid')

// ---------- keamanan lewat API
ok((await T.from('student_progress').select('*')).data.length === 0, 'murid B tidak melihat progres murid A')
ok((await T.from('profiles').select('id')).data.length === 1, 'murid B hanya melihat profilnya sendiri')
let w = await S.from('profiles').update({ xp_total: 99999 }).eq('id', S1); ok(!!w.error, 'murid tidak bisa ubah XP lewat API', w.error?.message)
w = await S.from('profiles').update({ role: 'admin' }).eq('id', S1); ok(!!w.error, 'murid tidak bisa naikkan role')
w = await S.from('profiles').update({ full_name: 'Siti A.' }).eq('id', S1).select(); ok(!w.error && w.data.length === 1, 'murid boleh ubah nama sendiri')
w = await S.from('daily_reviews').update({ due_at: '2099-01-01' }).eq('user_id', S1).select(); ok(!w.error && w.data.length === 0, 'murid tak bisa ubah jadwal review (0 baris terpengaruh)')
w = await S.from('student_progress').insert({ user_id: S1, study_day_id: day1, completed_at: new Date().toISOString() }); ok(!!w.error, 'murid tak bisa menulis progres langsung')
w = await S.from('kanji').update({ meaning_id: 'x' }).eq('character', '駐').select(); ok(!w.error && w.data.length === 0, 'murid tak bisa mengubah materi')
w = await S.rpc('admin_publish_day', { p_day_id: day1, p_publish: false }); ok(!!w.error, 'murid tak bisa memanggil admin_publish_day')
w = await S.from('xp_transactions').insert({ user_id: S1, amount: 50, source_type: 'quiz', source_ref: 'x' }); ok(!!w.error, 'murid tak bisa menyisipkan XP langsung')
console.log(fail ? `\n${fail} GAGAL` : '\nSEMUA UJI API LOLOS'); process.exit(fail ? 1 : 0)
