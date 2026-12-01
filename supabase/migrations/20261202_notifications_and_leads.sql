-- Applied 2026-12-02. Letterhead choice, in-app notifications (bell + unread count), and website requests added to the CRM automatically.

/* ---------- Letterhead ---------- */
alter table public.org_settings add column if not exists default_letterhead text not null default 'band'
  check (default_letterhead in ('band', 'minimal'));

/* ---------- Which alerts Nathan wants (Notifications page → What Alerts Me) ---------- */
alter table public.org_settings add column if not exists notify_prefs jsonb not null default
  '{"website_lead":true,"doc_opened":true,"doc_signed":true,"doc_completed":true,"link_expired":true,"email_failed":true,"email_me":false}'::jsonb;

/* ---------- Notifications (admin-only; one shared read state for the business) ---------- */
create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('website_lead', 'doc_opened', 'doc_signed', 'doc_completed', 'link_expired', 'email_failed')),
  title text not null,
  body text,
  link text,
  ref_id uuid,                 -- the website request or signature request it is about
  read_at timestamptz,
  emailed_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists notifications_created_idx on public.notifications (created_at desc);
create index if not exists notifications_unread_idx on public.notifications (created_at desc) where read_at is null;
alter table public.notifications enable row level security;
drop policy if exists notifications_admin_select on public.notifications;
create policy notifications_admin_select on public.notifications for select to authenticated using (public.is_admin());
drop policy if exists notifications_admin_update on public.notifications;
create policy notifications_admin_update on public.notifications for update to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists notifications_admin_delete on public.notifications;
create policy notifications_admin_delete on public.notifications for delete to authenticated using (public.is_admin());
-- Inserts come only from the security-definer functions below.

/** Adds a notification if that kind is switched on. Optionally asks the portal to email it. */
create or replace function public.add_notification(p_kind text, p_title text, p_body text, p_link text, p_ref uuid)
returns void language plpgsql security definer set search_path = public, extensions as $$
declare prefs jsonb; nid uuid; s text;
begin
  select notify_prefs into prefs from public.org_settings where id = 1;
  if coalesce((prefs ->> p_kind)::boolean, true) is false then return; end if;
  insert into public.notifications (kind, title, body, link, ref_id) values (p_kind, left(p_title, 200), left(p_body, 500), p_link, p_ref) returning id into nid;
  -- New website leads are already emailed by /api/leads/notify.
  if coalesce((prefs ->> 'email_me')::boolean, false) and p_kind <> 'website_lead' then
    select decrypted_secret into s from vault.decrypted_secrets where name = 'selah_sync_secret';
    if s is not null then
      perform net.http_post(url := 'https://portal.selahimpact.com/api/notifications/email',
        headers := jsonb_build_object('Content-Type', 'application/json', 'x-sync-secret', s),
        body := jsonb_build_object('id', nid), timeout_milliseconds := 5000);
    end if;
  end if;
end $$;
revoke execute on function public.add_notification(text, text, text, text, uuid) from public, anon, authenticated;

