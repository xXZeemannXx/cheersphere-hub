-- CheerSphere Hub — Audit Hardening Migration (Idempotent)
-- Run once in Supabase SQL Editor (https://supabase.com/dashboard -> SQL Editor)

-- 1. Dedicated canonical popup_events table with RLS (Audit MED-08)
create table if not exists public.popup_events (
  id text primary key,
  slug text unique not null,
  host_coach_id text not null,
  data jsonb not null,
  created_at timestamptz default now()
);
alter table public.popup_events enable row level security;
drop policy if exists "Service role full access popup_events" on public.popup_events;
create policy "Service role full access popup_events"
  on public.popup_events for all using (auth.role() = 'service_role');

-- 2. Performance & uniqueness indexes on bookings (Audit H07, H09, H15)
create index if not exists idx_bookings_coach_status
  on public.bookings (coach_id, status);

create unique index if not exists idx_bookings_confirmation_code_unique
  on public.bookings (confirmation_code);

-- Prevent millisecond-concurrent double bookings for confirmed 1-on-1 private slots
create unique index if not exists idx_bookings_no_double_private_slot
  on public.bookings (coach_id, (data->>'date'), (data->>'startTime'))
  where status = 'confirmed'
    and coalesce(data->>'eventId', '') = '';

-- 3. Prevent self-escalation of profiles.role to 'admin' via client RLS (Audit C01)
drop policy if exists "Users can update own profile safely" on public.profiles;
create policy "Users can update own profile safely"
  on public.profiles for update
  using (auth.uid() = id)
  with check (auth.uid() = id and role in ('parent', 'coach', 'gym'));
