-- Forge CRM pages (PENDING: not applied yet).
-- 1. Next Best Actions: remember "Not Now" (snoozed a week) and "Done" so they don't come back on every visit.
-- 2. Pinned Files: a pin flag on files.
-- Until this is applied the pages still work: snoozes last for the browser session and pins show the auto-picked key files.

create table if not exists public.crm_action_states (
  id uuid primary key default gen_random_uuid(),
  action_key text not null unique,          -- e.g. "inv:<document id>:<due date>" (see src/lib/nextActions.ts)
  state text not null check (state in ('done', 'snoozed')),
  until date,                                -- snoozed until (null for done)
  set_by uuid references auth.users(id) on delete set null default auth.uid(),
  updated_at timestamptz not null default now()
);
alter table public.crm_action_states enable row level security;
drop policy if exists "Admins manage crm action states" on public.crm_action_states;
create policy "Admins manage crm action states" on public.crm_action_states for all using (public.is_admin()) with check (public.is_admin());

alter table public.files add column if not exists pinned boolean not null default false;
