-- CheerSphere Hub — Catalog Performance Indexes for 1,800+ Gyms
-- Optional but recommended before publishing the full bulk AI import.
-- Run once in Supabase SQL Editor (https://supabase.com/dashboard/project/pafuqlypqvivmsmlsump/sql/new)

create index if not exists idx_imported_listings_status_source
  on public.imported_listings (status, source_id);

create index if not exists idx_gym_sources_state
  on public.gym_sources (upper(coalesce(data->>'state', '')));
