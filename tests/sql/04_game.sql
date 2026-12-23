insert into auth.users(id,email) values ('00000000-0000-0000-0000-0000000000a1','a@x.id'),('00000000-0000-0000-0000-0000000000b1','s@x.id');
update public.profiles set role='admin' where email='a@x.id';
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000a1',false);
set role authenticated;
select public.admin_publish_day((select id from study_days where day_number=1),true) ->> 'published_days';
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000b1',false);
\echo '--- murid lihat grammar hari 1 (harus 3 poin):'
select count(*) from grammar;
create temp table g as select id from grammar order by source_order limit 1;
\echo '--- 1 benar, kunci sah -> xp 3:'
select public.submit_game_answer((select id from g), (select id::text from g)||':0:sentence_order', true, 'sentence_order');
\echo '--- 2 ulang kunci sama hari sama -> xp 0:'
select public.submit_game_answer((select id from g), (select id::text from g)||':0:sentence_order', true, 'sentence_order');
\echo '--- 3 kunci acak (farming) -> ERROR:'
select public.submit_game_answer((select id from g), (select id::text from g)||':0:xyz', true, 'sentence_order');
\echo '--- 4 indeks contoh di luar jangkauan -> ERROR:'
select public.submit_game_answer((select id from g), (select id::text from g)||':99:sentence_order', true, 'sentence_order');
\echo '--- 5 grammar_id lain di kunci -> ERROR:'
select public.submit_game_answer((select id from g), gen_random_uuid()::text||':0:sentence_order', true, 'sentence_order');
\echo '--- 6 salah -> SRS reset (due <11 menit, lapses 1):'
select public.submit_game_answer((select id from g), (select id::text from g)||':1:fill_blank', false, 'fill_blank');
select last_result, lapses, (due_at-now())<interval '11 minutes' due_soon from daily_reviews;
\echo '--- 7 benar lagi dalam 6 jam: SRS TIDAK maju (repetitions tetap 0):'
select public.submit_game_answer((select id from g), (select id::text from g)||':2:pattern_choice', true, 'pattern_choice');
select repetitions, interval_days from daily_reviews;
\echo '--- 8 xp murid:'
select xp_total from profiles where email='s@x.id';
\echo '--- 9 materi draft (grammar hari 2) ditolak:'
reset role;
select id into temp d2 from grammar where source_day=2 limit 1;
select id::text as gid from d2 \gset
set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000b1',false);
select public.submit_game_answer(:'gid'::uuid, :'gid'||':0:sentence_order', true, 'sentence_order');
