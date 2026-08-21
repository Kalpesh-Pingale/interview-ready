-- Interview Ready — Supabase schema
--
-- Run this once in your Supabase project: SQL Editor -> New query -> paste -> Run.
--
-- One row per user holding their progress. Row Level Security is what makes the
-- public anon key safe in the browser: every policy below is scoped to
-- auth.uid(), so a signed-in user can only ever read or write their own row.

create table if not exists public.user_progress (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  seen       text[]      not null default '{}',
  attempts   jsonb       not null default '[]',
  updated_at timestamptz not null default now()
);

alter table public.user_progress enable row level security;

-- Policies are dropped first so this file can be re-run safely.
drop policy if exists "read own progress"   on public.user_progress;
drop policy if exists "insert own progress" on public.user_progress;
drop policy if exists "update own progress" on public.user_progress;
drop policy if exists "delete own progress" on public.user_progress;

create policy "read own progress"
  on public.user_progress for select
  using (auth.uid() = user_id);

create policy "insert own progress"
  on public.user_progress for insert
  with check (auth.uid() = user_id);

create policy "update own progress"
  on public.user_progress for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- Lets a user erase their synced progress without needing an admin.
create policy "delete own progress"
  on public.user_progress for delete
  using (auth.uid() = user_id);
