-- ============================================================================
--  RNCC Depot Portal, schema step 3: SITE SETTINGS (admin on/off switches)
--  Run in Supabase > SQL Editor AFTER schema.sql. Safe to run more than once.
--  First switch: 'coach_ai' = the Coach 3D assistant (Hindi, AI tutor, deep dive, listen, quiz, tour).
--  Everyone (including the public Coach 3D page) may READ settings; only admins may change them.
-- ============================================================================
create table if not exists public.site_settings (
  key         text primary key,
  value       jsonb not null default '{}'::jsonb,
  updated_at  timestamptz not null default now(),
  updated_by  uuid references auth.users(id) on delete set null
);
alter table public.site_settings enable row level security;
drop policy if exists "settings read"  on public.site_settings;
drop policy if exists "settings admin" on public.site_settings;
create policy "settings read"  on public.site_settings for select using (true);
create policy "settings admin" on public.site_settings for all using (public.my_role() = 'admin') with check (public.my_role() = 'admin');
grant select on public.site_settings to anon, authenticated;

insert into public.site_settings (key, value) values ('coach_ai', '{"enabled": true}'::jsonb) on conflict (key) do nothing;
