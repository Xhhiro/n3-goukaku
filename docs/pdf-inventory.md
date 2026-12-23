# Inventaris PDF sumber (hasil pemeriksaan sebelum Phase 2)

| File | Judul internal | Halaman | Isi | Pembagian |
|---|---|---|---|---|
| KANJI_N3_1.pdf | ALL - KANJI N3 | 86 | Kanji + bacaan (romaji), kosakata contoh, arti Indonesia | **42 hari** (HARI-01 … HARI-42) |
| KOTOBA_N3.pdf | ALL - KOSAKATA N3 | 106 | Kosakata per tema (mis. dapur/ruang tamu) + frasa contoh, arti Indonesia | **36 hari** |
| BUNPO_N3_1.pdf | ALL - BUNPO N3 | 137 | Pola kalimat + contoh + terjemahan Indonesia | **36 hari** (Hari ke-01 … ke-36) |
| ALL_-_BUNPO_N3__TAMBAHAN_.pdf | ALL - BUNPO N3 (追加) | 100 | Materi tambahan: penggunaan の/こと, ～ば/と/たら/なら, ～という, ～ている, partikel は/が, kata penghubung, bahasa hormat, **14 pola Kanzen Master**, **32 pola Nihongo no Mori** | Per topik, tanpa hari |

## Temuan yang mengubah rancangan

1. **Bukan Soumatome.** Keempat PDF adalah materi ringkasan berbahasa Indonesia (dibuat di Canva). File Tambahan memakai sumber *Shin Kanzen Master* dan *Nihongo no Mori (この一冊で合格する)*.
2. **Tidak ada minggu.** Sumber hanya membagi per hari: Kanji 42, Kotoba 36, Bunpou 36. Tabel `study_weeks` dibuat sebagai pengelompokan **buatan admin** (usulan: 6 hari per minggu → Kanji 7 minggu, Kotoba & Bunpou 6 minggu). Tidak ada Weekly Review/Test di sumber; kolom `study_days.day_type` menyediakannya jika admin ingin menambah.
3. **Sumber tidak memuat soal kuis.** Game Bunpou (susun kata, pilih partikel, dst.) memerlukan soal yang disusun dari contoh kalimat PDF. Soal itu harus ditandai `needs_review = true` dan diperiksa admin.
4. Bacaan kanji (onyomi/kunyomi) di sumber ditulis dalam **romaji** (mis. CHUU, kanara(zu)); hiragana hanya pada kosakata contoh.

## Halaman yang diperiksa secara visual (hampir tanpa teks)

- Tambahan hal. 1 dan 67: sampul pemisah buku sumber (Kanzen Master; Nihongo no Mori "32 pola"). Tidak ada materi.
- Kanji hal. 31: kartu pendek untuk 昔 (むかし, "dahulu"). Memang hanya satu kanji.

Halaman lain di keempat PDF memiliki lapisan teks yang bisa diekstrak. Catatan: hasil ekstraksi teks pada PDF Canva sering menggeser baris furigana. Ekstraksi Phase 2 harus dicek terhadap tampilan halaman dan semua baris ambigu ditandai `needs_review`.

## Hasil ekstraksi Phase 2

| Sumber | Hasil | Validasi |
|---|---|---|
| Kanji | **336 kanji**, 841 kosakata contoh, 42 hari | Jumlah sama dengan angka di sampul PDF; 42 gambar label hari terdeteksi; tidak ada kanji ganda; radikal Kangxi (⾞, ⼼, ⻩ …) dinormalisasi ke kanji biasa |
| Kotoba | **1.074 entri** (kata + frasa), 36 hari, 31 dengan bentuk padanan (») | 36 gambar label hari; 2 duplikat dibuang |

Daftar isi PDF Kanji memuat salah ketik (係 tertulis 系, 角 hilang di hari 28, urutan 折/形 terbalik di hari 12). Hari ditentukan dari label di halaman, bukan dari daftar isi.

### Perlu diperiksa manual (sudah ditandai `needs_review`)

- **Kanji (4):** 係 dan 角 (selisih dengan daftar isi, isi halaman benar); 冷 dan 般 (furigana mungkin memuat okurigana ganda).
- **Kotoba (13):** furigana dengan okurigana ganda (こしょうを振る → ふるる, ゴミを分ける → わけける, 散歩に連れて行く, のんびり過ごす, 急に立ち止まる, 本物の…, ＝お生まれは…; sebagian false positive), 3 entri tanpa furigana, dan 3 baris dengan **teks tersembunyi/tumpang tindih** di PDF (hal. 96 dan 100) yang bisa mencemari arti.
- **`data/kotoba_yatim.json` (15):** arti yang tidak berhasil dipasangkan dengan kata Jepangnya (mis. hal. 7 "spatula", hal. 32 "kartu ATM", hal. 81 "jerawat", "uban"). Tidak masuk database; tambahkan manual bila perlu.
- **Kemungkinan salah ketik di sumber** (tidak terdeteksi otomatis): 冷蔵庫 diberi furigana れいとうこ (seharusnya れいぞうこ). Admin sebaiknya membaca sekilas per hari sebelum publikasi.
- Judul kategori dari PDF hanya disimpan bila jelas (mis. キッチン・台所 / dapur). Judul kolokasi seperti 犬が_____ tidak disimpan karena ambigu pada slide dua kolom.
- Sumber tidak memuat romaji untuk Kotoba; kolom `romaji` dibiarkan kosong. Bacaan Kanji (onyomi/kunyomi) tetap romaji seperti di PDF.

### Bunpou (BUNPO_N3_1.pdf)

| Hasil | Validasi |
|---|---|
| **134 poin tata bahasa**, **385 contoh** (382 benar + 3 contoh salah bertanda ❌), 36 hari | 36 label "HARI KE n" terbaca dan berurutan 1–36; satu halaman bisa memuat >1 poin (pita judul ganda), dan sub-bagian "例" / "Contoh lain" / "もっと！" digabung ke poin sebelumnya |

Tiap contoh menyimpan kalimat, furigana, terjemahan Indonesia, parafrase (＝…), dan rentang bagian tata bahasa yang disorot (warna hijau/pink di PDF).

**Perlu diperiksa (14 poin `needs_review`)**: sebagian besar karena beberapa contoh tidak memiliki bagian yang disorot di PDF (mis. kata penghubung ですから, ところが, ところで, それとも, というのは) sehingga tidak dibuatkan soal "lengkapi kalimat", serta 4 contoh tanpa terjemahan (hal. 34, 52, 67, 122).
**Tidak diekstrak:** kotak samping "例" berisi pasangan ✅/❌ (mis. hal. 17), serta daftar kata pendek di blok "もっと！" hanya terambil sebagai contoh biasa.
**Kemungkinan salah ketik di sumber:** hal. 8, parafrase 買っておかないと**く**いけない (ada "く" berlebih dalam teks PDF).
