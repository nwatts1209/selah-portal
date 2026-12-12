-- Research Bench v2: the Bill Review.
-- What you lasso on a bill (each charge, how many, Keep / Recommend Removing / Not Used per line), your totals
-- (Today / Mo typed over, Bill Total), Mark Up notes, and whether the review is finished.
-- Adds two columns to file_markups. Internal only: the table's admin-only RLS already covers them,
-- clients never read this table, and client_portal() never returns it.

alter table public.file_markups
  add column if not exists review jsonb not null default '{}'::jsonb,
  add column if not exists status text not null default 'not_started';

alter table public.file_markups drop constraint if exists file_markups_status_check;
alter table public.file_markups add constraint file_markups_status_check check (status in ('not_started', 'in_progress', 'done'));

comment on column public.file_markups.review is 'Bill Review: {items: [{id, name, kind, amount, per, details, units: [{src, page, y, h, line, decision}]}], today_override, bill_total, notes: [{n, page, x, y, text, loop}], general_note}. Internal only.';
comment on column public.file_markups.status is 'Bill Review status: not_started, in_progress or done.';
