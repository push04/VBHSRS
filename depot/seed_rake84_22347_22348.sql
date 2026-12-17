-- ICF Rake #84, 20-coach Vande Bharat on 22347/22348 Patna - Howrah (maintained at RNCC, ECR).
-- Run in Supabase > SQL Editor AFTER schema.sql. Safe to run twice (existing coach numbers are skipped).
--
-- ONLY THE TWO END CABS (251152, 251153) ARE KNOWN. The 18 intermediate coaches are seeded as placeholders
-- named R84-C2 ... R84-C17 (ticket-code position). When you learn a real shell number, open
-- Portal > Setup > Coaches, tap the row and replace the placeholder. Readings stay with the coach.
--
-- Source: railfan / dispatch logs (not an official Railways record). Either end cab may lead at Patna
-- depending on orientation, so positions 1 and 20 may be swapped.
--
-- Type mapping:  TSDTC / TSDTC2 -> DTC,  TSMC / TSMC2 -> MC,  TSTC -> TC,  TSNDTC / TSNDTC2 / TSNDTCCC -> NDTC.
-- "position" runs 1 (C1) to 20 (C18) in the order of the consist table.

insert into public.coaches (coach_no, ctype, rake, position) values
  ('251152',  'DTC',  'Rake #84 · C1 (TSDTC)',                1),
  ('R84-C2',  'MC',   'Rake #84 · C2 (TSMC)',                 2),
  ('R84-C3',  'TC',   'Rake #84 · C3 (TSTC)',                 3),
  ('R84-C4',  'MC',   'Rake #84 · C4 (TSMC2)',                4),
  ('R84-C5',  'MC',   'Rake #84 · C5 (TSMC)',                 5),
  ('R84-C6',  'TC',   'Rake #84 · C6 (TSTC)',                 6),
  ('R84-C7',  'MC',   'Rake #84 · C7 (TSMC2)',                7),
  ('R84-E1',  'NDTC', 'Rake #84 · E1 Executive (TSNDTC)',     8),
  ('R84-E2',  'NDTC', 'Rake #84 · E2 Executive (TSNDTC2)',    9),
  ('R84-C8',  'MC',   'Rake #84 · C8 (TSMC)',                10),
  ('R84-C9',  'TC',   'Rake #84 · C9 (TSTC)',                11),
  ('R84-C10', 'MC',   'Rake #84 · C10 (TSMC2)',              12),
  ('R84-C11', 'NDTC', 'Rake #84 · C11 (TSNDTCCC)',           13),
  ('R84-C12', 'MC',   'Rake #84 · C12 (TSMC)',               14),
  ('R84-C13', 'TC',   'Rake #84 · C13 (TSTC)',               15),
  ('R84-C14', 'MC',   'Rake #84 · C14 (TSMC2)',              16),
  ('R84-C15', 'MC',   'Rake #84 · C15 (TSMC)',               17),
  ('R84-C16', 'TC',   'Rake #84 · C16 (TSTC)',               18),
  ('R84-C17', 'MC',   'Rake #84 · C17 (TSMC2)',              19),
  ('251153',  'DTC',  'Rake #84 · C18 (TSDTC2)',             20)
on conflict (coach_no) do nothing;
