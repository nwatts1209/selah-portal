-- Recent Communications: Outlook emails and calendar meetings logged to an engagement.
-- A logged email keeps its own copy (subject, people, date, and optionally a sanitized copy of the text),
-- so it stays on the engagement even if it is deleted in Outlook later.
-- A logged meeting also creates an engagement_meetings row (meeting_id) so it shows under Meetings & Transcripts.
create table if not exists public.logged_communications (
  id uuid primary key default gen_random_uuid(),
  engagement_id uuid not null references public.engagements(id) on delete cascade,
  company_id uuid references public.companies(id) on delete set null,
  contact_id uuid references public.contacts(id) on delete set null,
  kind text not null check (kind in ('email', 'meeting')),
  outlook_id text not null,
  subject text,
  from_name text,
  from_email text,
  to_text text,
  occurred_at timestamptz,
  body_html text,                               -- sanitized copy, only when "Keep a copy of the text" is on
  preview text,
  web_link text,
  meeting_id uuid references public.engagement_meetings(id) on delete set null,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (engagement_id, outlook_id)
);
create index if not exists logged_communications_outlook_idx on public.logged_communications(outlook_id);
create index if not exists logged_communications_company_idx on public.logged_communications(company_id);
alter table public.logged_communications enable row level security;
drop policy if exists "Admins manage logged communications" on public.logged_communications;
create policy "Admins manage logged communications" on public.logged_communications for all using (public.is_admin()) with check (public.is_admin());
