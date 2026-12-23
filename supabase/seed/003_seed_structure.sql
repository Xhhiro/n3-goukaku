-- DIHASILKAN scripts/build_seed.py — jangan edit manual.
-- 336 kanji, 1074 kosakata/frasa, 134 poin bunpou, 42 hari, 7 minggu. Semua 'draft'.
begin;
insert into public.study_plans(id, name, description, status)
values ('6e330000-0000-4000-8000-000000000001', 'N3 GOUKAKU', 'Kanji 42 hari, Kotoba 36 hari, Bunpou 36 hari. Pengelompokan minggu (6 hari) ditetapkan admin.', 'draft')
on conflict (id) do nothing;

insert into public.study_weeks(plan_id, week_number, title)
select '6e330000-0000-4000-8000-000000000001', w, 'Minggu ' || w from generate_series(1, 7) w
on conflict (plan_id, week_number) do nothing;

insert into public.study_days(plan_id, week_id, day_number, day_in_week, day_type, title, status)
select '6e330000-0000-4000-8000-000000000001', sw.id, d, ((d - 1) % 6) + 1, 'lesson', 'Hari ' || d, 'draft'
from generate_series(1, 42) d
join public.study_weeks sw on sw.plan_id = '6e330000-0000-4000-8000-000000000001' and sw.week_number = ((d - 1) / 6) + 1
on conflict (plan_id, day_number) do nothing;

commit;