/* ---------- E-sign activity → notifications ---------- */
create or replace function public.notify_signature_event() returns trigger
language plpgsql security definer set search_path = public as $$
declare r public.signature_requests; s public.signature_signers; label text; link text; who text;
begin
  select * into r from public.signature_requests where id = new.request_id;
  if r.id is null then return new; end if;
  if new.signer_id is not null then select * into s from public.signature_signers where id = new.signer_id; end if;
  label := coalesce(nullif(r.snapshot #>> '{doc,number}', ''), r.subject);
  link := case when r.document_id is not null then '/documents/' || r.document_id else '/documents' end;
  who := coalesce(s.name, 'Someone');
  if new.action = 'Opened' and coalesce(s.party, 'client') <> 'selah' then
    perform public.add_notification('doc_opened', who || ' opened ' || label, coalesce(r.snapshot #>> '{doc,title}', r.subject), link, r.id);
  elsif new.action = 'Signed' and coalesce(s.party, 'client') <> 'selah' then
    perform public.add_notification('doc_signed', who || ' signed ' || label, coalesce(r.snapshot #>> '{doc,title}', r.subject), link, r.id);
  elsif new.action = 'Completed' then
    perform public.add_notification('doc_completed', 'Everyone signed ' || label, 'The signed PDF and Certificate of Completion are ready.', link, r.id);
  elsif new.action = 'Expired' then
    perform public.add_notification('link_expired', 'Signing link expired for ' || label, 'Send a new request if they still need to sign.', link, r.id);
  elsif new.action in ('Next Signer Not Emailed', 'Signed Copy Not Emailed', 'Send Failed') then
    perform public.add_notification('email_failed', 'An email did not send for ' || label, coalesce(new.detail, new.action), link, r.id);
  end if;
  return new;
exception when others then return new;  -- an alert must never block signing
end $$;
revoke execute on function public.notify_signature_event() from public, anon, authenticated;
drop trigger if exists signature_events_notify on public.signature_events;
create trigger signature_events_notify after insert on public.signature_events for each row execute function public.notify_signature_event();

/* ---------- Website requests → CRM (labeled Website Lead) + notification ---------- */
alter table public.contacts add column if not exists lead_source text;

create or replace function public.inquiry_to_crm() returns trigger
language plpgsql security definer set search_path = public as $$
declare details text; co_id uuid; ct_id uuid; first text; rest text; who text;
begin
  details := concat_ws(E'\n', 'From the website consultation form (' || to_char(new.created_at at time zone 'America/New_York', 'Mon DD, YYYY') || ').',
    'Phone: ' || nullif(new.phone, ''), 'Employees: ' || nullif(new.company_size, ''),
    case when cardinality(new.interests) > 0 then 'Interested in: ' || array_to_string(new.interests, ', ') end,
    'Biggest challenge: ' || nullif(new.challenge, ''), 'Best times: ' || nullif(new.preferred_times, ''), 'Heard about us: ' || nullif(new.how_heard, ''));

  co_id := new.company_id;
  if co_id is null and nullif(trim(new.company), '') is not null then
    select id into co_id from public.companies where lower(name) = lower(trim(new.company)) limit 1;
    if co_id is null then
      insert into public.companies (name, status, lead_source, notes, tags)
        values (trim(new.company), 'Lead', 'Website Inquiry', details, array['Website Lead']) returning id into co_id;
    else
      update public.companies set tags = case when 'Website Lead' = any(tags) then tags else tags || 'Website Lead'::text end,
        notes = concat_ws(E'\n\n', notes, details) where id = co_id;
    end if;
  end if;

  ct_id := new.contact_id;
  if ct_id is null then
    select id into ct_id from public.contacts where lower(email) = lower(trim(new.email)) limit 1;
    if ct_id is null then
      first := split_part(trim(new.name), ' ', 1);
      rest := nullif(trim(substr(trim(new.name), length(first) + 1)), '');
      insert into public.contacts (first_name, last_name, email, job_title, company_id, notes, lead_source)
        values (first, rest, trim(new.email), nullif(new.job_title, ''), co_id, details, 'Website Inquiry') returning id into ct_id;
    elsif co_id is not null then
      update public.contacts set company_id = coalesce(company_id, co_id) where id = ct_id;
    end if;
  end if;

  update public.website_inquiries set company_id = co_id, contact_id = ct_id where id = new.id;

  who := new.name || coalesce(' · ' || nullif(trim(new.company), ''), '');
  perform public.add_notification('website_lead', 'New website lead: ' || new.name,
    concat_ws(' · ', nullif(trim(new.company), ''), nullif(array_to_string(new.interests, ', '), '')),
    case when co_id is not null then '/companies/' || co_id else '/contacts/' || ct_id end, new.id);
  return new;
exception when others then
  -- Never lose the request: if the CRM step fails, still alert.
  perform public.add_notification('website_lead', 'New website lead: ' || new.name, 'Could not add to the CRM automatically: ' || sqlerrm, '/website?s=requests', new.id);
  return new;
end $$;
revoke execute on function public.inquiry_to_crm() from public, anon, authenticated;
drop trigger if exists website_inquiries_crm on public.website_inquiries;
create trigger website_inquiries_crm after insert on public.website_inquiries for each row execute function public.inquiry_to_crm();

-- Earlier requests: label any company/contact already made from one.
update public.companies set tags = tags || 'Website Lead'::text where lead_source = 'Website Inquiry' and not ('Website Lead' = any(tags));
update public.contacts c set lead_source = 'Website Inquiry' from public.website_inquiries q where q.contact_id = c.id and c.lead_source is null;

-- Live updates for the bell.
do $$ begin
  alter publication supabase_realtime add table public.notifications;
exception when others then null; end $$;
