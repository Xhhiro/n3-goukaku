#!/usr/bin/env python3
"""Ekstrak KOTOBA_N3.pdf -> data/kotoba.json
Pemakaian: python3 scripts/extract_kotoba.py /path/KOTOBA_N3.pdf data/kotoba.json
Pola: baris berisi kelompok JP (CJK tebal) diikuti kelompok arti (Roboto Condensed).
 - JP + arti          -> entri kosakata / frasa
 - JP + arti italic tanpa ':'  atau JP saja -> judul kategori (diterapkan ke entri berikutnya)
"""
import sys, re, json, collections
import pdfplumber
sys.path.insert(0, __file__.rsplit('/', 1)[0])
from pdfutil import norm, is_kanji, build_reading, clean_meaning

PDF, OUT = sys.argv[1], sys.argv[2]

def kind(w):
    f, sz = w['fontname'], w['size']
    if 'CJK' in f and sz < 20: return 'ruby'
    if 'CJK' in f and sz >= 25: return 'jp'
    if 'Condensed-Bold' in f and sz >= 25 and re.fullmatch(r'[()（）=＝]+', w['text']): return 'jp'      # kurung/"=" bagian dari JP
    if 'Condensed' in f and 'Bold' not in f and 20 <= sz <= 37: return 'mean'
    return 'other'

def cy(w): return w['top'] + w['size'] / 2

