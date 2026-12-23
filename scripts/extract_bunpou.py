#!/usr/bin/env python3
"""Ekstrak BUNPO_N3_1.pdf -> data/bunpou.json  (satu slide = satu poin tata bahasa)
Pemakaian: python3 scripts/extract_bunpou.py /path/BUNPO_N3_1.pdf data/bunpou.json
Penanda tata letak: pita merah = judul, kotak hijau = pola (文型), ✅ = butir penjelasan,
teks 43.7pt = kalimat contoh, italic kecil = terjemahan, cyan = parafrase (＝...), hijau/pink = bagian tata bahasa.
"""
import sys, re, json, collections
import pdfplumber
sys.path.insert(0, __file__.rsplit('/', 1)[0])
from pdfutil import norm, is_kanji, build_reading, clean_meaning

PDF, OUT = sys.argv[1], sys.argv[2]
RED, GREENBOX = (0.7765, 0.1882, 0.1725), (0.0392, 0.6235, 0.3451)
CYAN, HL = (0.0, 0.965, 0.937), [(0.486, 1.0, 0.259), (1.0, 0.671, 0.937)]
close = lambda a, b: a is not None and isinstance(a, (tuple, list)) and len(a) == 3 and all(abs(x - y) < 0.02 for x, y in zip(a, b))
S_JP = 43.7

def lines_of(chars, tol=14):
    """kelompokkan karakter menjadi baris berdasarkan 'top'."""
    out = []
    for c in sorted(chars, key=lambda c: (c['top'], c['x0'])):
        if out and abs(c['top'] - out[-1]['top']) < tol: out[-1]['c'].append(c)
        else: out.append({'top': c['top'], 'c': [c]})
    for l in out: l['c'].sort(key=lambda c: c['x0'])
    return out

def text_of(cs):
    """gabungkan karakter; sisipkan spasi bila ada celah antar kata (teks Latin)."""
    s, prev = '', None
    for c in cs:
        if prev is not None and c['x0'] - prev['x1'] > 0.12 * c['size'] and not (ord(c['text']) > 0x2e80 or ord(prev['text']) > 0x2e80): s += ' '
        s += norm(c['text']); prev = c
    return re.sub(r'\s+', ' ', s).strip()

def day_of(page):
    ws = page.extract_words(extra_attrs=['size'])
    for w in ws:
        if w['text'] == 'KE' and w['size'] > 40:
            nums = [x for x in ws if x['text'].isdigit() and x['size'] > 40 and abs(x['top'] - w['top']) < 25 and x['x0'] > w['x1'] - 5]
            if nums: return int(''.join(x['text'] for x in sorted(nums, key=lambda x: x['x0'])))
    return None

def ribbons_of(page):
    return sorted([r for r in page.rects if close(r['non_stroking_color'], RED) and r['width'] < 1200 and 40 < r['height'] < 120 and r['x0'] < 10], key=lambda r: r['top'])

