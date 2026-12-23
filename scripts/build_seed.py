#!/usr/bin/env python3
"""data/kanji.json + data/kotoba.json -> supabase/seed/003-006_*.sql
Semua materi masuk sebagai 'draft'; admin memeriksa lalu mempublikasikan per hari."""
import json, sys, math
root = sys.argv[1] if len(sys.argv) > 1 else '.'
kanji = json.load(open(f'{root}/data/kanji.json'))
kotoba = json.load(open(f'{root}/data/kotoba.json'))
bunpou = json.load(open(f'{root}/data/bunpou.json'))
PLAN = '6e330000-0000-4000-8000-000000000001'
DAYS_PER_WEEK = 6                       # disetujui: 6 hari per minggu

for i, k in enumerate(kanji): k['source_order'] = i
for i, v in enumerate(kotoba): v['source_order'] = i
for i, g in enumerate(bunpou): g['source_order'] = i
for g in bunpou:                      # kolom DB: pattern/title/explanation_id/formation/examples
    g['pattern'] = g['title']; g['note'] = g['title_note']; g['explanation_id'] = '\n'.join(g['explanation']) or None
for k in kanji:
    for e in k['examples']: e.pop('warn', None)

def lit(obj):
    s = json.dumps(obj, ensure_ascii=False)
    assert '$j$' not in s
    return f"$j${s}$j$"

max_day = max(max(k['source_day'] for k in kanji), max(v['source_day'] for v in kotoba), max(g['source_day'] for g in bunpou))
weeks = math.ceil(max_day / DAYS_PER_WEEK)
parts = {}
sql = [f"""-- DIHASILKAN scripts/build_seed.py — jangan edit manual.
-- {len(kanji)} kanji, {len(kotoba)} kosakata/frasa, {len(bunpou)} poin bunpou, {max_day} hari, {weeks} minggu. Semua 'draft'.
begin;
insert into public.study_plans(id, name, description, status)
values ('{PLAN}', 'N3 GOUKAKU', 'Kanji 42 hari, Kotoba 36 hari, Bunpou 36 hari. Pengelompokan minggu (6 hari) ditetapkan admin.', 'draft')
on conflict (id) do nothing;

insert into public.study_weeks(plan_id, week_number, title)
select '{PLAN}', w, 'Minggu ' || w from generate_series(1, {weeks}) w
on conflict (plan_id, week_number) do nothing;

insert into public.study_days(plan_id, week_id, day_number, day_in_week, day_type, title, status)
select '{PLAN}', sw.id, d, ((d - 1) % {DAYS_PER_WEEK}) + 1, 'lesson', 'Hari ' || d, 'draft'
from generate_series(1, {max_day}) d
join public.study_weeks sw on sw.plan_id = '{PLAN}' and sw.week_number = ((d - 1) / {DAYS_PER_WEEK}) + 1
on conflict (plan_id, day_number) do nothing;
"""]

sql.append(f"""
insert into public.kanji(character, meaning_id, onyomi, kunyomi, examples, source_day, source_page, source_order, needs_review, review_note, status)
select character, meaning_id, onyomi, kunyomi, coalesce(examples,'[]'::jsonb), source_day, source_page, source_order, coalesce(needs_review,false), review_note, 'draft'
from jsonb_to_recordset({lit(kanji)}::jsonb)
  as x(character text, meaning_id text, onyomi text, kunyomi text, examples jsonb, source_day int, source_page int, source_order int, needs_review bool, review_note text)
on conflict (character) do nothing;
""")
sql.append(f"""
insert into public.vocabulary(kanji_form, reading_hiragana, meaning_id, category, is_phrase, related_form, source_day, source_page, source_order, needs_review, review_note, status)
select kanji_form, reading_hiragana, meaning_id, category, coalesce(is_phrase,false), related_form, source_day, source_page, source_order, coalesce(needs_review,false), review_note, 'draft'
from jsonb_to_recordset({lit(kotoba)}::jsonb)
  as x(kanji_form text, reading_hiragana text, meaning_id text, category text, is_phrase bool, related_form text, source_day int, source_page int, source_order int, needs_review bool, review_note text)
on conflict (coalesce(kanji_form,''), reading_hiragana, meaning_id) do nothing;

insert into public.grammar(pattern, title, explanation_id, formation, examples, source, source_day, source_page, source_order, needs_review, review_note, status)
select pattern, note, explanation_id, formation, coalesce(examples,'[]'::jsonb), 'main', source_day, source_page, source_order, coalesce(needs_review,false), review_note, 'draft'
from jsonb_to_recordset({lit(bunpou)}::jsonb)
  as x(pattern text, note text, explanation_id text, formation text, examples jsonb, source_day int, source_page int, source_order int, needs_review bool, review_note text)
on conflict (source, source_order) do nothing;

insert into public.study_day_grammar(study_day_id, grammar_id, position)
select sd.id, g.id, g.source_order from public.grammar g
join public.study_days sd on sd.plan_id = '{PLAN}' and sd.day_number = g.source_day
where g.source = 'main'
on conflict do nothing;

insert into public.study_day_kanji(study_day_id, kanji_id, position)
select sd.id, k.id, k.source_order from public.kanji k
join public.study_days sd on sd.plan_id = '{PLAN}' and sd.day_number = k.source_day
on conflict do nothing;

insert into public.study_day_vocabulary(study_day_id, vocabulary_id, position)
select sd.id, v.id, v.source_order from public.vocabulary v
join public.study_days sd on sd.plan_id = '{PLAN}' and sd.day_number = v.source_day
on conflict do nothing;

commit;
""")

# ---- pecah: struktur | kanji | kotoba | bunpou (jalankan berurutan; tiap berkas idempoten & transaksional)
whole = ''.join(sql)
def between(a, b=None):
    i = whole.index(a); j = whole.index(b) if b else len(whole)
    return whole[i:j]
head = whole[:whole.index('insert into public.kanji(')]
k_sql = between('insert into public.kanji(', 'insert into public.vocabulary(')
v_sql = between('insert into public.vocabulary(', 'insert into public.grammar(')
g_sql = between('insert into public.grammar(', 'insert into public.study_day_kanji(')
link_k = between('insert into public.study_day_kanji(', 'insert into public.study_day_vocabulary(')
link_v = between('insert into public.study_day_vocabulary(', 'commit;')
import os
os.makedirs(f'{root}/supabase/seed', exist_ok=True)
for old in os.listdir(f'{root}/supabase/seed'):
    if old.endswith('.sql'): os.remove(f'{root}/supabase/seed/{old}')
hdr = lambda t: f"-- DIHASILKAN scripts/build_seed.py — jangan edit manual. {t}\nbegin;\n"
files = {
  '003_seed_structure.sql': head.replace('begin;', 'begin;', 1) + 'commit;\n',
  '004_seed_kanji.sql': hdr('Kanji (336)') + k_sql + link_k + 'commit;\n',
  '005_seed_kotoba.sql': hdr('Kotoba (1.074)') + v_sql + link_v + 'commit;\n',
  '006_seed_bunpou.sql': hdr('Bunpou (134 poin)') + g_sql + 'commit;\n',
}
for name, body in files.items():
    open(f'{root}/supabase/seed/{name}', 'w').write(body)
    print(name, len(body) // 1024, 'KB')
