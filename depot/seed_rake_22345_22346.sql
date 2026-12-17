-- Rake allotted to 22345/22346 Patna - Gomti Nagar Vande Bharat Express (8-car, maintained at RNCC, ECR).
-- Run in Supabase > SQL Editor AFTER schema.sql. Safe to run twice (existing coach numbers are skipped).
--
-- Source: railfan / dispatch logs (not an official Railways record). Rakes are swapped between
-- 22345/22346, 22347/22348 and 22349/22350, so confirm the shell numbers on the platform before relying on them.
--
-- Type mapping used by the portal:  TSDTC -> DTC,  TSMC / TSMC2 -> MC,  TSTC -> TC.
-- "position" counts from the Patna end (1) to the Gomti Nagar end (8).
-- coach_no is the ICF shell number; the "rake" column keeps the train and coach position (C7, E1 ...).

insert into public.coaches (coach_no, ctype, rake, position) values
  ('234046', 'DTC', '22345/22346 · C7 (Patna end)',      1),
  ('234050', 'MC',  '22345/22346 · C6',                  2),
  ('234052', 'TC',  '22345/22346 · C5',                  3),
  ('234048', 'MC',  '22345/22346 · C4',                  4),
  ('234049', 'MC',  '22345/22346 · C3 (TSMC2)',          5),
  ('234051', 'TC',  '22345/22346 · E1 (Executive)',      6),
  ('234047', 'MC',  '22345/22346 · C2',                  7),
  ('234045', 'DTC', '22345/22346 · C1 (Gomti Nagar end)', 8)
on conflict (coach_no) do nothing;
