-- ============================================================================
--  RNCC Depot Portal, schema step 2: RAKES and COMPLAINTS
--  Run in Supabase > SQL Editor AFTER schema.sql. Safe to run more than once.
-- ============================================================================

-- ---------- rakes (trainsets) ----------------------------------------------
create table if not exists public.rakes (
  id           bigint generated always as identity primary key,
  rake_no      text not null unique,          -- e.g. "Rake #84" or "Mini VB 2.0 (8-car)"
  train_nos    text,                          -- e.g. "22347/22348"
  service      text,                          -- e.g. "Patna - Howrah Vande Bharat Express"
  from_station text,
  to_station   text,
  via          text,
  formation    int,                           -- number of cars
  built        text,                          -- e.g. "ICF Perambur, Feb 2025"
  inducted_on  date,
  notes        text,
  active       boolean not null default true,
  created_at   timestamptz not null default now()
);

-- coaches belong to a rake (deleting a rake just un-assigns its coaches)
alter table public.coaches add column if not exists rake_id bigint references public.rakes(id) on delete set null;
create index if not exists coaches_rake on public.coaches (rake_id);

-- ---------- complaints -------------------------------------------------------
create table if not exists public.complaints (
  id           bigint generated always as identity primary key,
  rake_id      bigint references public.rakes(id)   on delete set null,
  coach_id     bigint references public.coaches(id) on delete set null,   -- empty = whole rake
  category     text not null,
  severity     text not null default 'medium' check (severity in ('low','medium','high')),
  description  text not null,
  status       text not null default 'open' check (status in ('open','in_progress','closed')),
  reported_by  uuid references auth.users(id) default auth.uid(),
  reported_at  timestamptz not null default now(),
  closed_at    timestamptz,
  resolution   text
);
create index if not exists complaints_rake  on public.complaints (rake_id, status);
create index if not exists complaints_coach on public.complaints (coach_id, status);

-- ---------- row level security ----------------------------------------------
alter table public.rakes      enable row level security;
alter table public.complaints enable row level security;

drop policy if exists "rakes read"  on public.rakes;
drop policy if exists "rakes admin" on public.rakes;
create policy "rakes read"  on public.rakes for select using (public.my_role() is not null);
create policy "rakes admin" on public.rakes for all    using (public.my_role() = 'admin') with check (public.my_role() = 'admin');

drop policy if exists "complaints read"   on public.complaints;
drop policy if exists "complaints insert" on public.complaints;
drop policy if exists "complaints update" on public.complaints;
drop policy if exists "complaints delete" on public.complaints;
create policy "complaints read"   on public.complaints for select using (public.my_role() is not null);
create policy "complaints insert" on public.complaints for insert with check (public.my_role() in ('staff','officer','admin'));
create policy "complaints update" on public.complaints for update using (public.my_role() in ('staff','officer','admin'));
create policy "complaints delete" on public.complaints for delete using (public.my_role() = 'admin');

-- ---------- starter rakes (from depot / railfan logs; EDIT in the portal) -----
-- Rakes swap between services, so treat these as a starting point and correct them in Monitor > Rakes.
insert into public.rakes (rake_no, train_nos, service, from_station, to_station, via, formation, built, inducted_on, notes) values
 ('Mini VB 2.0 · 8-car (22345/22346)', '22345/22346 · 22349/22350',
  'Patna - Gomti Nagar Vande Bharat Express (also works Patna - Ranchi)', 'Patna Jn', 'Gomti Nagar (Lucknow)', 'Varanasi', 8,
  'ICF', null, 'Shares rakes with 22349/22350 (Patna - Ranchi); swaps with 22347/22348 have occurred.'),
 ('Rake #84 · 20-car (22347/22348)', '22347/22348',
  'Patna - Howrah Vande Bharat Express', 'Patna Jn', 'Howrah Jn', null, 20,
  'ICF Perambur, Feb 2025', '2025-07-11', 'Only the two end-cab shells (251152, 251153) are known; other coaches are placeholders.')
on conflict (rake_no) do nothing;

-- link coaches loaded by seed_rake_22345_22346.sql and seed_rake84_22347_22348.sql (no-op if those are not loaded)
update public.coaches set rake_id = (select id from public.rakes where rake_no = 'Mini VB 2.0 · 8-car (22345/22346)')
 where coach_no in ('234045','234046','234047','234048','234049','234050','234051','234052');
update public.coaches set rake_id = (select id from public.rakes where rake_no = 'Rake #84 · 20-car (22347/22348)')
 where coach_no in ('251152','251153') or coach_no like 'R84-%';
