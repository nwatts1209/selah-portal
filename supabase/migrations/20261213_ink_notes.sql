-- iPad Phase 4 (part one): Ink Notes and Quick Capture.
-- A note written with Apple Pencil (iPadOS Scribble turns the writing into text as you write),
-- optionally with a drawing, linked to the company, contact and engagement it is about.
-- Internal only: clients never read this table and client_portal() never returns it.

create table if not exists public.ink_notes (
  id uuid primary key default gen_random_uuid(),
  kind text not null default 'Note' check (kind in ('Note', 'Task')),
  body text not null default '',
  strokes jsonb not null default '[]'::jsonb,
  company_id uuid references public.companies(id) on delete set null,
  contact_id uuid references public.contacts(id) on delete set null,
  engagement_id uuid references public.engagements(id) on delete set null,
  due_date date,
  amount numeric,
  task_id uuid references public.engagement_tasks(id) on delete set null,
  created_by uuid references auth.users(id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.ink_notes is 'Quick Capture / Ink Notes written on the iPad. Internal only, never shown to clients.';
comment on column public.ink_notes.body is 'The note as text (Apple Pencil writing read by iPadOS Scribble, or typed).';
comment on column public.ink_notes.strokes is 'Optional Pencil drawing: a list of strokes, each {w, t, p: [[x, y, pressure], ...]} in a 0-1000 box (t: pen or hi = highlighter).';
comment on column public.ink_notes.task_id is 'The engagement task made from this note when it was saved as a Task.';

create index if not exists ink_notes_created_idx on public.ink_notes (created_at desc);
create index if not exists ink_notes_company_idx on public.ink_notes (company_id);
create index if not exists ink_notes_contact_idx on public.ink_notes (contact_id);
create index if not exists ink_notes_engagement_idx on public.ink_notes (engagement_id);

alter table public.ink_notes enable row level security;
drop policy if exists "Admins manage ink_notes" on public.ink_notes;
create policy "Admins manage ink_notes" on public.ink_notes for all using (public.is_admin()) with check (public.is_admin());
revoke all on public.ink_notes from anon;
