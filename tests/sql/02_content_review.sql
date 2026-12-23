\set ON_ERROR_STOP off
insert into auth.users(id,email,raw_user_meta_data) values
 ('00000000-0000-0000-0000-0000000000a1','admin@x.id','{"full_name":"Admin"}'),
 ('00000000-0000-0000-0000-0000000000b1','s1@x.id','{"full_name":"Siti"}');
update public.profiles set role='admin' where email='admin@x.id';
set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000b1',false);
\echo '--- 1. murid sebelum publikasi lihat materi (harus 0 kanji, 0 hari):'
select (select count(*) from kanji) k,(select count(*) from study_days) d;
\echo '--- 2. murid coba publikasi (harus ERROR Hanya admin):'
select public.admin_publish_day((select id from study_days where day_number=1),true);
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000a1',false);
\echo '--- 3. admin publikasi hari 1 (published_days=1):'
select public.admin_publish_day((select id from study_days where day_number=1),true);
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000b1',false);
\echo '--- 4. murid kini lihat: hari=1, kanji hari 1 = 8, kosakata = 37:'
select (select count(*) from study_days) d,(select count(*) from kanji) k,(select count(*) from vocabulary) v,
  (select count(*) from study_day_kanji) dk,(select count(*) from study_day_vocabulary) dv;
\echo '--- 5. murid tulis daily_reviews langsung (harus ERROR RLS):'
insert into daily_reviews(user_id,item_type,item_id) select '00000000-0000-0000-0000-0000000000b1','kanji',id from kanji limit 1;
\echo '--- 6. murid set completed_at langsung (harus ERROR RLS):'
insert into student_progress(user_id,study_day_id,completed_at) select '00000000-0000-0000-0000-0000000000b1',id,now() from study_days limit 1;
\echo '--- 7. submit_review BENAR 3x berturut-turut: interval 1 -> 3 -> ~8 (3*2.55), xp pertama 5:'
create temp table kk as select id from kanji limit 1;
select public.submit_review('kanji',(select id from kk),true,'flashcard',(select id from study_days where day_number=1));
update public.daily_reviews set due_at=now() where user_id='00000000-0000-0000-0000-0000000000b1';  -- (harus ERROR: RLS tolak update)
select interval_days, repetitions, round(ease_factor,2) from daily_reviews;
\echo '--- 8. submit_review SALAH: reset, due ~10 menit, lapses=1:'
select public.submit_review('kanji',(select id from kk),false);
select interval_days, repetitions, lapses, last_result, (due_at - now()) < interval '11 minutes' as due_soon from daily_reviews;
\echo '--- 10. complete_day_part: kanji lalu kotoba -> hari selesai setelah KEDUANYA:'
select public.complete_day_part((select id from study_days where day_number=1),'kanji');
select public.complete_day_part((select id from study_days where day_number=1),'kotoba');
select kanji_done,kotoba_done,completed_at is not null as done from student_progress;
\echo '--- 11. XP total & streak murid:'
select xp_total, level, current_streak from profiles where id='00000000-0000-0000-0000-0000000000b1';
