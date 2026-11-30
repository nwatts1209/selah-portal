-- Outlook (Microsoft 365) two-way contact sync.
-- integrations: one row per connected account; tokens are encrypted by the app (AES-GCM) before they are stored.
create table if not exists public.integrations (
  id uuid primary key default gen_random_uuid(),
  provider text not null,                       -- 'microsoft'
  user_id uuid not null references auth.users(id) on delete cascade,
  account_email text,
  account_name text,
  token_enc text,                               -- encrypted JSON {access_token, refresh_token, expires_at}
  folder_id text,                               -- Outlook "Selah CRM" contacts folder
  delta_link text,
  last_sync_at timestamptz,
  last_result text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (provider, user_id)
);
alter table public.integrations enable row level security;
drop policy if exists "Admins manage integrations" on public.integrations;
create policy "Admins manage integrations" on public.integrations for all using (public.is_admin()) with check (public.is_admin());

-- Link each CRM contact to its Outlook copy.
alter table public.contacts add column if not exists outlook_id text;
alter table public.contacts add column if not exists outlook_change_key text;
alter table public.contacts add column if not exists outlook_synced_at timestamptz;
create unique index if not exists contacts_outlook_id_idx on public.contacts(outlook_id) where outlook_id is not null;

-- Contacts deleted in the CRM that still need removing from Outlook.
create table if not exists public.outlook_pending_deletes (
  outlook_id text primary key,
  deleted_at timestamptz not null default now()
);
alter table public.outlook_pending_deletes enable row level security;
drop policy if exists "Admins manage outlook deletes" on public.outlook_pending_deletes;
create policy "Admins manage outlook deletes" on public.outlook_pending_deletes for all using (public.is_admin()) with check (public.is_admin());
create or replace function public.queue_outlook_delete() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if old.outlook_id is not null then
    insert into public.outlook_pending_deletes(outlook_id) values (old.outlook_id) on conflict do nothing;
  end if;
  return old;
end $$;
revoke execute on function public.queue_outlook_delete() from public, anon, authenticated;
drop trigger if exists contacts_outlook_delete on public.contacts;
create trigger contacts_outlook_delete after delete on public.contacts for each row execute function public.queue_outlook_delete();

-- What the sync did, newest first.
create table if not exists public.sync_log (
  id bigint generated always as identity primary key,
  provider text not null default 'microsoft',
  at timestamptz not null default now(),
  direction text not null,                      -- 'Outlook → CRM' | 'CRM → Outlook' | 'Info'
  action text not null,                         -- Created | Updated | Deleted | Marked Former | Needs Review | Error
  contact_id uuid references public.contacts(id) on delete set null,
  detail text
);
create index if not exists sync_log_at_idx on public.sync_log(at desc);
alter table public.sync_log enable row level security;
drop policy if exists "Admins read sync log" on public.sync_log;
create policy "Admins read sync log" on public.sync_log for all using (public.is_admin()) with check (public.is_admin());
