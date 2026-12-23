# N3 GOUKAKU

Aplikasi belajar JLPT N3 (React + Vite + Tailwind + Supabase). **Status: siap deploy (sampai Phase 3)** — autentikasi, dashboard, schema + RLS, ekstraksi PDF (Kanji, Kotoba, Bunpou), flashcard Kanji, latihan Kotoba, game Bunpou, Daily Review (SRS) untuk Kanji/Kotoba/Bunpou, tampilan minggu + tes mingguan, admin untuk memeriksa & mempublikasikan materi.

## Struktur folder

```
n3-goukaku/
├── index.html · package.json · vite.config.js · tailwind.config.js · postcss.config.js · vercel.json
├── .env.example
├── docs/pdf-inventory.md                 # hasil pemeriksaan PDF (BACA DULU)
├── data/ kanji.json · kotoba.json · bunpou.json · kotoba_yatim.json   # hasil ekstraksi (sumber seed)
├── scripts/ extract_kanji.py · extract_kotoba.py · extract_bunpou.py · pdfutil.py · build_seed.py
├── tests/ logic-*.test.mjs · ui/ (jsdom) · sql/ + run-sql.sh   # npm test · bash tests/run-sql.sh
├── supabase/
│   ├── migrations/001_schema.sql         # 19 tabel, constraint, index, RLS, fungsi XP/streak
│   ├── migrations/002_content_review.sql # SRS (submit_review), complete_day_part, admin_publish_day
│   ├── seed/003_seed_structure.sql       # rencana belajar, 7 minggu, 42 hari (draft)
│   ├── seed/004_seed_kanji.sql           # 336 kanji
│   ├── seed/005_seed_kotoba.sql          # 1.074 kosakata/frasa
│   ├── seed/006_seed_bunpou.sql          # 134 poin bunpou (385 contoh)
│   └── functions/admin-create-user/index.ts   # Edge Function (service role hanya di sini)
└── src/
    ├── main.jsx · App.jsx · index.css
    ├── lib/ supabase.js · dates.js
    ├── context/AuthContext.jsx
    ├── hooks/useDashboard.js
    ├── components/ ProtectedRoute.jsx · AppShell.jsx · ui.jsx
    └── pages/ Login · Dashboard · Leaderboard · ComingSoon · admin/AdminHome · admin/AdminStudents
```

## Mulai cepat (disarankan): setup satu perintah

1. Buat proyek di https://supabase.com. Catat: **Project URL**, **service_role key** (Settings → API), dan **connection string** database (Settings → Database → *Direct connection*, isi password database).
2. Authentication → Providers → Email: aktif; matikan *Allow new users to sign up*.
3. Di komputer Anda (Node 18+), dari folder proyek:
   ```bash
   npm install
   DATABASE_URL="postgresql://postgres:PASSWORD@db.REF.supabase.co:5432/postgres" \
   SUPABASE_URL="https://REF.supabase.co" \
   SUPABASE_SERVICE_ROLE_KEY="eyJ..." \
   ADMIN_EMAIL="anda@contoh.id" ADMIN_PASSWORD="minimal-8-karakter" \
   npm run bootstrap -- --publish=3
   ```
   Skrip menjalankan migrasi + seed, membuat akun admin, dan (opsional, `--publish=N`) membuka hari 1–N. Aman dijalankan ulang. Kunci rahasia hanya dipakai di langkah ini — **jangan** menaruhnya di `.env.local` atau Vercel.
