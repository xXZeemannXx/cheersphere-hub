-- CheerSphere Hub — Supabase Database Schema
-- Run once in Supabase SQL Editor (https://supabase.com/dashboard/project/pafuqlypqvivmsmlsump/sql/new)

-- 1. User Profiles (linked to Supabase Auth users)
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  full_name text not null default '',
  role text not null default 'parent' check (role in ('parent', 'coach', 'gym', 'admin')),
  city text default '',
  state text default '',
  phone text default '',
  gym_name text default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.profiles enable row level security;

create policy "Users can view their own profile"
  on public.profiles for select
  using (auth.uid() = id);

create policy "Users can update their own profile"
  on public.profiles for update
  using (auth.uid() = id);

create policy "Users can insert their own profile"
  on public.profiles for insert
  with check (auth.uid() = id);

-- Automatically create a profile row whenever a new user signs up
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, email, full_name, role, city, phone, gym_name)
  values (
    new.id,
    coalesce(new.email, ''),
    coalesce(new.raw_user_meta_data->>'full_name', ''),
    coalesce(new.raw_user_meta_data->>'role', 'parent'),
    coalesce(new.raw_user_meta_data->>'city', ''),
    coalesce(new.raw_user_meta_data->>'phone', ''),
    coalesce(new.raw_user_meta_data->>'gym_name', '')
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

-- 2. Coaches (permanent coach profiles, photos, schedules, blocked dates & policies)
create table if not exists public.coaches (
  id text primary key,
  slug text unique not null,
  data jsonb not null,
  updated_at timestamptz not null default now()
);

alter table public.coaches enable row level security;

create policy "Coaches are publicly readable"
  on public.coaches for select
  using (true);

-- 3. Locations (gyms + coach-added rented/custom training spaces)
create table if not exists public.locations (
  id text primary key,
  slug text unique not null,
  data jsonb not null,
  updated_at timestamptz not null default now()
);

alter table public.locations enable row level security;

create policy "Locations are publicly readable"
  on public.locations for select
  using (true);

-- 4. Bookings (reservations, direct-pay status, unpaid flags & reminders)
create table if not exists public.bookings (
  id text primary key,
  confirmation_code text not null,
  coach_id text not null,
  contact_email text not null,
  status text not null default 'confirmed',
  data jsonb not null,
  created_at timestamptz not null default now()
);

alter table public.bookings enable row level security;

create index if not exists idx_bookings_coach_email
  on public.bookings (coach_id, lower(contact_email));

-- 5. Gym Portal Sources (Auto-Importer)
create table if not exists public.gym_sources (
  id text primary key,
  data jsonb not null,
  updated_at timestamptz not null default now()
);
alter table public.gym_sources enable row level security;
create policy "Gym sources are publicly readable" on public.gym_sources for select using (true);

-- 6. Imported Gym Listings
create table if not exists public.imported_listings (
  id text primary key,
  source_id text not null,
  status text not null default 'published',
  data jsonb not null,
  updated_at timestamptz not null default now()
);
alter table public.imported_listings enable row level security;
create policy "Imported listings are publicly readable" on public.imported_listings for select using (true);

-- 7. Pending Coach & Gym Portal Approval Submissions
create table if not exists public.submissions (
  id text primary key,
  type text not null,
  data jsonb not null,
  created_at timestamptz not null default now()
);
alter table public.submissions enable row level security;

-- 8. Platform Analytics (Referral clicks & unmet parent searches)
create table if not exists public.app_analytics (
  id text primary key,
  data jsonb not null,
  updated_at timestamptz not null default now()
);
alter table public.app_analytics enable row level security;
