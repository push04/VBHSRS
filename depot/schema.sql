-- ============================================================================
--  Rajendra Nagar Coaching Complex, Patna  |  Depot Maintenance Portal
--  Supabase schema. Run once in: Supabase dashboard > SQL Editor > New query.
-- ============================================================================

-- ---------- tables ----------------------------------------------------------
create table if not exists public.profiles (
  id          uuid primary key references auth.users(id) on delete cascade,
  full_name   text,
  employee_id text,
  role        text not null default 'staff' check (role in ('staff','officer','admin')),
  approved    boolean not null default false,       -- an admin must approve new sign-ups
  created_at  timestamptz not null default now()
);

create table if not exists public.coaches (
  id         bigint generated always as identity primary key,
  coach_no   text not null unique,
  ctype      text not null check (ctype in ('DTC','MC','TC','NDTC')),
  rake       text,
  position   int,
  active     boolean not null default true
);

create table if not exists public.parameters (
  id        bigint generated always as identity primary key,
  code      text not null unique,
  name      text not null,
  unit      text,
  category  text not null,
  applies   text[] not null default '{DTC,MC,TC,NDTC}',  -- coach types it applies to
  baseline  numeric not null,                            -- new / design / ideal value
  warn_min  numeric, warn_max numeric,
  crit_min  numeric, crit_max numeric,
  decimals  int not null default 1,
  sort      int not null default 0
);

create table if not exists public.jobs (
  id          bigint generated always as identity primary key,
  coach_id    bigint not null references public.coaches(id) on delete cascade,
  job_type    text not null default 'Scheduled',          -- Trip / Weekly / IOH / POH / Breakdown ...
  work_order  text,
  odometer_km numeric,
  ambient_c   numeric,
  notes       text,
  created_by  uuid references auth.users(id) default auth.uid(),
  created_at  timestamptz not null default now()
);

create table if not exists public.measurements (
  id           bigint generated always as identity primary key,
  job_id       bigint not null references public.jobs(id) on delete cascade,
  coach_id     bigint not null references public.coaches(id) on delete cascade,
  parameter_id bigint not null references public.parameters(id) on delete cascade,
  phase        text not null check (phase in ('before','after')),
  value        numeric not null,
  source       text not null default 'manual' check (source in ('manual','ocr')),
  remarks      text,
  recorded_by  uuid references auth.users(id) default auth.uid(),
  recorded_at  timestamptz not null default now()
);
create index if not exists meas_coach_param on public.measurements (coach_id, parameter_id, recorded_at);
create index if not exists meas_job on public.measurements (job_id);

-- ---------- helpers ---------------------------------------------------------
create or replace function public.my_role() returns text
language sql stable security definer set search_path = public as
$$ select role from public.profiles where id = auth.uid() and approved $$;

-- new auth user -> profile (unapproved staff). Admin approves in the portal.
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as
$$
begin
  insert into public.profiles (id, full_name, employee_id)
  values (new.id,
          coalesce(new.raw_user_meta_data->>'full_name',''),
          coalesce(new.raw_user_meta_data->>'employee_id',''));
  return new;
end $$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------- row level security ---------------------------------------------
alter table public.profiles     enable row level security;
alter table public.coaches      enable row level security;
alter table public.parameters   enable row level security;
alter table public.jobs         enable row level security;
alter table public.measurements enable row level security;

-- profiles: everyone reads their own; officers read all; only admins change roles
create policy "profile self read"   on public.profiles for select using (id = auth.uid());
create policy "profile staff read"  on public.profiles for select using (public.my_role() in ('officer','admin'));
create policy "profile admin write" on public.profiles for update using (public.my_role() = 'admin') with check (public.my_role() = 'admin');

-- reference data: any approved user reads; admin writes
create policy "coaches read"  on public.coaches    for select using (public.my_role() is not null);
create policy "coaches admin" on public.coaches    for all    using (public.my_role() = 'admin') with check (public.my_role() = 'admin');
create policy "params read"   on public.parameters for select using (public.my_role() is not null);
create policy "params admin"  on public.parameters for all    using (public.my_role() = 'admin') with check (public.my_role() = 'admin');

-- jobs & measurements: approved users read; staff/admin insert; only admin deletes/edits
create policy "jobs read"    on public.jobs for select using (public.my_role() is not null);
create policy "jobs insert"  on public.jobs for insert with check (public.my_role() in ('staff','admin'));
create policy "jobs admin"   on public.jobs for update using (public.my_role() = 'admin');
create policy "jobs delete"  on public.jobs for delete using (public.my_role() = 'admin');
create policy "meas read"    on public.measurements for select using (public.my_role() is not null);
create policy "meas insert"  on public.measurements for insert with check (public.my_role() in ('staff','admin'));
create policy "meas admin"   on public.measurements for update using (public.my_role() = 'admin');
create policy "meas delete"  on public.measurements for delete using (public.my_role() = 'admin');

-- ---------- starter data (EDIT to match your maintenance manuals) -----------
-- The baselines and limits below are illustrative defaults, not official RDSO /
-- ICF / OEM limits. Replace them in the portal (Setup > Parameters) before use.
insert into public.parameters (code,name,unit,category,applies,baseline,warn_min,warn_max,crit_min,crit_max,decimals,sort) values
 ('wheel_dia','Wheel diameter','mm','Wheels & bogie','{DTC,MC,TC,NDTC}',915,890,null,870,null,1,10),
 ('flange_th','Wheel flange thickness','mm','Wheels & bogie','{DTC,MC,TC,NDTC}',28.5,25,null,23,null,1,11),
 ('brake_pad','Brake pad thickness','mm','Brakes','{DTC,MC,TC,NDTC}',30,12,null,8,null,1,20),
 ('brake_pipe','Brake pipe pressure','bar','Brakes','{DTC,MC,TC,NDTC}',5.0,4.8,5.2,4.6,5.4,2,21),
 ('axlebox_temp','Axle-box bearing temperature','°C','Wheels & bogie','{DTC,MC,TC,NDTC}',45,null,70,null,85,1,12),
 ('bogie_lat','Bogie lateral acceleration (peak)','m/s²','Wheels & bogie','{DTC,MC,TC,NDTC}',1.5,null,4,null,6,2,13),
 ('tm_temp','Traction motor winding temperature','°C','Traction','{MC}',90,null,150,null,180,1,30),
 ('tm_ir','Traction motor insulation resistance','MΩ','Traction','{MC}',100,20,null,5,null,1,31),
 ('gear_oil_temp','Gearbox oil temperature','°C','Traction','{MC}',60,null,100,null,120,1,32),
 ('panto_carbon','Pantograph carbon strip thickness','mm','Pantograph','{TC}',20,8,null,5,null,1,40),
 ('panto_force','Pantograph static contact force','N','Pantograph','{TC}',70,60,80,50,90,1,41),
 ('battery_v','Battery voltage','V','Electrical','{DTC,MC,TC,NDTC}',110,102,null,96,null,1,50),
 ('hvac_dt','HVAC supply-to-return ΔT','°C','HVAC','{DTC,MC,TC,NDTC}',10,6,null,4,null,1,60)
on conflict (code) do nothing;

-- ---------- make yourself the first admin -----------------------------------
-- 1) Sign up in the portal with your email.  2) Then run (with your email):
--
--   update public.profiles set role='admin', approved=true
--   where id = (select id from auth.users where email = 'you@example.com');
--
-- After that, approve everyone else from the portal: Setup > Users.
