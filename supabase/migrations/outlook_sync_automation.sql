-- Automatic Outlook sync: one-at-a-time lock, Outlook change subscription, 10-minute timer, instant kick on contact save.
alter table public.integrations add column if not exists sync_lock_until timestamptz;
alter table public.integrations add column if not exists rerun boolean not null default false;
alter table public.integrations add column if not exists subscription_id text;
alter table public.integrations add column if not exists subscription_expires timestamptz;

create extension if not exists pg_net;
create extension if not exists pg_cron;

-- Calls the portal's background sync. The shared secret lives in Supabase Vault as 'selah_sync_secret'.
create or replace function public.kick_outlook_sync(reason text default 'timer') returns void
language plpgsql security definer set search_path = public, extensions as $$
declare s text;
begin
  if not exists (select 1 from public.integrations where provider = 'microsoft') then return; end if;
  select decrypted_secret into s from vault.decrypted_secrets where name = 'selah_sync_secret';
  if s is null then return; end if;
  perform net.http_post(
    url := 'https://selah-portal.vercel.app/api/microsoft/run',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-sync-secret', s),
    body := jsonb_build_object('reason', reason),
    timeout_milliseconds := 5000);
end $$;
revoke execute on function public.kick_outlook_sync(text) from public, anon, authenticated;

-- When a person adds/edits/deletes a contact in the portal (not the sync itself), sync right away.
create or replace function public.contacts_kick_sync() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    if new.outlook_id is not null or new.is_example then return new; end if;
  elsif tg_op = 'UPDATE' then
    if new.outlook_synced_at is distinct from old.outlook_synced_at or new.is_example then return new; end if;
  elsif tg_op = 'DELETE' then
    if old.outlook_id is null then return old; end if;
  end if;
  perform public.kick_outlook_sync('contact ' || lower(tg_op));
  return coalesce(new, old);
end $$;
revoke execute on function public.contacts_kick_sync() from public, anon, authenticated;
drop trigger if exists contacts_kick_sync on public.contacts;
create trigger contacts_kick_sync after insert or update or delete on public.contacts
  for each row execute function public.contacts_kick_sync();

-- Every 10 minutes.
select cron.unschedule('outlook-contact-sync') where exists (select 1 from cron.job where jobname = 'outlook-contact-sync');
select cron.schedule('outlook-contact-sync', '*/10 * * * *', $$select public.kick_outlook_sync('timer')$$);

-- Not in this file (set once, outside git): vault secret 'selah_sync_secret', and the background sync user
-- (email in Vercel SYNC_BOT_EMAIL, password in SYNC_BOT_PASSWORD, profiles.role = 'admin').
