-- =====================================================================
-- N3 GOUKAKU — Schema Phase 1 (Supabase / PostgreSQL)
-- Jalankan di Supabase Dashboard > SQL Editor, atau via `supabase db push`.
-- =====================================================================

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------
-- Helper: updated_at
-- ---------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end $$;

-- ---------------------------------------------------------------------
-- profiles (1:1 dengan auth.users)
-- ---------------------------------------------------------------------
create table public.profiles (
  id              uuid primary key references auth.users(id) on delete cascade,
  email           text not null,
  full_name       text not null default '',
  role            text not null default 'student' check (role in ('admin','student')),
  is_active       boolean not null default true,
  xp_total        integer not null default 0 check (xp_total >= 0),
  level           integer not null default 1 check (level >= 1),
  current_streak  integer not null default 0 check (current_streak >= 0),
  longest_streak  integer not null default 0 check (longest_streak >= 0),
  last_active_date date,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
create index profiles_role_idx on public.profiles(role);
create index profiles_xp_idx on public.profiles(xp_total desc) where role = 'student';
create trigger profiles_updated before update on public.profiles
  for each row execute function public.set_updated_at();

-- Helper RLS. SECURITY DEFINER agar tidak rekursif terhadap policy profiles.
create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'admin' and is_active
  );
$$;

-- Murid tidak boleh mengubah kolom sensitif lewat API langsung.
-- Fungsi SECURITY DEFINER (award_xp, record_activity) berjalan sebagai owner,
-- sehingga lolos dari guard ini.
create or replace function public.guard_profile_columns()
returns trigger language plpgsql as $$
begin
  if current_user in ('authenticated','anon') and not public.is_admin() then
    if new.role is distinct from old.role
       or new.is_active is distinct from old.is_active
       or new.email is distinct from old.email
       or new.xp_total is distinct from old.xp_total
       or new.level is distinct from old.level
       or new.current_streak is distinct from old.current_streak
       or new.longest_streak is distinct from old.longest_streak
       or new.last_active_date is distinct from old.last_active_date then
      raise exception 'Kolom ini hanya dapat diubah oleh sistem atau admin';
    end if;
  end if;
  return new;
end $$;
create trigger profiles_guard before update on public.profiles
  for each row execute function public.guard_profile_columns();

