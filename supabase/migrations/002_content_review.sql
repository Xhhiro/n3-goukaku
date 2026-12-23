-- =====================================================================
-- 002 — Materi (urutan sumber), review spaced-repetition, publikasi admin
-- =====================================================================

alter table public.kanji      add column if not exists source_order integer;
alter table public.vocabulary add column if not exists source_order integer;
alter table public.grammar    add column if not exists source_order integer;
create unique index if not exists grammar_source_order_uq on public.grammar(source, source_order);
create index if not exists grammar_day_idx on public.grammar(source_day, source_order);
create index if not exists grammar_review_idx on public.grammar(needs_review) where needs_review;
alter table public.vocabulary add column if not exists is_phrase boolean not null default false;
alter table public.vocabulary add column if not exists related_form text;      -- bentuk padanan (penanda » di PDF), mis. 連絡を取る » 連絡が取れる
create index if not exists kanji_day_idx      on public.kanji(source_day, source_order);
create index if not exists vocabulary_day_idx on public.vocabulary(source_day, source_order);
create index if not exists kanji_review_idx      on public.kanji(needs_review) where needs_review;
create index if not exists vocabulary_review_idx on public.vocabulary(needs_review) where needs_review;

-- Progres/review hanya boleh ditulis oleh fungsi server (mencegah murid memalsukan
-- jadwal review atau status "hari selesai"). Murid tetap bisa MEMBACA miliknya.
drop policy if exists student_progress_insert  on public.student_progress;
drop policy if exists student_progress_update  on public.student_progress;
drop policy if exists daily_reviews_insert     on public.daily_reviews;
drop policy if exists daily_reviews_update     on public.daily_reviews;
drop policy if exists daily_reviews_delete     on public.daily_reviews;
drop policy if exists flashcard_reviews_insert on public.flashcard_reviews;

