-- NOT APPLIED YET. Client Portal alerts follow "What Alerts Me" (Notifications page).
-- The client_* functions (20261204_client_portal.sql) insert notifications directly, so they skipped the on/off
-- switches and the "Also email me about each alert" setting that add_notification() honours. These two triggers
-- apply both to the portal_* kinds only (every other kind already goes through add_notification()).

-- Switched off → the alert is not stored at all.
create or replace function public.portal_alert_filter() returns trigger
language plpgsql security definer set search_path = public as $$
declare prefs jsonb;
begin
  if new.kind not like 'portal\_%' then return new; end if;
  select notify_prefs into prefs from public.org_settings where id = 1;
  if coalesce((prefs ->> new.kind)::boolean, true) is false then return null; end if;
  return new;
end $$;
revoke execute on function public.portal_alert_filter() from public, anon, authenticated;
drop trigger if exists notifications_portal_filter on public.notifications;
create trigger notifications_portal_filter before insert on public.notifications for each row execute function public.portal_alert_filter();

-- "Also email me" on → ask the portal to email it (same endpoint and secret add_notification() uses).
create or replace function public.portal_alert_email() returns trigger
language plpgsql security definer set search_path = public, extensions as $$
declare prefs jsonb; base text; s text;
begin
  if new.kind not like 'portal\_%' then return new; end if;
  select notify_prefs, nullif(trim(portal_url), '') into prefs, base from public.org_settings where id = 1;
  if not coalesce((prefs ->> 'email_me')::boolean, false) or base is null then return new; end if;
  select decrypted_secret into s from vault.decrypted_secrets where name = 'selah_sync_secret';
  if s is not null then
    perform net.http_post(url := rtrim(base, '/') || '/api/notifications/email',
      headers := jsonb_build_object('Content-Type', 'application/json', 'x-sync-secret', s),
      body := jsonb_build_object('id', new.id), timeout_milliseconds := 5000);
  end if;
  return new;
end $$;
revoke execute on function public.portal_alert_email() from public, anon, authenticated;
drop trigger if exists notifications_portal_email on public.notifications;
create trigger notifications_portal_email after insert on public.notifications for each row execute function public.portal_alert_email();

-- Default switches for the new kinds (missing keys already count as "on"; this just makes them visible in the JSON).
update public.org_settings set notify_prefs = '{"portal_message":true,"portal_answer":true,"portal_approval":true,"portal_upload":true}'::jsonb || notify_prefs where id = 1;