def parse_page(page, pno):
    ws = [dict(w, text=norm(w['text'])) for w in
          page.extract_words(extra_attrs=['size', 'fontname', 'upright'], return_chars=True, keep_blank_chars=False)]
    ws = [w for w in ws if w['upright'] and w['size'] < 42]          # buang judul miring/rotasi
    toks = [dict(w, k=kind(w)) for w in ws]
    toks = [t for t in toks if t['k'] != 'other' and not t['text'].startswith('覚えましょう')]
    # token JP "hantu" (tersembunyi di PDF, tidak tampil): bertumpuk horizontal dengan teks arti pada baris yang sama
    means = [t for t in toks if t['k'] == 'mean']
    def ghost(t):
        return t['k'] == 'jp' and any(abs(m['top'] - t['top']) < 20 and min(m['x1'], t['x1']) - max(m['x0'], t['x0']) > 0.3 * (t['x1'] - t['x0']) for m in means)
    ghosts = [t for t in toks if ghost(t)]
    toks = [t for t in toks if not ghost(t)]
    def ov(a, b): return min(a['x1'], b['x1']) - max(a['x0'], b['x0']) > 0.2 * min(a['x1'] - a['x0'], b['x1'] - b['x0'])
    means = [t for t in toks if t['k'] == 'mean']
    sus = [cy(g) for g in ghosts]                                    # baris yang mencurigakan (teks tersembunyi/tumpang tindih)
    for i_, a in enumerate(means):
        for b in means[i_ + 1:]:
            if abs(a['top'] - b['top']) < 6 and ov(a, b): sus.append(cy(a)); break
    main = sorted([t for t in toks if t['k'] in ('jp', 'mean')], key=cy)
    jps = sorted(t['size'] for t in main if t['k'] == 'jp')
    sc = (jps[len(jps) // 2] if jps else 40.3) / 40.3          # skala ukuran halaman
    rubies = [t for t in toks if t['k'] == 'ruby']
    rows = []
    for t in main:
        if rows and abs(cy(t) - rows[-1]['cy']) < 28 * sc: rows[-1]['t'].append(t)
        else: rows.append({'cy': cy(t), 't': [t]})
    out, items = [], []
    for r in rows:
        r_sus = any(abs(r['cy'] - c) < 25 * sc for c in sus)
        ts = sorted(r['t'], key=lambda t: t['x0'])
        groups = []                                       # kelompok berurutan dengan jenis sama
        row_has_jp = any(t['k'] == 'jp' for t in ts)
        for t in ts:
            if t['text'] == ':' and t['k'] == 'mean': 
                if groups and groups[-1]['k'] == 'mean': continue
                groups.append({'k': 'colon', 't': []}); continue
            if t['k'] == 'jp' and t['text'][:1] in '(（＝=' : lim = 90 * sc          # "(=別の形)" menempel ke kata induk
            elif t['k'] == 'jp': lim = 25 * sc
            else: lim = (60 if row_has_jp else 28) * sc
            if groups and groups[-1]['k'] == t['k'] and t['x0'] - groups[-1]['x1'] < lim:
                groups[-1]['t'].append(t); groups[-1]['x1'] = t['x1']
            else:
                groups.append({'k': t['k'], 't': [t], 'x0': t['x0'], 'x1': t['x1']})
        # jadikan 'colon' penanda untuk kelompok arti berikutnya
        flat, colon = [], False
        for g in groups:
            if g['k'] == 'colon': colon = True; continue
            g['colon'] = colon; colon = False; flat.append(g)
        i = 0
        while i < len(flat):
            g = flat[i]
            if g['k'] == 'jp':
                chars = sorted([(norm(c['text']), c['x0'], c['x1']) for t in g['t'] for c in t['chars']], key=lambda c: c[1])
                jp = ''.join(c[0] for c in chars)
                x0, x1 = chars[0][1], chars[-1][2]
                rb = [x for x in rubies if x0 - 12 <= (x['x0'] + x['x1']) / 2 <= x1 + 12 and g['t'][0]['top'] - 40 * sc < x['top'] < g['t'][0]['top']]
                reading = build_reading(chars, rb); warn = build_reading.warn
                m = None
                if i + 1 < len(flat) and flat[i + 1]['k'] == 'mean':
                    mg = flat[i + 1]
                    m = {'text': clean_meaning([t['text'] for t in mg['t']]), 'colon': mg['colon'],
                         'italic': all('Italic' in t['fontname'] for t in mg['t'])}
                    i += 1
                related = None
                if m is not None and i + 1 < len(flat) and flat[i + 1]['k'] == 'jp' and (i + 2 >= len(flat) or flat[i + 2]['k'] != 'mean'):
                    rg = flat[i + 1]
                    rch = sorted([(norm(c['text']), c['x0'], c['x1']) for t in rg['t'] for c in t['chars']], key=lambda c: c[1])
                    rtext = ''.join(c[0] for c in rch)
                    related = rtext
                    i += 1
                items.append({'sus': r_sus, 'related': related, 'warn': warn, 'jp': jp, 'reading': reading, 'meaning': m, 'x0': x0, 'x1': x1, 'cy': r['cy'], 'page': pno})
            else:   # arti tanpa JP di barisnya: lanjutan baris sebelumnya
                items.append({'jp': None, 'meaning': {'text': clean_meaning([t['text'] for t in g['t']]), 'colon': False, 'italic': False},
                              'x0': g['x0'], 'x1': g['x1'], 'cy': r['cy'], 'page': pno})
            i += 1
    return items

with pdfplumber.open(PDF) as pdf:
    raw, day, label_pages = [], 0, []
    for i, pg in enumerate(pdf.pages):
        if i == 0: continue
        if any(im['x0'] <= 5 and im['top'] < 0 and im['width'] < 300 and im['height'] < 100 for im in pg.images):
            day += 1; label_pages.append(i + 1)
        for it in parse_page(pg, i + 1):
            it['day'] = day; raw.append(it)

# ---- rakit entri
entries, category, orphans, orphan_list, last_day, jp_only = [], None, 0, [], None, []
for it in raw:
    if it['day'] != last_day: category, last_day = None, it['day']       # kategori tidak melewati batas hari
    m = it['meaning']
    if it['jp'] is None:                           # lanjutan arti, atau label gambar (JP di atas, arti di bawahnya)
        xc = (it['x0'] + it['x1']) / 2
        cand = [j for j in jp_only if j['page'] == it['page'] and not j['used'] and 10 < it['cy'] - j['cy'] < 110
                and abs(xc - (j['x0'] + j['x1']) / 2) < 220]
        if cand:
            j = min(cand, key=lambda j: abs(xc - (j['x0'] + j['x1']) / 2) + 2 * (it['cy'] - j['cy']))
            j['used'] = True
            entries.append({'source_day': j['day'], 'source_page': j['page'], 'category': (category['name'] if category else None),
                            'kanji_form': j['jp'] if any(is_kanji(c) for c in j['jp']) else None,
                            'reading_hiragana': j['reading'], 'meaning_id': m['text'], 'is_phrase': False, 'related_form': None,
                            '_x': j['x0'], '_cy': it['cy'], '_warn': j.get('warn'), '_sus': j.get('sus')})
            continue
        prev = next((e for e in reversed(entries) if e['source_page'] == it['page'] and abs(e['_x'] - it['x0']) < 400 and 0 < it['cy'] - e['_cy'] < 130), None)
        if prev:
            prev['meaning_id'] = (prev['meaning_id'] + ' ' + m['text']).strip()
        else:
            orphans += 1; orphan_list.append((it['page'], m['text']))
        continue
    if m is None:                       # JP saja: bisa judul ("犬が_____") atau label gambar; dipasangkan bila ada arti di bawahnya
        jp_only.append(dict(it, used=False)); continue
    if m['italic'] and not m['colon']:  # judul topik: JP + terjemahan italic (mis. キッチン・台所 / dapur)
        category = {'name': it['jp'], 'note': m['text']}
        continue
    entries.append({'source_day': it['day'], 'source_page': it['page'], 'category': (category['name'] if category else None),
                    'kanji_form': it['jp'] if any(is_kanji(c) for c in it['jp']) else None,
                    'reading_hiragana': it['reading'], 'meaning_id': m['text'],
                    'is_phrase': not m['colon'], 'related_form': it.get('related'), '_x': it['x0'], '_cy': it['cy'], '_warn': it.get('warn'), '_sus': it.get('sus')})

seen, uniq, dup = {}, [], 0
for e in entries:
    notes = []
    if not e['meaning_id']: notes.append('arti kosong')
    if e['kanji_form'] and e['reading_hiragana'] == e['kanji_form']: notes.append('bacaan hiragana tidak terbaca (tidak ada furigana)')
    if re.search(r'[A-Za-z]', e['reading_hiragana'] or ''): notes.append('bacaan memuat huruf latin')
    if e.pop('_sus', False): notes.append('teks tumpang tindih/tersembunyi di PDF pada baris ini (cek arti)')
    if e.pop('_warn', False): notes.append('furigana mungkin memuat okurigana ganda (cek bacaan)')
    e['needs_review'] = bool(notes); e['review_note'] = '; '.join(notes) or None
    key = (e['kanji_form'] or '', e['reading_hiragana'], e['meaning_id'])
    if key in seen: dup += 1; continue
    seen[key] = 1; e.pop('_x'); e.pop('_cy'); uniq.append(e)
cnt = collections.Counter(e['source_day'] for e in uniq)
print(f'label hari: {day} | entri: {len(uniq)} | duplikat dibuang: {dup} | arti yatim: {orphans} | needs_review: {sum(e["needs_review"] for e in uniq)}')
json.dump([{'page': a, 'meaning': b} for a, b in orphan_list], open(OUT.replace('.json', '_yatim.json'), 'w'), ensure_ascii=False, indent=1)
print('yatim (disimpan di *_yatim.json):', len(orphan_list))
print('per hari:', dict(sorted(cnt.items())))
json.dump(uniq, open(OUT, 'w'), ensure_ascii=False, indent=1)
