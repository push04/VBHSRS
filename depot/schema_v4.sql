-- Shared AI answer cache for the Coach 3D assistant (api/sarvam.js).
-- Run once in the Supabase SQL Editor. Safe to re-run.
-- Row-level security is ON with NO policies: the browser (anon / signed-in users) can neither read nor write it.
-- Only the server function can, using SUPABASE_SERVICE_KEY from Vercel environment variables (never put that key in the repo).
create table if not exists public.ai_cache (
  h text primary key,                      -- sha-256 of kind|language|text
  kind text not null,                      -- tr (translation), part (deep dive), narrate (tour)
  lang text,
  out text not null,
  created_at timestamptz not null default now()
);
alter table public.ai_cache enable row level security;
revoke all on public.ai_cache from anon, authenticated;
-- To force fresh answers after you change prompts:  truncate public.ai_cache;