-- Profil otomatis saat user dibuat. Role SELALU 'student' (metadata tidak dipercaya).
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, email, full_name, role)
  values (new.id, new.email, coalesce(new.raw_user_meta_data->>'full_name',''), 'student');
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------
-- Struktur belajar
-- CATATAN: PDF sumber hanya membagi materi per HARI (Kanji 42, Kotoba 36,
-- Bunpou 36), tanpa minggu. study_weeks adalah pengelompokan buatan admin.
-- ---------------------------------------------------------------------
create table public.study_plans (
  id          uuid primary key default gen_random_uuid(),
  name        text not null,
  description text,
  status      text not null default 'draft' check (status in ('draft','published')),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create trigger study_plans_updated before update on public.study_plans
  for each row execute function public.set_updated_at();

create table public.study_weeks (
  id          uuid primary key default gen_random_uuid(),
  plan_id     uuid not null references public.study_plans(id) on delete cascade,
  week_number integer not null check (week_number > 0),
  title       text,
  unique (plan_id, week_number)
);
create index study_weeks_plan_idx on public.study_weeks(plan_id);

create table public.study_days (
  id          uuid primary key default gen_random_uuid(),
  plan_id     uuid not null references public.study_plans(id) on delete cascade,
  week_id     uuid references public.study_weeks(id) on delete set null,
  day_number  integer not null check (day_number > 0),   -- urutan global (Hari ke-N)
  day_in_week integer check (day_in_week between 1 and 7),
  day_type    text not null default 'lesson' check (day_type in ('lesson','weekly_review','weekly_test')),
  title       text,
  status      text not null default 'draft' check (status in ('draft','published')),
  unique (plan_id, day_number)
);
create index study_days_plan_idx on public.study_days(plan_id, day_number);
create index study_days_week_idx on public.study_days(week_id);

-- ---------------------------------------------------------------------
-- Materi
-- needs_review = true  -> hasil ekstraksi PDF yang harus dicek admin.
-- ---------------------------------------------------------------------
create table public.kanji (
  id            uuid primary key default gen_random_uuid(),
  character     text not null,
  meaning_id    text not null,
  onyomi        text,                    -- sesuai tulisan sumber (romaji)
  kunyomi       text,
  examples      jsonb not null default '[]'::jsonb,   -- [{word, reading, meaning}]
  source_day    integer check (source_day between 1 and 42),
  source_page   integer,
  status        text not null default 'draft' check (status in ('draft','published')),
  needs_review  boolean not null default false,
  review_note   text,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  unique (character)
);
create index kanji_status_idx on public.kanji(status);
create trigger kanji_updated before update on public.kanji
  for each row execute function public.set_updated_at();

create table public.vocabulary (
  id               uuid primary key default gen_random_uuid(),
  kanji_form       text,                 -- boleh null (kata katakana/hiragana murni)
  reading_hiragana text not null,
  romaji           text,
  meaning_id       text not null,
  category         text,                 -- tema di PDF, mis. "Dapur"
  example_jp       text,
  example_id       text,
  source_day       integer check (source_day between 1 and 36),
  source_page      integer,
  status           text not null default 'draft' check (status in ('draft','published')),
  needs_review     boolean not null default false,
  review_note      text,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);
create unique index vocabulary_unique_idx on public.vocabulary (coalesce(kanji_form,''), reading_hiragana, meaning_id);
create index vocabulary_status_idx on public.vocabulary(status);
create trigger vocabulary_updated before update on public.vocabulary
  for each row execute function public.set_updated_at();

create table public.grammar (
  id             uuid primary key default gen_random_uuid(),
  pattern        text not null,           -- mis. ～ばかり
  title          text,
  explanation_id text,
  formation      text,
  examples       jsonb not null default '[]'::jsonb,  -- [{jp, id}]
  source         text not null default 'main'
                 check (source in ('main','tambahan_kanzen_master','tambahan_nihongo_no_mori','tambahan_other')),
  source_day     integer check (source_day between 1 and 36),
  source_page    integer,
  status         text not null default 'draft' check (status in ('draft','published')),
  needs_review   boolean not null default false,
  review_note    text,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);
create index grammar_status_idx on public.grammar(status);
create index grammar_source_idx on public.grammar(source);
create trigger grammar_updated before update on public.grammar
  for each row execute function public.set_updated_at();

-- Relasi hari <-> materi
create table public.study_day_kanji (
  study_day_id uuid not null references public.study_days(id) on delete cascade,
  kanji_id     uuid not null references public.kanji(id) on delete cascade,
  position     integer not null default 0,
  primary key (study_day_id, kanji_id)
);
create index study_day_kanji_kanji_idx on public.study_day_kanji(kanji_id);

create table public.study_day_vocabulary (
  study_day_id  uuid not null references public.study_days(id) on delete cascade,
  vocabulary_id uuid not null references public.vocabulary(id) on delete cascade,
  position      integer not null default 0,
  primary key (study_day_id, vocabulary_id)
);
create index study_day_vocab_vocab_idx on public.study_day_vocabulary(vocabulary_id);

create table public.study_day_grammar (
  study_day_id uuid not null references public.study_days(id) on delete cascade,
  grammar_id   uuid not null references public.grammar(id) on delete cascade,
  position     integer not null default 0,
  primary key (study_day_id, grammar_id)
);
create index study_day_grammar_grammar_idx on public.study_day_grammar(grammar_id);

-- ---------------------------------------------------------------------
-- Kuis
-- ---------------------------------------------------------------------
create table public.quiz_questions (
  id              uuid primary key default gen_random_uuid(),
  question_type   text not null check (question_type in (
                    'sentence_order','particle_choice','pattern_choice',
                    'fill_blank','translate_jp_id','translate_id_jp',
                    'vocab_meaning','vocab_choice','kanji_reading')),
  prompt          text not null,
  explanation     text,                  -- penjelasan bunpou
  translation_id  text,                  -- arti bahasa Indonesia
  study_day_id    uuid references public.study_days(id) on delete set null,
  grammar_id      uuid references public.grammar(id) on delete set null,
  vocabulary_id   uuid references public.vocabulary(id) on delete set null,
  kanji_id        uuid references public.kanji(id) on delete set null,
  status          text not null default 'draft' check (status in ('draft','published')),
  needs_review    boolean not null default false,
  created_at      timestamptz not null default now()
);
create index quiz_questions_day_idx on public.quiz_questions(study_day_id);
create index quiz_questions_grammar_idx on public.quiz_questions(grammar_id);

create table public.quiz_options (
  id               uuid primary key default gen_random_uuid(),
  question_id      uuid not null references public.quiz_questions(id) on delete cascade,
  option_text      text not null,
  is_correct       boolean not null default false,
  correct_position integer,              -- untuk sentence_order: urutan benar (1..n)
  sort_order       integer not null default 0
);
create index quiz_options_question_idx on public.quiz_options(question_id);

-- ---------------------------------------------------------------------
-- Progres & review milik murid
-- ---------------------------------------------------------------------
create table public.student_progress (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references public.profiles(id) on delete cascade,
  study_day_id  uuid not null references public.study_days(id) on delete cascade,
  kanji_done    boolean not null default false,
  kotoba_done   boolean not null default false,
  grammar_done  boolean not null default false,
  completed_at  timestamptz,
  updated_at    timestamptz not null default now(),
  unique (user_id, study_day_id)
);
create index student_progress_user_idx on public.student_progress(user_id);
create trigger student_progress_updated before update on public.student_progress
  for each row execute function public.set_updated_at();

-- Log setiap jawaban flashcard/latihan (riwayat belajar pribadi)
create table public.flashcard_reviews (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references public.profiles(id) on delete cascade,
  item_type   text not null check (item_type in ('kanji','vocabulary','grammar')),
  item_id     uuid not null,
  remembered  boolean not null,
  mode        text not null default 'flashcard',
  reviewed_at timestamptz not null default now()
);
create index flashcard_reviews_user_idx on public.flashcard_reviews(user_id, reviewed_at desc);
create index flashcard_reviews_item_idx on public.flashcard_reviews(user_id, item_type, item_id);

-- Antrean spaced repetition (satu baris per murid per item)
create table public.daily_reviews (
  id                  uuid primary key default gen_random_uuid(),
  user_id             uuid not null references public.profiles(id) on delete cascade,
  item_type           text not null check (item_type in ('kanji','vocabulary','grammar','quiz_question')),
  item_id             uuid not null,
  source_study_day_id uuid references public.study_days(id) on delete set null,
  due_at              timestamptz not null default now(),
  interval_days       integer not null default 0 check (interval_days >= 0),
  ease_factor         numeric(4,2) not null default 2.50 check (ease_factor >= 1.30),
  repetitions         integer not null default 0 check (repetitions >= 0),
  lapses              integer not null default 0 check (lapses >= 0),
  last_result         text check (last_result in ('correct','wrong')),
  last_reviewed_at    timestamptz,
  created_at          timestamptz not null default now(),
  unique (user_id, item_type, item_id)
);
create index daily_reviews_due_idx on public.daily_reviews(user_id, due_at);

create table public.quiz_attempts (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references public.profiles(id) on delete cascade,
  question_id  uuid not null references public.quiz_questions(id) on delete cascade,
  answer       jsonb,
  is_correct   boolean not null,
  attempted_at timestamptz not null default now()
);
create index quiz_attempts_user_idx on public.quiz_attempts(user_id, attempted_at desc);
create index quiz_attempts_question_idx on public.quiz_attempts(question_id);

-- ---------------------------------------------------------------------
-- Gamifikasi
-- ---------------------------------------------------------------------
create table public.xp_transactions (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references public.profiles(id) on delete cascade,
  amount      integer not null check (amount > 0 and amount <= 50),
  source_type text not null check (source_type in ('flashcard','quiz','daily_review','lesson_complete','weekly_challenge','achievement')),
  source_ref  text not null,            -- id soal / hari / dll
  awarded_on  date not null default ((now() at time zone 'Asia/Jakarta')::date),
  created_at  timestamptz not null default now(),
  -- anti XP farming: satu pemberian XP per soal per hari
  unique (user_id, source_type, source_ref, awarded_on)
);
create index xp_transactions_user_idx on public.xp_transactions(user_id, created_at desc);

create table public.achievements (
  id          uuid primary key default gen_random_uuid(),
  code        text not null unique,
  name        text not null,
  description text,
  icon        text,
  xp_reward   integer not null default 0 check (xp_reward >= 0)
);

create table public.student_achievements (
  user_id        uuid not null references public.profiles(id) on delete cascade,
  achievement_id uuid not null references public.achievements(id) on delete cascade,
  unlocked_at    timestamptz not null default now(),
  primary key (user_id, achievement_id)
);

-- ---------------------------------------------------------------------
-- Fungsi server-side (SECURITY DEFINER) — satu-satunya jalan mengubah XP/streak
-- ---------------------------------------------------------------------
create or replace function public.award_xp(p_amount int, p_source_type text, p_source_ref text)
returns integer language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_amount int;
  v_first boolean;
  v_inserted int;
  v_total int;
begin
  if v_uid is null then raise exception 'Tidak terautentikasi'; end if;

  select not exists (
    select 1 from public.xp_transactions
    where user_id = v_uid and source_type = p_source_type and source_ref = p_source_ref
  ) into v_first;

  -- Pertama kali: sesuai permintaan (maks 50). Pengulangan: hanya 1 XP.
  v_amount := case when v_first then least(greatest(p_amount,1),50) else 1 end;

  insert into public.xp_transactions(user_id, amount, source_type, source_ref)
  values (v_uid, v_amount, p_source_type, p_source_ref)
  on conflict (user_id, source_type, source_ref, awarded_on) do nothing;
  get diagnostics v_inserted = row_count;

  if v_inserted = 0 then return 0; end if;

  update public.profiles
     set xp_total = xp_total + v_amount,
         level = ((xp_total + v_amount) / 100) + 1
   where id = v_uid
  returning xp_total into v_total;

  return v_amount;
end $$;

create or replace function public.record_activity()
returns void language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_last date;
  v_streak int;
  v_today date;
begin
  if v_uid is null then raise exception 'Tidak terautentikasi'; end if;
  select last_active_date, current_streak into v_last, v_streak
    from public.profiles where id = v_uid for update;

  v_today := (now() at time zone 'Asia/Jakarta')::date;
  if v_last = v_today then return; end if;

  v_streak := case when v_last = v_today - 1 then v_streak + 1 else 1 end;

  update public.profiles
     set current_streak = v_streak,
         longest_streak = greatest(longest_streak, v_streak),
         last_active_date = v_today
   where id = v_uid;
end $$;

-- Leaderboard: hanya nama + XP murid aktif, tanpa membuka tabel profiles.
create or replace function public.get_leaderboard(p_limit int default 20)
returns table (user_id uuid, full_name text, xp_total int, level int, current_streak int)
language sql stable security definer set search_path = public as $$
  select id, nullif(full_name,''), xp_total, level, current_streak
  from public.profiles
  where role = 'student' and is_active and auth.uid() is not null
  order by xp_total desc, id
  limit least(p_limit, 100);
$$;

revoke all on function public.award_xp(int,text,text) from public;
revoke all on function public.record_activity() from public;
revoke all on function public.get_leaderboard(int) from public;
grant execute on function public.award_xp(int,text,text) to authenticated;
grant execute on function public.record_activity() to authenticated;
grant execute on function public.get_leaderboard(int) to authenticated;

-- ---------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------
alter table public.profiles             enable row level security;
alter table public.study_plans          enable row level security;
alter table public.study_weeks          enable row level security;
alter table public.study_days           enable row level security;
alter table public.kanji                enable row level security;
alter table public.vocabulary           enable row level security;
alter table public.grammar              enable row level security;
alter table public.study_day_kanji      enable row level security;
alter table public.study_day_vocabulary enable row level security;
alter table public.study_day_grammar    enable row level security;
alter table public.quiz_questions       enable row level security;
alter table public.quiz_options         enable row level security;
alter table public.student_progress     enable row level security;
alter table public.flashcard_reviews    enable row level security;
alter table public.daily_reviews        enable row level security;
alter table public.quiz_attempts        enable row level security;
alter table public.xp_transactions      enable row level security;
alter table public.achievements         enable row level security;
alter table public.student_achievements enable row level security;

-- profiles
create policy profiles_select on public.profiles for select to authenticated
  using (id = auth.uid() or public.is_admin());
create policy profiles_update_own on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());
create policy profiles_update_admin on public.profiles for update to authenticated
  using (public.is_admin()) with check (public.is_admin());
