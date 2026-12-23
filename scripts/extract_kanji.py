#!/usr/bin/env python3
"""Ekstrak KANJI_N3_1.pdf -> data/kanji.json (berbasis posisi + ukuran font).
Pemakaian: python3 scripts/extract_kanji.py /path/KANJI_N3_1.pdf data/kanji.json
"""
import sys, re, json, unicodedata, collections
import pdfplumber
sys.path.insert(0, __file__.rsplit('/', 1)[0])

PDF, OUT = sys.argv[1], sys.argv[2]
S_KANJI, S_MEAN, S_READ, S_RUBY, S_WORD, S_WMEAN = 57.6, 16.2, (12.8, 13.6), 6.7, 15.6, 10.0
near = lambda a, b: abs(a - b) < 0.6

from pdfutil import EXTRA_MAP, norm, is_kanji, clean_meaning, build_reading  # noqa

def parse_page(page, pno):
    ws = [dict(w, text=norm(w['text'])) for w in
          page.extract_words(extra_attrs=['size', 'fontname'], keep_blank_chars=False, return_chars=True)]
    heads = sorted([w for w in ws if near(w['size'], S_KANJI)], key=lambda w: w['x0'])
    cols = collections.defaultdict(list)
    for w in ws:
        cols[int((w['x0'] - 8) // 95)].append(w)
    res = []
    for h in heads:
        c = cols[int((h['x0'] - 8) // 95)]
        H = h['top']
        # Baris arti: berdasarkan posisi (ukuran font mengecil untuk arti panjang, mis. 14.9)
        meaning = clean_meaning([w['text'] for w in sorted(c, key=lambda w: (round(w['top']), w['x0']))
                                 if H + 35 < w['top'] < H + 66 and w['size'] > 8])
        read = sorted([w for w in c if H + 66 < w['top'] < H + 125 and 11.5 <= w['size'] <= 14.2],
                      key=lambda w: (round(w['top']), w['x0']))
        on, kun, last_line = [], [], None
        for w in read:
            if w['text'] in ('-', '–'): continue
            (kun if 'Italic' in w['fontname'] else on).append(w['text'])
        onyomi = re.sub(r'\s+,', ',', ' '.join(on)).strip() or None
        kunyomi = ', '.join(t.rstrip(',') for t in kun) if kun else None
        # kosakata
        body = [w for w in c if w['top'] > 425 and w['top'] > heads[0]['top'] + 100]
        # token "kata" = bukan italic (arti), ukuran > 9, bukan ruby; gabungkan token sebaris yang berdempetan
        toks = sorted([w for w in body if 'Italic' not in w['fontname'] and w['size'] > 9],
                      key=lambda w: (round(w['top']), w['x0']))
        ARROWS = set('↔↕⇔⇕⟷⇄')
        arrows = [w for w in toks if w['text'] in ARROWS]
        toks = [w for w in toks if w['text'] not in ARROWS]
        rub = [w for w in body if w['size'] < 8]
        wm = [w for w in body if 'Italic' in w['fontname'] and w['size'] > 8]
        # 1) kelompokkan token ke baris (selisih top < 5), 2) dalam baris urutkan by x lalu pecah bila jarak > 8
        rows = []
        for w in sorted(toks, key=lambda w: w['top']):
            if rows and abs(w['top'] - rows[-1][0]['top']) < 5: rows[-1].append(w)
            else: rows.append([w])
        lines = []
        for row in rows:
            for w in sorted(row, key=lambda w: w['x0']):
                if lines and abs(w['top'] - lines[-1]['top']) < 5 and w['x0'] - lines[-1]['x1'] < 8 and lines[-1]['row'] is row:
                    L = lines[-1]; L['x1'] = max(L['x1'], w['x1']); L['toks'].append(w)
                else:
                    lines.append({'top': w['top'], 'x1': w['x1'], 'toks': [w], 'row': row})
        lines.sort(key=lambda L: L['top'])
        examples = []
        for i, L in enumerate(lines):
            chars = sorted([(norm(ch['text']), ch['x0'], ch['x1']) for w in L['toks'] for ch in w['chars']], key=lambda c: c[1])
            text = ''.join(c[0] for c in chars)
            prev_top = lines[i - 1]['top'] if i else 0
            nxt = lines[i + 1]['top'] if i + 1 < len(lines) else 1e9
            r = [x for x in rub if L['top'] - 20 < x['top'] < L['top'] and x['top'] > prev_top + 12]
            m = [x for x in wm if L['top'] < x['top'] < nxt - 12]
            m = clean_meaning([x['text'] for x in sorted(m, key=lambda x: (round(x['top']), x['x0']))])
            rd = build_reading(chars, r)
            examples.append({'word': text, 'reading': rd, 'meaning': m, **({'warn': True} if build_reading.warn else {})})
        for ar in arrows:                       # lawan kata: entri tepat di atas & di bawah panah
            above = [e for e in lines if e['top'] < ar['top']]
            below = [e for e in lines if e['top'] > ar['top']]
            if above and below:
                ia, ib = lines.index(above[-1]), lines.index(below[0])
                examples[ib]['antonym_of'] = examples[ia]['word']
        res.append({'character': h['text'], 'meaning_id': meaning, 'onyomi': onyomi, 'kunyomi': kunyomi,
                    'examples': examples, 'source_page': pno})
    return res

with pdfplumber.open(PDF) as pdf:
    def half(pg, left):
        x0, t, x1, b = pg.bbox
        mid = 300
        return (pg.crop((x0, t, mid, b)) if left else pg.crop((mid, t, x1, b))).extract_text() or ''
    # TOC dua kolom: baca kolom kiri (hari 1-14) lalu kanan (hari 15-28) per halaman
    toc = norm('\n'.join(half(pdf.pages[i], lf) for i in (1, 2) for lf in (True, False)))
    days = {}
    parts = re.split(r'HARI-(\d+)', toc)          # [pre, num, teks, num, teks, ...]
    for num, seg in zip(parts[1::2], parts[2::2]):
        days[int(num)] = [c for c in seg.split() if re.fullmatch(r'[\u4e00-\u9fff\u3400-\u4dbf々]', c)]
    allk, day, label_pages = [], 0, []
    for i in range(3, len(pdf.pages)):
        pg = pdf.pages[i]
        if any(im['width'] < 140 and im['height'] < 60 for im in pg.images):   # gambar label "HARI KE-N"
            day += 1; label_pages.append(i + 1)
        for k in parse_page(pg, i + 1):
            k['source_day'] = day; allk.append(k)
    assert day == 42, f'label hari ditemukan {day}, seharusnya 42'

# ---- Penentuan hari dari label di halaman; daftar isi hanya pembanding
by_day = collections.defaultdict(list)
for k in allk: by_day[k['source_day']].append(k)
toc_diff = {}
for d in range(1, 43):
    pg_chars = [k['character'] for k in by_day[d]]
    if pg_chars != days.get(d, []):
        toc_diff[d] = (days.get(d, []), pg_chars)
    for pos, k in enumerate(by_day[d]):
        k['position'] = pos
        notes = []
        if d in toc_diff and k['character'] not in days.get(d, []):
            notes.append('karakter tidak ada/berbeda di daftar isi PDF')
        if any(e.get('warn') for e in k['examples']): notes.append('furigana mungkin memuat okurigana ganda (cek bacaan)')
        if not k['meaning_id']: notes.append('arti kosong')
        if not k['onyomi'] and not k['kunyomi']: notes.append('bacaan kosong')
        if not k['examples']: notes.append('tanpa kosakata contoh')
        if any(not e['meaning'] for e in k['examples']): notes.append('ada contoh tanpa arti')
        k['needs_review'] = bool(notes); k['review_note'] = '; '.join(notes) or None
print('selisih halaman vs daftar isi (hari: toc -> halaman):')
for d, (a_, b_) in toc_diff.items(): print(f'  hari {d}: {"".join(a_)} -> {"".join(b_)}')
idx = len(allk)
print(f'kanji di halaman: {len(allk)} | di daftar isi: {sum(len(v) for v in days.values())}')
dups = [c for c, n in collections.Counter(k['character'] for k in allk).items() if n > 1]
print('duplikat:', dups)
print('needs_review:', sum(k['needs_review'] for k in allk))
json.dump(allk, open(OUT, 'w'), ensure_ascii=False, indent=1)
