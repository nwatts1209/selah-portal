-- Company variables: portal address and the email automatic messages come from (Settings → Company Profile).
alter table public.org_settings add column if not exists portal_url text;
alter table public.org_settings add column if not exists system_email text;
update public.org_settings set portal_url = coalesce(portal_url, 'https://portal.selahimpact.com'), system_email = coalesce(system_email, 'noreply@selahimpact.com'), website = coalesce(nullif(website,''), 'selahimpact.com') where id = 1;
