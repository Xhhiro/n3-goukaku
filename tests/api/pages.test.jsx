// Uji alur halaman: <App/> utuh + router + AuthProvider, supabase-js ASLI -> PostgREST -> PostgreSQL.
// Sesi login disuntik ke localStorage (tanpa GoTrue). Dijalankan oleh tests/api/run.sh setelah api.test.mjs.
import React from 'react'
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import crypto from 'crypto'
import App from '../../src/App.jsx'
import { AuthProvider } from '../../src/context/AuthContext.jsx'

const SECRET = process.env.JWT_SECRET
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url')
function login(sub, email) {
  const exp = Math.floor(Date.now() / 1000) + 3600
  const h = b64({ alg: 'HS256', typ: 'JWT' }), p = b64({ role: 'authenticated', sub, aud: 'authenticated', exp })
  const token = `${h}.${p}.${crypto.createHmac('sha256', SECRET).update(`${h}.${p}`).digest('base64url')}`
  localStorage.setItem('sb-127-auth-token', JSON.stringify({ access_token: token, token_type: 'bearer', expires_in: 3600, expires_at: exp, refresh_token: 'r', user: { id: sub, aud: 'authenticated', role: 'authenticated', email } }))
}
const mount = (path) => render(<MemoryRouter initialEntries={[path]}><AuthProvider><App /></AuthProvider></MemoryRouter>)
const text = () => document.body.textContent
let fail = 0; const ok = (c, m) => { if (!c) { fail++; console.log('GAGAL:', m) } else console.log('ok  :', m) }
const W = { timeout: 8000 }

// ===== MURID (S3, progres kosong) =====
login('00000000-0000-0000-0000-0000000000b3', 's3@x.id')
mount('/')
await waitFor(() => screen.getByText(/Halo, Rina/), W)
await waitFor(() => screen.getByText('Hari 1'), W)   // tepat satu: judul yang sama dengan label disembunyikan
ok(text().includes('Minggu 1') && /8Kanji/.test(text()) && /3Bunpou/.test(text()), 'dashboard: Hari 1 · Minggu 1, 8 kanji, 3 bunpou')
ok(text().includes('0/2 hari'), 'dashboard: progres 0/2 hari')
cleanup()

mount('/kanji')
await waitFor(() => screen.getByText('Hari 2'), W)
ok(screen.queryByLabelText('Terkunci') !== null, 'daftar Kanji: Hari 2 terkunci')
fireEvent.click(screen.getByText('Hari 1'))
await waitFor(() => screen.getByRole('button', { name: 'Tampilkan jawaban' }), W)
ok(text().includes('Kanji · Hari 1') && text().includes('駐'), 'KanjiDay: kartu pertama 駐 tampil')
for (let i = 0; i < 8; i++) {
  fireEvent.click(screen.getByRole('button', { name: 'Tampilkan jawaban' }))
  fireEvent.click(screen.getByText('Ingat'))
  await waitFor(() => (i < 7 ? screen.getByRole('button', { name: 'Tampilkan jawaban' }) : screen.getByText('Sesi selesai')), W)
}
await waitFor(() => screen.getByText(/Bagian Kanji selesai/), W)
ok(text().includes('+40 XP'), 'KanjiDay: 8 kanji x 5 = +40 XP ditampilkan')
cleanup()

// Kotoba: flashcard hari 1 sampai selesai
mount('/kotoba')
await waitFor(() => screen.getByText('Hari 1'), W)
fireEvent.click(screen.getByText('Hari 1'))
await waitFor(() => screen.getByText('Flashcard'), W)
fireEvent.click(screen.getByText('Flashcard'))
let n = 0
for (;;) {
  await waitFor(() => { if (!screen.queryByRole('button', { name: 'Tampilkan jawaban' }) && !screen.queryByText('Sesi selesai')) throw new Error('tunggu') }, W)
  if (screen.queryByText('Sesi selesai')) break
  fireEvent.click(screen.getByRole('button', { name: 'Tampilkan jawaban' })); fireEvent.click(screen.getByText('Ingat')); n++
  if (n > 100) break
}
ok(n > 10 && n < 100, `Kotoba: flashcard ${n} kartu diselesaikan`)
await waitFor(() => screen.getByText(/Bagian Kotoba selesai/), W)
cleanup()

// Bunpou: baca poin, mulai game, soal pertama tampil
mount('/bunpou')
await waitFor(() => screen.getByText('Hari 1'), W)
fireEvent.click(screen.getByText('Hari 1'))
await waitFor(() => screen.getByText('Mulai game'), W)
ok(text().includes('KALIMAT PASIF (1)'), 'Bunpou: poin hari 1 tampil')
fireEvent.click(screen.getByText('KALIMAT PASIF (1)')); await waitFor(() => screen.getByText(/くわしい説明/), W)
ok(true, 'Bunpou: poin bisa dibuka (contoh kalimat tampil)')
fireEvent.click(screen.getByText('Mulai game'))
await waitFor(() => screen.getByRole('progressbar'), W)
ok(/Terjemahkan|Pilih kalimat|Susun kata|Lengkapi kalimat|Pola bunpou/.test(text()), 'Bunpou: game memulai dengan soal')
cleanup()

// Review: ada item jatuh tempo? (semua benar -> besok) -> kosong; Minggu: tampil
mount('/review'); await waitFor(() => screen.getByText('Daily Review'), W); await waitFor(() => screen.getByText(/Tidak ada review yang jatuh tempo/), W); ok(true, 'Review: kosong karena semua jawaban benar'); cleanup()
mount('/minggu'); await waitFor(() => screen.getByText('Minggu 1'), W); ok(text().includes('0/2 hari') || text().includes('/2 hari'), 'Minggu: Minggu 1 tampil'); cleanup()
mount('/leaderboard'); await waitFor(() => { if (!/\d+ XP/.test(text())) throw new Error('tunggu') }, W); ok(/Rina/.test(text()) && /\d+ XP/.test(text()), 'Peringkat: baris murid + XP tampil'); cleanup()

// Murid tidak bisa membuka halaman admin
mount('/admin'); await waitFor(() => screen.getByText(/Halo, Rina/), W); ok(!text().includes('Buat akun'), 'murid dialihkan dari /admin'); cleanup()

// ===== ADMIN =====
localStorage.clear(); login('00000000-0000-0000-0000-0000000000a1', 'admin@x.id')
mount('/admin/content')
await waitFor(() => screen.getByText('Publikasi per hari'), W)
await waitFor(() => screen.getByText(/Perlu diperiksa \(/), W)
ok(/Perlu diperiksa \(\d+\)/.test(text()), 'admin/materi: daftar item perlu diperiksa')
fireEvent.click(screen.getByRole('tab', { name: 'Bunpou' }))
await waitFor(() => screen.getAllByText(/Hari \d+/).length > 0, W)
ok(text().includes('Publikasi per hari'), 'admin/materi: tab Bunpou')
cleanup()
mount('/admin/students'); await waitFor(() => screen.getByText('Buat akun murid'), W); await waitFor(() => screen.getByText(/Rina/), W); ok(true, 'admin/murid: daftar murid tampil'); cleanup()

console.log(fail ? `\n${fail} GAGAL` : '\nSEMUA UJI HALAMAN LOLOS'); process.exit(fail ? 1 : 0)
