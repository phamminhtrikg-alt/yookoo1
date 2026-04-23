-- ─────────────────────────────────────────────────────────────────────────
-- ConstructPM — Supabase schema
-- Paste this into your Supabase project's SQL Editor and click "Run".
-- (Dashboard → SQL Editor → New query → paste → Run)
-- ─────────────────────────────────────────────────────────────────────────

-- 1. Projects table — the list shown in the sidebar
create table if not exists public.projects (
  id          text primary key,
  name        text not null,
  client      text default '',
  location    text default '',
  value       bigint default 0,
  created_at  timestamptz default now(),
  updated_at  timestamptz default now()
);

create index if not exists projects_created_at_idx
  on public.projects (created_at desc);

-- 2. Key/value store — replaces the legacy modules' window.storage
--    Keys look like: "projects/<projectId>/module2:database"
create table if not exists public.kv_store (
  key         text primary key,
  value       text,
  updated_at  timestamptz default now()
);

create index if not exists kv_store_key_prefix_idx
  on public.kv_store (key text_pattern_ops);

-- 3. Auto-update updated_at on every change
create or replace function public.touch_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end $$;

drop trigger if exists projects_touch on public.projects;
create trigger projects_touch
  before update on public.projects
  for each row execute function public.touch_updated_at();

drop trigger if exists kv_store_touch on public.kv_store;
create trigger kv_store_touch
  before update on public.kv_store
  for each row execute function public.touch_updated_at();

-- 4. Row Level Security
--    This config makes the whole workspace SHARED ACROSS ALL TEAM MEMBERS
--    using the anon key. Anyone with the anon key + URL can read/write.
--    For a team of trusted users this is fine; if you need per-user
--    isolation later, add Supabase Auth and replace these policies.
alter table public.projects enable row level security;
alter table public.kv_store enable row level security;

drop policy if exists projects_all on public.projects;
create policy projects_all on public.projects
  for all using (true) with check (true);

drop policy if exists kv_store_all on public.kv_store;
create policy kv_store_all on public.kv_store
  for all using (true) with check (true);

-- 5. Enable Realtime on both tables so the live banner pattern works
--    (other team members' edits appear instantly via Postgres changes)
alter publication supabase_realtime add table public.projects;
alter publication supabase_realtime add table public.kv_store;

-- ─────────────────────────────────────────────────────────────────────────
-- Done. You should see "Success. No rows returned." in the SQL Editor.
-- Next: copy your project URL + anon key into Vercel env vars.
-- See README.md for the full deploy walkthrough.
-- ─────────────────────────────────────────────────────────────────────────