-- ---------------------------------------------------------------------
-- submit_review: satu jawaban flashcard/kuis -> log + jadwal SRS + XP + streak
--   Benar : interval 1 hari -> 3 hari -> interval*ease (ease naik 0.05, maks 3.0)
--   Salah : kembali muncul 10 menit lagi, interval reset, ease turun 0.2 (min 1.3)
-- ---------------------------------------------------------------------
create or replace function public.submit_review(
  p_item_type text, p_item_id uuid, p_remembered boolean,
  p_mode text default 'flashcard', p_study_day_id uuid default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  r public.daily_reviews%rowtype;
  v_interval int; v_ease numeric; v_due timestamptz; v_xp int; v_ok boolean;
begin
  if v_uid is null then raise exception 'Tidak terautentikasi'; end if;
  if p_item_type not in ('kanji','vocabulary','grammar') then raise exception 'item_type tidak valid'; end if;

  v_ok := case p_item_type
    when 'kanji'      then exists (select 1 from public.kanji      where id = p_item_id and status = 'published')
    when 'vocabulary' then exists (select 1 from public.vocabulary where id = p_item_id and status = 'published')
    else                   exists (select 1 from public.grammar    where id = p_item_id and status = 'published') end;
  if not v_ok then raise exception 'Materi tidak ditemukan atau belum dipublikasikan'; end if;

  insert into public.flashcard_reviews(user_id, item_type, item_id, remembered, mode)
  values (v_uid, p_item_type, p_item_id, p_remembered, left(coalesce(p_mode,'flashcard'), 30));

  insert into public.daily_reviews(user_id, item_type, item_id, source_study_day_id)
  values (v_uid, p_item_type, p_item_id, p_study_day_id)
  on conflict (user_id, item_type, item_id) do nothing;

  select * into r from public.daily_reviews
   where user_id = v_uid and item_type = p_item_type and item_id = p_item_id for update;

  if p_remembered then
    v_interval := case r.repetitions when 0 then 1 when 1 then 3
                  else greatest(round(r.interval_days * r.ease_factor)::int, 1) end;
    v_ease := least(r.ease_factor + 0.05, 3.0);
    v_due  := now() + make_interval(days => v_interval);
    update public.daily_reviews set repetitions = r.repetitions + 1, interval_days = v_interval,
           ease_factor = v_ease, due_at = v_due, last_result = 'correct', last_reviewed_at = now()
     where id = r.id;
  else
    v_interval := 0; v_ease := greatest(r.ease_factor - 0.2, 1.3);
    v_due := now() + interval '10 minutes';
    update public.daily_reviews set repetitions = 0, interval_days = 0, lapses = r.lapses + 1,
           ease_factor = v_ease, due_at = v_due, last_result = 'wrong', last_reviewed_at = now()
     where id = r.id;
  end if;

  v_xp := public.award_xp(case when p_remembered then 5 else 1 end, 'flashcard', p_item_type || ':' || p_item_id);
  perform public.record_activity();
  return jsonb_build_object('xp', v_xp, 'interval_days', v_interval, 'due_at', v_due);
end $$;

-- ---------------------------------------------------------------------
-- complete_day_part: tandai bagian (kanji|kotoba|bunpou) selesai; hari selesai
-- bila semua bagian yang PUNYA materi sudah selesai.
-- ---------------------------------------------------------------------
create or replace function public.complete_day_part(p_study_day_id uuid, p_part text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_k int; v_v int; v_g int; p public.student_progress%rowtype; v_done boolean; v_xp int := 0;
begin
  if v_uid is null then raise exception 'Tidak terautentikasi'; end if;
  if p_part not in ('kanji','kotoba','bunpou') then raise exception 'bagian tidak valid'; end if;
  if not exists (select 1 from public.study_days where id = p_study_day_id and status = 'published') then
    raise exception 'Hari belum dipublikasikan';
  end if;

  insert into public.student_progress(user_id, study_day_id) values (v_uid, p_study_day_id)
  on conflict (user_id, study_day_id) do nothing;

  update public.student_progress set
    kanji_done  = kanji_done  or p_part = 'kanji',
    kotoba_done = kotoba_done or p_part = 'kotoba',
    grammar_done= grammar_done or p_part = 'bunpou'
  where user_id = v_uid and study_day_id = p_study_day_id
  returning * into p;

  select count(*) into v_k from public.study_day_kanji      sd join public.kanji      x on x.id = sd.kanji_id      where sd.study_day_id = p_study_day_id and x.status = 'published';
  select count(*) into v_v from public.study_day_vocabulary sd join public.vocabulary x on x.id = sd.vocabulary_id where sd.study_day_id = p_study_day_id and x.status = 'published';
  select count(*) into v_g from public.study_day_grammar    sd join public.grammar    x on x.id = sd.grammar_id    where sd.study_day_id = p_study_day_id and x.status = 'published';

  v_done := (v_k = 0 or p.kanji_done) and (v_v = 0 or p.kotoba_done) and (v_g = 0 or p.grammar_done);
  if v_done and p.completed_at is null then
    update public.student_progress set completed_at = now() where id = p.id;
    v_xp := public.award_xp(20, 'lesson_complete', p_study_day_id::text);
  end if;
  perform public.record_activity();
  return jsonb_build_object('day_completed', v_done, 'xp', v_xp);
end $$;

-- ---------------------------------------------------------------------
-- admin_publish_day: publikasikan/tarik hari + seluruh materinya, dan plan-nya
-- ---------------------------------------------------------------------
create or replace function public.admin_publish_day(p_day_id uuid, p_publish boolean)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_status text := case when p_publish then 'published' else 'draft' end; v_plan uuid; n int;
begin
  if not public.is_admin() then raise exception 'Hanya admin'; end if;
  update public.study_days set status = v_status where id = p_day_id returning plan_id into v_plan;
  if v_plan is null then raise exception 'Hari tidak ditemukan'; end if;
  update public.kanji      set status = v_status where id in (select kanji_id      from public.study_day_kanji      where study_day_id = p_day_id);
  update public.vocabulary set status = v_status where id in (select vocabulary_id from public.study_day_vocabulary where study_day_id = p_day_id);
  update public.grammar    set status = v_status where id in (select grammar_id    from public.study_day_grammar    where study_day_id = p_day_id);
  if p_publish then update public.study_plans set status = 'published' where id = v_plan; end if;
  select count(*) into n from public.study_days where plan_id = v_plan and status = 'published';
  return jsonb_build_object('published_days', n);
end $$;

-- ---------------------------------------------------------------------
-- submit_game_answer: jawaban game Bunpou. Soal dibuat di klien dari contoh kalimat
-- sumber, sehingga server membatasi apa yang bisa diklaim:
--  * question_key harus berformat <grammar_id>:<indeks contoh>:<tipe> dan indeks harus ada
--    -> jumlah kunci XP per poin terbatas (anti XP farming)
--  * benar: SRS maju paling cepat 1x per 6 jam per poin; salah: SRS direset (10 menit)
-- ---------------------------------------------------------------------
create or replace function public.submit_game_answer(
  p_grammar_id uuid, p_question_key text, p_correct boolean, p_type text, p_study_day_id uuid default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_n int; v_idx int; r public.daily_reviews%rowtype; v_xp int := 0; v_interval int;
begin
  if v_uid is null then raise exception 'Tidak terautentikasi'; end if;
  if p_type not in ('translate_jp_id','translate_id_jp','sentence_order','fill_blank','pattern_choice') then
    raise exception 'Tipe soal tidak valid';
  end if;
  select jsonb_array_length(examples) into v_n from public.grammar where id = p_grammar_id and status = 'published';
  if v_n is null then raise exception 'Materi tidak ditemukan atau belum dipublikasikan'; end if;
  if p_question_key !~ ('^' || p_grammar_id::text || ':[0-9]{1,2}:' || p_type || '$') then raise exception 'Kunci soal tidak valid'; end if;
  v_idx := split_part(p_question_key, ':', 2)::int;
  if v_idx >= v_n then raise exception 'Kunci soal tidak valid'; end if;

  insert into public.flashcard_reviews(user_id, item_type, item_id, remembered, mode)
  values (v_uid, 'grammar', p_grammar_id, p_correct, 'game_' || p_type);

  insert into public.daily_reviews(user_id, item_type, item_id, source_study_day_id)
  values (v_uid, 'grammar', p_grammar_id, p_study_day_id)
  on conflict (user_id, item_type, item_id) do nothing;
  select * into r from public.daily_reviews where user_id = v_uid and item_type = 'grammar' and item_id = p_grammar_id for update;

  if not p_correct then
    update public.daily_reviews set repetitions = 0, interval_days = 0, lapses = r.lapses + 1,
           ease_factor = greatest(r.ease_factor - 0.2, 1.3), due_at = now() + interval '10 minutes',
           last_result = 'wrong', last_reviewed_at = now() where id = r.id;
  elsif r.last_reviewed_at is null or r.last_reviewed_at < now() - interval '6 hours' then
    v_interval := case r.repetitions when 0 then 1 when 1 then 3 else greatest(round(r.interval_days * r.ease_factor)::int, 1) end;
    update public.daily_reviews set repetitions = r.repetitions + 1, interval_days = v_interval,
           ease_factor = least(r.ease_factor + 0.05, 3.0), due_at = now() + make_interval(days => v_interval),
           last_result = 'correct', last_reviewed_at = now() where id = r.id;
  end if;

  if p_correct then v_xp := public.award_xp(3, 'quiz', p_question_key); end if;
  perform public.record_activity();
  return jsonb_build_object('xp', v_xp);
end $$;

revoke all on function public.submit_game_answer(uuid,text,boolean,text,uuid) from public;
grant execute on function public.submit_game_answer(uuid,text,boolean,text,uuid) to authenticated;

revoke all on function public.submit_review(text,uuid,boolean,text,uuid) from public;
revoke all on function public.complete_day_part(uuid,text) from public;
revoke all on function public.admin_publish_day(uuid,boolean) from public;
grant execute on function public.submit_review(text,uuid,boolean,text,uuid) to authenticated;
grant execute on function public.complete_day_part(uuid,text) to authenticated;
grant execute on function public.admin_publish_day(uuid,boolean) to authenticated;

-- Relasi hari<->materi hanya terlihat untuk hari yang sudah dipublikasikan (admin: semua).
do $$
declare t text;
begin
  foreach t in array array['study_day_kanji','study_day_vocabulary','study_day_grammar'] loop
    execute format('drop policy if exists %I on public.%I', t||'_select', t);
    execute format($p$create policy %I on public.%I for select to authenticated
      using (public.is_admin() or exists (select 1 from public.study_days sd where sd.id = study_day_id and sd.status = 'published'))$p$, t||'_select', t);
  end loop;
end $$;
-- study_weeks hanya relevan bila ada hari terpublikasi di minggunya
drop policy if exists study_weeks_select on public.study_weeks;
create policy study_weeks_select on public.study_weeks for select to authenticated
  using (public.is_admin() or exists (select 1 from public.study_days sd where sd.week_id = study_weeks.id and sd.status = 'published'));