def parse_region(page, pno, y0, y1, ribbon):
    """Satu wilayah vertikal halaman: dimulai pada satu pita judul (atau lanjutan tanpa pita)."""
    cs = [c for c in page.chars if c['upright'] and c['text'].strip() and y0 <= c['top'] < y1]
    box = next((r for r in page.rects if close(r['non_stroking_color'], GREENBOX) and y0 <= r['top'] < y1), None)
    rb = ribbon['bottom'] if ribbon else y0
    below = [c for c in cs if c['top'] > rb and 36 <= c['size'] <= 46 and not (ribbon and ribbon['top'] - 6 <= c['top'] + c['size'] / 2 - 10 <= ribbon['bottom'] + 6)]
    cnt = collections.Counter(round(c['size'], 1) for c in below)
    big = [sz for sz, n in cnt.items() if n >= 6]
    sj = max(big) if big else (cnt.most_common(1)[0][0] if cnt else S_JP)    # ukuran kalimat BENAR (terbesar); baris lebih kecil = contoh salah (❌)
    box_beside_title = bool(box and ribbon and box['top'] < rb - 10)   # kotak pola di samping judul (mis. hal. 3)
    jp = [c for c in below if c['size'] <= sj + 0.6]
    if box and not box_beside_title: jp = [c for c in jp if c['top'] > box['bottom'] - 6]   # "※ ..." di samping kotak bukan contoh
    if not jp and not ribbon: return None

    # label kecil "文型" di pojok kotak pola: buang dari teks mana pun
    def is_label(c):
        return box and c['text'] in '⽂文型' and c['size'] < 32 and box['x0'] - 70 <= c['x0'] <= box['x0'] + 80 and box['top'] - 50 <= c['top'] <= box['top'] + 25
    cs = [c for c in cs if not is_label(c)]
    in_box = (lambda c: box and box['x0'] - 3 <= c['x0'] <= box['x1'] + 3 and box['top'] - 3 <= c['top'] <= box['bottom'] + 3)

    s = {'source_page': pno, 'title': None, 'title_note': None, 'explanation': [], 'formation': None, 'examples': []}

    # --- judul (di dalam pita merah) + catatan arti di sebelahnya
    if ribbon:
        row = [c for c in cs if ribbon['top'] - 6 <= c['top'] + c['size'] / 2 - 10 <= ribbon['bottom'] + 6 and c['size'] > 25 and not in_box(c)]
        inside = [c for c in row if ribbon['x0'] - 5 <= c['x0'] <= ribbon['x1'] + 5]
        outside = [c for c in row if c['x0'] > ribbon['x1'] + 5]
        s['title'] = text_of(sorted(inside, key=lambda c: c['x0'])) or None
        s['title_note'] = text_of(sorted(outside, key=lambda c: c['x0'])) or None
        m = re.match(r'^(.*?)\s*([“"].*)$', s['title'] or '')
        if m: s['title'], s['title_note'] = m.group(1).strip(), (m.group(2).strip() + (' ' + s['title_note'] if s['title_note'] else ''))

    # --- penjelasan: butir ✅ di antara pita dan kotak pola (atau contoh pertama)
    first_jp = min((c['top'] for c in jp), default=y1)
    top1 = box['top'] if (box and not box_beside_title) else first_jp
    exp = [c for c in cs if rb < c['top'] < top1 - 4 and 24 < c['size'] < 36 and not in_box(c)]
    bullets = []
    for ln in lines_of(exp, tol=12):
        mark = any('Twemoji' in c['fontname'] for c in ln['c'])
        txt = text_of([c for c in ln['c'] if 'Twemoji' not in c['fontname']])
        if not txt: continue
        if mark or not bullets: bullets.append(txt)
        else: bullets[-1] += ' ' + txt
    s['explanation'] = bullets

    # --- pola (文型): teks di dalam kotak hijau
    if box:
        bc = [c for c in cs if in_box(c) and c['size'] > 20]
        s['formation'] = ' / '.join(text_of(l['c']) for l in lines_of(bc, tol=12)) or None

    # --- contoh: baris JP (ukuran sj), terjemahan (italic), parafrase (cyan lebih kecil)
    allw = page.extract_words(extra_attrs=['size', 'fontname'])
    rub = [dict(w, text=norm(w['text'])) for w in allw if w['size'] < 20 and 'CJK' in w['fontname'] and first_jp - 60 < w['top'] < y1]
    trans = [c for c in cs if 'Italic' in c['fontname'] and 24 < c['size'] < 33 and c['top'] > first_jp - 5 and not close(c['non_stroking_color'], CYAN)]
    para = [c for c in cs if close(c['non_stroking_color'], CYAN) and 26 < c['size'] < 37 and c['top'] > first_jp - 25]
    ev = []
    for l in lines_of(jp, tol=20):
        if len(l['c']) >= 4: ev.append(('jp', max(c['top'] + c['size'] for c in l['c']) - 28, l['c']))   # JP lebih dulu dari parafrase sebarisnya
    for l in lines_of(trans, tol=14): ev.append(('tr', max(c['top'] + c['size'] for c in l['c']), l['c']))
    for l in lines_of(para, tol=14):  ev.append(('pa', max(c['top'] + c['size'] for c in l['c']), l['c']))
    exs, ex = [], None
    for kind, bottom, line in sorted(ev, key=lambda e: e[1]):
        if kind == 'jp':
            small = sum(c['size'] for c in line) / len(line) < sj - 3
            if ex and not ex['tr'] and not ex['pa'] and bottom - ex['last'] < 75 and ex['small'] == small:   # kalimat membungkus ke baris berikut
                ex['jp'].append(line); ex['last'] = bottom
            else:
                ex = {'jp': [line], 'tr': [], 'pa': [], 'last': bottom, 'small': small}; exs.append(ex)
        elif ex is not None:
            ex['tr' if kind == 'tr' else 'pa'].append(text_of(line))
    final = []
    for ex in exs:
        allc = [c for ln in ex['jp'] for c in sorted(ln, key=lambda c: c['x0'])]
        incorrect = ex['small'] or any('Twemoji' in c['fontname'] and c['text'] in '❌✖✗✘🚫' for c in allc)
        chars = [c for c in allc if 'Twemoji' not in c['fontname']]                  # ikon ❌/⚠/✅ bukan bagian kalimat
        triples = [(norm(c['text']), c['x0'], c['x1']) for c in chars]
        text = re.sub(r'\s+', '', ''.join(t[0] for t in triples))
        triples = [t for t in triples if t[0].strip()]
        one_line = len(ex['jp']) == 1
        rs = []
        for ln in ex['jp']:
            lt = min(c['top'] for c in ln); lx = max(c['x1'] for c in ln)
            rs += [r for r in rub if lt - 38 < r['top'] < lt and r['x0'] < lx + 4]      # furigana milik parafrase (di kanan) dibuang
        reading = build_reading(triples, rs) if one_line else text
        flags = [any(close(c['non_stroking_color'], h) for h in HL) for c in chars if c['text'].strip()]
        hl, i = [], 0
        while i < len(flags):
            if flags[i]:
                j = i
                while j < len(flags) and flags[j]: j += 1
                hl.append([i, j]); i = j
            else: i += 1
        final.append({'jp': text, 'reading': re.sub(r'\s+', '', reading), 'translation_id': ' '.join(ex['tr']).strip() or None,
                      'paraphrase': ' '.join(ex['pa']).strip() or None, 'highlights': hl, 'is_incorrect': incorrect})
    s['examples'] = final
    return s