4. Deploy Edge Function pembuat akun murid (butuh [Supabase CLI](https://supabase.com/docs/guides/cli)):
   ```bash
   supabase login && supabase link --project-ref REF && supabase functions deploy admin-create-user
   ```
5. `cp .env.example .env.local` → isi `VITE_SUPABASE_URL` dan `VITE_SUPABASE_ANON_KEY` → `npm run dev`.
6. Login admin → **Admin → Materi**: periksa item bertanda, publikasikan hari berikutnya sesuai jadwal belajar. **Admin → Murid**: buat akun murid.
7. Deploy: push ke GitHub → Vercel *Import Project* (preset Vite) → isi dua env di atas → Deploy → isi *Site URL* di Supabase (Authentication → URL Configuration).

**Deploy ke Netlify** (alternatif Vercel; `netlify.toml` sudah disiapkan):
- *Dari GitHub (disarankan):* Add new project → Import from Git → build `npm run build`, publish `dist` → **Site configuration → Environment variables**: tambahkan `VITE_SUPABASE_URL` dan `VITE_SUPABASE_ANON_KEY` → **Deploys → Trigger deploy → Clear cache and deploy site**.
- *Drag & drop:* variabel `VITE_` ditanam **saat build**, jadi isi `.env.local` dulu, jalankan `npm run build`, lalu drop **folder `dist`** (bukan file zip) ke Netlify.
- Setelah itu: Supabase → Authentication → URL Configuration → *Site URL* = alamat Netlify Anda.

Aplikasi bisa dipasang ke layar utama ponsel (manifest + ikon sudah ada), dan `vercel.json` menambah header keamanan (CSP, HSTS, X-Frame-Options).

Setup manual tanpa skrip: jalankan berkas SQL di bawah berurutan lewat SQL Editor.

## Setup lokal

1. Buat proyek di https://supabase.com.
2. **SQL Editor** → jalankan berkas ini **berurutan** (tempel isinya, Run, lalu berkas berikutnya):
   `supabase/migrations/001_schema.sql` → `002_content_review.sql` → `supabase/seed/003_seed_structure.sql` → `004_seed_kanji.sql` → `005_seed_kotoba.sql` → `006_seed_bunpou.sql`.
   Semua materi masuk sebagai *draft*; seed aman dijalankan ulang (tidak membuat duplikat).
3. **Authentication → Providers → Email**: aktif. Matikan *Allow new users to sign up* (akun dibuat admin).
4. Buat akun admin pertama: **Authentication → Users → Add user** (centang *Auto Confirm*), lalu di SQL Editor:
   ```sql
   update public.profiles set role = 'admin' where email = 'EMAIL_ADMIN_ANDA';
   ```
   (Role tidak bisa diatur lewat metadata sign-up; trigger selalu membuat `student`.)
5. Deploy Edge Function (butuh [Supabase CLI](https://supabase.com/docs/guides/cli)):
   ```bash
   supabase login
   supabase link --project-ref YOUR-PROJECT-REF
   supabase functions deploy admin-create-user
   ```
   `SUPABASE_SERVICE_ROLE_KEY` disuntik otomatis di runtime fungsi. Jangan menaruhnya di `.env` frontend atau Vercel.
6. Frontend:
   ```bash
   cp .env.example .env.local     # isi URL + anon key (Settings → API)
   npm install
   npm run dev
   ```

## Game Bunpou

Soal dibuat di klien dari **contoh kalimat PDF** (bukan karangan): tiap kalimat menjadi satu soal dengan tipe yang diputar —
terjemahkan Jepang→Indonesia, pilih kalimat Jepang dari arti, susun potongan kalimat, lengkapi bagian tata bahasa yang disorot,
dan pilih pola bunpou yang dipakai. Jawaban salah diulang di akhir antrean; setelah menjawab tampil kalimat bersorot, arti,
parafrase (＝…), penjelasan, dan pola. Kalimat bertanda ❌ di PDF (contoh salah) tidak dijadikan soal.
Server membatasi klaim XP: kunci soal harus `<id poin>:<indeks contoh>:<tipe>` dengan indeks yang ada (`submit_game_answer`).

## Pengujian

- `npm test` — logika (antrean SRS sesi, pembuat soal pada seluruh 36 hari) dan UI (jsdom: game, flashcard, kuis).
- `npm run test:api` — **integrasi penuh**: PostgreSQL + PostgREST asli + `supabase-js` asli + `<App/>` utuh di jsdom (dashboard → Kanji/Kotoba/Bunpou → review → admin), ±75 pernyataan termasuk penolakan keamanan lewat API. Butuh PostgreSQL dan biner PostgREST (`/tmp/postgrest`).
- `bash tests/bootstrap.test.sh` — skrip bootstrap pada database kosong, dijalankan dua kali (idempotent).
- `bash tests/run-sql.sh` — RLS, fungsi XP/SRS/publikasi di PostgreSQL lokal (butuh postgresql; skema `auth` ditiru).

## Alur materi (admin)

1. Masuk sebagai admin → **Admin → Materi**. Semua materi awalnya `draft` (tidak terlihat murid).
2. Tab **Perlu diperiksa** menampilkan item yang ditandai ekstraktor (mis. 4 kanji, 13 kosakata). Perbaiki lalu **Simpan & tandai sudah dicek**.
3. **Publikasi per hari**: tombol Publikasikan membuka hari + seluruh materinya untuk murid. Peringatan muncul bila hari itu masih punya item bertanda.
4. Hari terbuka berurutan bagi murid: Hari N+1 terbuka setelah Hari N selesai (Kanji dan Kotoba hari itu).

Menjalankan ulang ekstraksi (opsional): `pip install -r scripts/requirements.txt`, lalu
`python3 scripts/extract_kanji.py KANJI_N3_1.pdf data/kanji.json`, `python3 scripts/extract_kotoba.py KOTOBA_N3.pdf data/kotoba.json`, `python3 scripts/build_seed.py .`

## Deploy ke Vercel

1. Push ke GitHub.
2. Vercel → *Add New Project* → pilih repo (preset **Vite**, build `npm run build`, output `dist`).
3. Environment Variables: `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` (hanya dua ini).
4. Deploy. `vercel.json` sudah memuat rewrite SPA.
5. Supabase → Authentication → URL Configuration: isi *Site URL* dengan domain Vercel.

## Keamanan (sudah diverifikasi di PostgreSQL 16)

- Murid hanya membaca/menulis data progres miliknya; materi hanya yang `published`.
- Murid tidak bisa mengubah `role`, `xp_total`, `level`, streak, `is_active` (trigger `guard_profile_columns`).
- XP hanya lewat RPC `award_xp`: maks 50/pemberian, satu kali per soal per hari, pengulangan hanya 1 XP.
- Streak lewat RPC `record_activity` (hari berdasarkan Asia/Jakarta).
- Leaderboard lewat RPC `get_leaderboard` (hanya nama + XP; email tidak terbuka).

## Keterbatasan yang diketahui

- Frontend sudah lolos `npm run build`, tetapi **belum diuji terhadap proyek Supabase sungguhan** (tidak ada akses di lingkungan ini). SQL/RLS diuji di PostgreSQL lokal dengan skema `auth` tiruan.
- `quiz_options.is_correct` terbaca oleh murid (jawaban dicek di klien). Cukup untuk belajar, bukan ujian ber-nilai.
- `award_xp` memercayai klien soal *kapan* dipanggil; yang dibatasi server adalah jumlah dan frekuensinya.
- **Belum ada:** bank latihan Tambahan (PDF Tambahan belum diekstrak), soal "pilih partikel" (kunci jawabannya tidak bisa diturunkan dari sumber tanpa risiko jawaban ganda), weekly challenge, achievement, dan halaman progres admin per murid (Phase 4).
- Tes mingguan dibuat dari kosakata minggu itu; PDF tidak memuat soal tes. "Weekly review" saat ini mengarah ke antrean Daily Review.
- Potongan "susun kalimat" dibuat dengan aturan sederhana (tepi bagian tata bahasa, tanda baca, partikel) dan tidak memakai analisis morfologi; 87% contoh menghasilkan 3–8 potongan, sisanya tidak dijadikan soal tipe itu.
- Pengecoh pilihan ganda diambil dari data sumber lain; pada kasus langka pengecoh bisa kebetulan masuk akal. Soal "lengkapi kalimat" selalu menampilkan terjemahan sebagai petunjuk.
- Ekstraksi Kanji/Kotoba divalidasi secara struktural dan diperiksa visual pada beberapa halaman, **bukan** seluruh 192 halaman. Karena itu seluruh materi dibuat `draft`. Lihat `docs/pdf-inventory.md` untuk masalah sumber yang diketahui.
- Aturan "review dulu sebelum materi baru" ditegakkan di antarmuka. Penulisan progres/review sendiri sudah dikunci di server (hanya lewat fungsi), tetapi pemblokiran membuka hari baru belum dipaksa di database.
- Diuji terhadap PostgREST + PostgreSQL asli, tetapi **Supabase Auth (GoTrue) tidak ikut diuji**: login diuji dengan sesi yang disuntik, bukan lewat form. Pengujian di peramban sungguhan pada proyek Supabase Anda tetap perlu dilakukan sekali sebelum dipakai murid.
- XP: jawaban benar pertama kali +5 (flashcard) / +3 (game), jawaban salah +1, hari selesai +20; pengulangan soal yang sama dalam sehari tidak menambah XP.
