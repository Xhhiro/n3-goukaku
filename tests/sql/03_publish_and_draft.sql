insert into auth.users(id,email) values ('00000000-0000-0000-0000-0000000000a1','a@x.id'),('00000000-0000-0000-0000-0000000000b1','s@x.id');
update public.profiles set role='admin' where email='a@x.id';
set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000a1',false);
select public.admin_publish_day((select id from study_days where day_number=1),true);
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000b1',false);
\echo '--- junction terlihat murid: kanji 8, kosakata 37 (bukan 336/1076):'
select (select count(*) from study_day_kanji) dk,(select count(*) from study_day_vocabulary) dv,(select count(*) from study_weeks) wk;
\echo '--- review materi draft (harus ERROR):'
select public.submit_review('kanji','eb9d25bd-d473-4594-a5e3-3bb3093510ab',true);
\echo '--- review 3x benar berurutan, interval harus 1 -> 3 -> 8:'
select public.submit_review('kanji',(select id from kanji limit 1),true) ->> 'interval_days';
