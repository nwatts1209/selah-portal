-- iPad Phase 4 (part two): Research Bench.
-- Your Apple Pencil marks on an uploaded bill (circles, highlights, notes in the margin) and the bill checklist
-- you work through while reading it. One row per file. Internal only: clients never read this table
-- and client_portal() never returns it.

create table if not exists public.file_markups (
  file_id uuid primary key references public.files(id) on delete cascade,
  pages jsonb not null default '{}'::jsonb,
  checks jsonb not null default '{}'::jsonb,
  bill_type text,
  updated_by uuid references auth.users(id) on delete set null default auth.uid(),
  updated_at timestamptz not null default now()
);

comment on table public.file_markups is 'Research Bench: Pencil markup and bill checklist for one uploaded file. Internal only, never shown to clients.';
comment on column public.file_markups.pages is 'Pencil strokes per page: {"1": [{w, t, p: [[x, y, pressure], ...]}], ...} in a 0-1000 wide box (t: pen, hi = highlighter, lasso).';
comment on column public.file_markups.checks is 'Bill checklist answers: {"check key": "ok" | "problem"}.';
comment on column public.file_markups.bill_type is 'Which checklist this bill uses (Telecom, Utilities, Waste, Merchant, ...).';

alter table public.file_markups enable row level security;
drop policy if exists "Admins manage file_markups" on public.file_markups;
create policy "Admins manage file_markups" on public.file_markups for all using (public.is_admin()) with check (public.is_admin());
revoke all on public.file_markups from anon;
