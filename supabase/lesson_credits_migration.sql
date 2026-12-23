-- CheerSphere Hub — Credit-Only / No-Refunds Lesson Credits Migration
-- Run once in Supabase SQL Editor (https://supabase.com/dashboard/project/pafuqlypqvivmsmlsump/sql/new)

-- 1. Create lesson_credits table
create table if not exists public.lesson_credits (
  id text primary key,
  parent_email text not null,
  coach_id text not null references public.coaches(id) on delete cascade,
  amount_cents integer not null check (amount_cents >= 0),
  original_booking_id text references public.bookings(id) on delete set null,
  status text not null default 'available'
    check (status in ('available', 'redeemed', 'expired')),
  created_at timestamptz not null default now(),
  expires_at timestamptz
);

create index if not exists idx_lesson_credits_parent_coach
  on public.lesson_credits (lower(parent_email), coach_id, status);

alter table public.lesson_credits enable row level security;

-- 2. Add policy acceptance, credit redemption, and reminder guard columns to bookings
alter table public.bookings
  add column if not exists accepted_cancellation_policy_at timestamptz;

alter table public.bookings
  add column if not exists credit_id_used text
    references public.lesson_credits(id) on delete set null;

alter table public.bookings
  add column if not exists reminder_24h_sent_at timestamptz;