-- INSERT/DELETE profil hanya lewat trigger auth / Edge Function (tanpa policy = ditolak).

-- Materi: murid login membaca yang 'published'; admin penuh.
do $$
declare t text;
begin
  foreach t in array array['study_plans','study_days','kanji','vocabulary','grammar','quiz_questions'] loop
    execute format('create policy %I on public.%I for select to authenticated using (status = ''published'' or public.is_admin())', t||'_select', t);
    execute format('create policy %I on public.%I for all to authenticated using (public.is_admin()) with check (public.is_admin())', t||'_admin', t);
  end loop;

  foreach t in array array['study_weeks','study_day_kanji','study_day_vocabulary','study_day_grammar','quiz_options','achievements'] loop
    execute format('create policy %I on public.%I for select to authenticated using (true)', t||'_select', t);
    execute format('create policy %I on public.%I for all to authenticated using (public.is_admin()) with check (public.is_admin())', t||'_admin', t);
  end loop;
end $$;

-- Data milik murid: baca/tulis hanya miliknya; admin baca semua.
do $$
declare t text;
begin
  foreach t in array array['student_progress','flashcard_reviews','daily_reviews','quiz_attempts'] loop
    execute format('create policy %I on public.%I for select to authenticated using (user_id = auth.uid() or public.is_admin())', t||'_select', t);
    execute format('create policy %I on public.%I for insert to authenticated with check (user_id = auth.uid())', t||'_insert', t);
  end loop;
end $$;
create policy student_progress_update on public.student_progress for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy daily_reviews_update on public.daily_reviews for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy daily_reviews_delete on public.daily_reviews for delete to authenticated
  using (user_id = auth.uid());
-- flashcard_reviews & quiz_attempts bersifat log: tanpa update/delete oleh murid.

-- XP & achievement murid: hanya baca. Penulisan lewat award_xp / fungsi server.
create policy xp_select on public.xp_transactions for select to authenticated
  using (user_id = auth.uid() or public.is_admin());
create policy student_ach_select on public.student_achievements for select to authenticated
  using (user_id = auth.uid() or public.is_admin());
create policy student_ach_admin on public.student_achievements for all to authenticated
  using (public.is_admin()) with check (public.is_admin());
