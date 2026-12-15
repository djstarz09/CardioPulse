-- Run this SQL in the Supabase SQL Editor.
create table if not exists public.assessments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  inputs jsonb not null,
  prediction integer not null check (prediction in (0,1)),
  probability double precision not null check (probability >= 0 and probability <= 1),
  model_name text,
  created_at timestamptz not null default now()
);

alter table public.assessments enable row level security;

create policy "Users can read their own assessments"
on public.assessments for select
using (auth.uid() = user_id);

create policy "Users can insert their own assessments"
on public.assessments for insert
with check (auth.uid() = user_id);

create index if not exists assessments_user_created_idx
on public.assessments(user_id, created_at desc);
