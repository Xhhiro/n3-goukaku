"""Fungsi bersama untuk ekstraksi PDF."""
import re, unicodedata, collections

# Radikal CJK yang tidak punya dekomposisi NFKC
EXTRA_MAP = {'⻑': '長', '⻩': '黄', '⻨': '麦', '⻣': '骨', '⻝': '食'}

def norm(t):
    """Radikal Kangxi / CJK compatibility -> kanji biasa. Karakter lain dibiarkan (tanda kurung dll)."""
    out = []
    for ch in t:
        o = ord(ch)
        if o < 32 or 0x7f <= o < 0xa0: continue        # buang karakter kontrol (mis. NUL)
        if ch in EXTRA_MAP:
            ch = EXTRA_MAP[ch]
        elif 0x2E80 <= o <= 0x2FDF or 0xF900 <= o <= 0xFAFF:
            ch = unicodedata.normalize('NFKC', ch)
        out.append(ch)
    return ''.join(out)

def is_kanji(ch):
    o = ord(ch)
    return 0x4E00 <= o <= 0x9FFF or 0x3400 <= o <= 0x4DBF or ch == '々'

def clean_meaning(ws):
    s = ' '.join(ws)
    return re.sub(r'\s+([,;.])', r'\1', s).strip()

def build_reading(chars, rubies):
    build_reading.warn = False
    """chars: [(teks, x0, x1)] terurut. Ruby menggantikan run kanji; okurigana/simbol tetap."""
    word = ''.join(c[0] for c in chars)
    if not rubies or not any(is_kanji(c) for c in word):
        return word
    n = len(chars)
    per_char = collections.defaultdict(list)
    for r in rubies:
        cx = (r['x0'] + r['x1']) / 2
        idx = min((i for i in range(n) if is_kanji(chars[i][0])), key=lambda i: abs((chars[i][1] + chars[i][2]) / 2 - cx))
        per_char[idx].append(r)
    out, i = [], 0
    while i < n:
        if is_kanji(chars[i][0]):
            j = i
            while j < n and is_kanji(chars[j][0]): j += 1
            toks = sorted([r for k in range(i, j) for r in per_char[k]], key=lambda r: r['x0'])
            ruby = ''.join(t['text'] for t in toks)
            # furigana yang ikut memuat okurigana (mis. ruby "わけ" + "ける") -> tandai, jangan dikoreksi diam-diam
            if j < n and len(ruby) >= 2 and chars[j][0] == ruby[-1] and re.fullmatch(r'[\u3040-\u309f]', chars[j][0]):
                build_reading.warn = True
            out.append(ruby); i = j
        else:
            out.append(chars[i][0]); i += 1
    return ''.join(out)

