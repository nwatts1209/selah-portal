-- Multiple connected email accounts (Microsoft 365 work accounts and personal Outlook.com) per portal user.
-- Every account feeds Recent Communications; exactly one account per user (contacts_sync = true) keeps contacts in two-way sync.
alter table public.integrations add column if not exists contacts_sync boolean not null default false;
alter table public.integrations add column if not exists comms_enabled boolean not null default true;
-- Where this account's tokens are refreshed: a tenant id (work/school account), 'consumers' (Outlook.com),
-- or null = the portal's own tenant (MICROSOFT_TENANT_ID), which is how connections made before this change work.
alter table public.integrations add column if not exists authority text;
alter table public.integrations add column if not exists display_name text;  -- optional nickname shown in Settings
alter table public.integrations add column if not exists color text;         -- optional token name for the initials tile

-- Backfill: the existing connection keeps syncing contacts and keeps refreshing against the portal's tenant.
update public.integrations set contacts_sync = true
  where provider = 'microsoft'
    and id in (select distinct on (user_id) id from public.integrations where provider = 'microsoft' order by user_id, created_at);

-- Many accounts per user (one row per mailbox), at most one contacts-sync account per user.
alter table public.integrations drop constraint if exists integrations_provider_user_id_key;
create unique index if not exists integrations_provider_user_email_idx
  on public.integrations (provider, user_id, lower(account_email));
create unique index if not exists integrations_one_contacts_sync_idx
  on public.integrations (provider, user_id) where contacts_sync;

-- Moving the contacts-sync flag between two accounts in one step (clear old, set new), so the unique index never trips.
create or replace function public.set_contacts_account(p_integration uuid) returns void
language plpgsql security invoker set search_path = public as $$
declare u uuid; p text;
begin
  select user_id, provider into u, p from public.integrations where id = p_integration;
  if u is null then raise exception 'Account not found'; end if;
  update public.integrations set contacts_sync = false, updated_at = now()
    where provider = p and user_id = u and contacts_sync and id <> p_integration;
  update public.integrations set contacts_sync = true, delta_link = null, subscription_id = null, subscription_expires = null,
         sync_lock_until = null, rerun = false, updated_at = now()
    where id = p_integration;
end $$;
revoke execute on function public.set_contacts_account(uuid) from public, anon;
grant execute on function public.set_contacts_account(uuid) to authenticated;