def pages_regions(page):
    rs = ribbons_of(page)
    H = page.height + 10
    if not rs: return [(0, H, None)]
    out = []
    if rs[0]['top'] > 120:                       # wilayah lanjutan sebelum pita pertama (di bawah label hari bila ada)
        out.append((0, rs[0]['top'] - 5, None))
    for i, r in enumerate(rs):
        out.append((r['top'] - 5, (rs[i + 1]['top'] - 5) if i + 1 < len(rs) else H, r))
    return out

with pdfplumber.open(PDF) as pdf:
    items, day, day_pages, merged = [], 0, [], 0
    for i, pg in enumerate(pdf.pages):
        d = day_of(pg)
        if d is not None:
            day = d; day_pages.append((i + 1, d))
        if day == 0 or 'TERIMA KASIH' in (pg.extract_text() or '').upper()[:40]:
            continue                                                  # sampul/daftar isi dan penutup
        for y0, y1, rib in pages_regions(pg):
            r = parse_region(pg, i + 1, y0, y1, rib)
            if r is None: continue
            t = (r['title'] or '').strip()
            is_sub = t in ('例', '例文') or t.lower().startswith('contoh') or t.startswith('もっと')      # sub-bagian: lanjutan poin sebelumnya
            if t and not is_sub:
                r['source_day'] = day; items.append(r)
            elif items:                                               # lanjutan: tambahkan ke poin sebelumnya
                last = items[-1]
                last['examples'] += r['examples']; last['explanation'] += r['explanation']
                last['formation'] = last['formation'] or r['formation']
                last.setdefault('continued_on_pages', []).append(i + 1); merged += 1

slides = items
for sl in slides:
    notes = []
    if not sl['title']: notes.append('judul tidak terbaca')
    if not sl['examples']: notes.append('tanpa contoh')
    ok = [e for e in sl['examples'] if not e['is_incorrect']]
    if any(not e['translation_id'] for e in ok): notes.append('ada contoh tanpa terjemahan')
    if any(not e['highlights'] for e in ok): notes.append('ada contoh tanpa bagian tata bahasa yang disorot')
    sl['needs_review'] = bool(notes); sl['review_note'] = '; '.join(notes) or None

seq = [d for _, d in day_pages]
print('label hari:', len(day_pages), '| berurutan 1..N:', seq == list(range(1, len(seq) + 1)), '| hari terakhir:', seq[-1] if seq else None)
print('poin tata bahasa:', len(slides), '| wilayah lanjutan digabung:', merged)
print('contoh:', sum(len(s['examples']) for s in slides), '| contoh SALAH (❌):', sum(e['is_incorrect'] for s in slides for e in s['examples']), '| needs_review:', sum(s['needs_review'] for s in slides))
print('per hari:', dict(sorted(collections.Counter(s['source_day'] for s in slides).items())))
json.dump(slides, open(OUT, 'w'), ensure_ascii=False, indent=1)
