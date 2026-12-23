-- CheerSphere Hub — Free vs. Pro Coach Tier & Stripe Columns Migration
-- Run once in Supabase SQL Editor (https://supabase.com/dashboard/project/pafuqlypqvivmsmlsump/sql/new)

-- 1. Add tier & Stripe metadata columns to public.coaches
alter table public.coaches
  add column if not exists plan_tier text not null default 'free'
    check (plan_tier in ('free', 'pro'));

alter table public.coaches
  add column if not exists pro_override boolean not null default false;

alter table public.coaches
  add column if not exists stripe_customer_id text;

alter table public.coaches
  add column if not exists stripe_account_id text;

alter table public.coaches
  add column if not exists stripe_charges_enabled boolean not null default false;

alter table public.coaches
  add column if not exists stripe_payouts_enabled boolean not null default false;

-- 2. Seed/update the 3 pilot coaches with complimentary Pro access (case-insensitive name match)
update public.coaches
set
  plan_tier = 'pro',
  pro_override = true,
  data = jsonb_set(
    jsonb_set(data, '{plan_tier}', '"pro"'::jsonb, true),
    '{pro_override}', 'true'::jsonb, true
  ),
  updated_at = now()
where lower(coalesce(data->>'name', '')) in (
  'zach lemunyon',
  'antonella rinaldo',
  'theodore barr'
);
