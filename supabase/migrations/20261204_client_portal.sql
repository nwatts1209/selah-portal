-- Client Portal foundation.
-- Clients never get direct table access. Everything they see or change goes through the
-- client_* functions below, which only ever touch the signed-in client's own company and
-- only return client-safe columns (no fees, hours, internal notes, research).

-- ── Who is this client? ──────────────────────────────────────────────────────
-- A client is a signed-in person whose email matches a contact with Portal Access turned on.
create or replace function public.client_contact_id() returns uuid
language sql stable security definer set search_path = public as $$
  select c.id from public.contacts c
  join public.profiles p on lower(p.email) = lower(c.email)
  join public.companies co on co.id = c.company_id and co.deleted_at is null
  where p.id = auth.uid() and p.role = 'client' and c.portal_access and c.company_id is not null
  order by c.created_at limit 1
$$;
create or replace function public.client_company_id() returns uuid
language sql stable security definer set search_path = public as $$
  select company_id from public.contacts where id = public.client_contact_id()
$$;
revoke all on function public.client_contact_id(), public.client_company_id() from public, anon;
grant execute on function public.client_contact_id(), public.client_company_id() to authenticated;

-- ── Question Library (extends discovery_questions) ───────────────────────────
alter table public.discovery_questions
  add column if not exists unit text,
  add column if not exists saves_to text,
  add column if not exists min_value numeric,
  add column if not exists archived boolean not null default false,
  add column if not exists created_at timestamptz not null default now();
alter table public.discovery_questions alter column engagement_type_id drop not null;

-- Starting question sets per service.
create table if not exists public.service_questions (
  service_id uuid not null references public.services(id) on delete cascade,
  question_id uuid not null references public.discovery_questions(id) on delete cascade,
  sort integer not null default 0,
  primary key (service_id, question_id)
);
alter table public.service_questions enable row level security;
create policy "Admins manage service_questions" on public.service_questions for all using (public.is_admin()) with check (public.is_admin());
insert into public.service_questions (service_id, question_id, sort)
  select s.id, q.id, q.sort_order from public.services s join public.discovery_questions q on q.engagement_type_id = s.engagement_type_id
  on conflict do nothing;

-- One client's questions on one engagement (a copy, so wording can be changed for just this client).
create table if not exists public.engagement_questions (
  id uuid primary key default gen_random_uuid(),
  engagement_id uuid not null references public.engagements(id) on delete cascade,
  question_id uuid references public.discovery_questions(id) on delete set null,
  prompt text not null,
  help text,
  section text,
  field_type text not null default 'text' check (field_type in ('text','textarea','number','money','percent','date','select','multiselect','yes_no','file')),
  options text[] not null default '{}',
  unit text,
  min_value numeric,
  saves_to text,
  custom boolean not null default false,
  status text not null default 'draft' check (status in ('draft','sent','answered','not_needed')),
  value jsonb,
  answered_at timestamptz,
  answered_by_name text,
  sent_at timestamptz,
  reminded_at timestamptz,
  sort integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists engagement_questions_eng on public.engagement_questions(engagement_id, sort);
alter table public.engagement_questions enable row level security;
create policy "Admins manage engagement_questions" on public.engagement_questions for all using (public.is_admin()) with check (public.is_admin());

-- ── What the client sees about where things stand ────────────────────────────
alter table public.engagements
  add column if not exists client_now text,
  add column if not exists client_next text;

-- ── Savings approvals ────────────────────────────────────────────────────────
alter table public.findings
  add column if not exists client_decision text check (client_decision in ('approved','question')),
  add column if not exists client_decided_at timestamptz,
  add column if not exists client_decided_by text;

-- ── Files the client is asked for ────────────────────────────────────────────
create table if not exists public.file_requests (
  id uuid primary key default gen_random_uuid(),
  engagement_id uuid references public.engagements(id) on delete cascade,
  company_id uuid not null references public.companies(id) on delete cascade,
  label text not null,
  status text not null default 'open' check (status in ('open','received','cancelled')),
  file_id uuid references public.files(id) on delete set null,
  sort integer not null default 0,
  created_at timestamptz not null default now(),
  received_at timestamptz
);
alter table public.file_requests enable row level security;
create policy "Admins manage file_requests" on public.file_requests for all using (public.is_admin()) with check (public.is_admin());

alter table public.files drop constraint if exists files_file_role_check;
alter table public.files add constraint files_file_role_check check (file_role = any (array['Recording','Raw Transcript','Cleaned Transcript','Summary','Deliverable','Supporting Document','Client Upload','Other']));

-- ── Messages between Selah and the client ────────────────────────────────────
create table if not exists public.portal_messages (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  engagement_id uuid references public.engagements(id) on delete set null,
  sender text not null check (sender in ('client','selah','system')),
  author_id uuid,
  author_name text,
  body text not null check (length(body) between 1 and 5000),
  file_ids uuid[] not null default '{}',
  client_read_at timestamptz,
  admin_read_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists portal_messages_company on public.portal_messages(company_id, created_at);
alter table public.portal_messages enable row level security;
create policy "Admins manage portal_messages" on public.portal_messages for all using (public.is_admin()) with check (public.is_admin());

-- Admin alerts for client activity.
alter table public.notifications drop constraint if exists notifications_kind_check;
alter table public.notifications add constraint notifications_kind_check check (kind = any (array['website_lead','doc_opened','doc_signed','doc_completed','link_expired','email_failed','portal_message','portal_answer','portal_approval','portal_upload']));

-- ── Client reads: one call returns everything the portal shows ───────────────
create or replace function public.client_portal() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare cid uuid := public.client_company_id(); ctc uuid := public.client_contact_id(); me text;
begin
  if cid is null then return null; end if;
  select lower(p.email) into me from public.profiles p where p.id = auth.uid();
  return jsonb_build_object(
    'contact', (select jsonb_build_object('id', c.id, 'first_name', c.first_name, 'full_name', coalesce(c.full_name, trim(concat(c.first_name,' ',c.last_name))), 'email', c.email) from public.contacts c where c.id = ctc),
    'company', (select jsonb_build_object('id', co.id, 'name', co.name) from public.companies co where co.id = cid),
    'engagements', coalesce((select jsonb_agg(jsonb_build_object(
        'id', e.id, 'name', e.name, 'stage', e.stage, 'status', e.status, 'start_date', e.start_date, 'target_end_date', e.target_end_date,
        'closed_date', e.closed_date, 'client_now', e.client_now, 'client_next', e.client_next,
        'service', (select s.name from public.services s where s.id = e.service_id),
        'type', (select t.name from public.engagement_types t where t.id = e.engagement_type_id),
        'history', coalesce((select jsonb_agg(jsonb_build_object('stage', h.stage, 'entered_at', h.entered_at) order by h.entered_at) from public.engagement_stage_history h where h.engagement_id = e.id), '[]'::jsonb)
      ) order by (e.stage = 'Closed'), e.start_date desc nulls last, e.created_at desc) from public.engagements e where e.company_id = cid and e.stage <> 'Lead'), '[]'::jsonb),
    'documents', coalesce((select jsonb_agg(jsonb_build_object(
        'id', d.id, 'number', d.number, 'title', d.title, 'doc_type', d.doc_type, 'status', d.status, 'issue_date', d.issue_date, 'due_date', d.due_date,
        'total', d.total, 'amount_paid', d.amount_paid, 'balance_due', d.balance_due, 'sent_at', d.sent_at, 'engagement_id', d.engagement_id,
        'request', (select jsonb_build_object('id', r.id, 'status', r.status, 'print_key', r.print_key, 'completed_at', r.completed_at, 'signed', r.signed_pdf_path is not null,
            'my_signer', (select jsonb_build_object('id', g.id, 'status', g.status, 'token_enc', g.token_enc) from public.signature_signers g
                          where g.request_id = r.id and g.party = 'client' and lower(g.email) = me and g.status <> 'Signed' and r.status = 'Sent' limit 1))
          from public.signature_requests r where r.document_id = d.id and r.status <> 'Cancelled' order by r.created_at desc limit 1)
      ) order by coalesce(d.sent_at, d.created_at) desc) from public.documents d
      where d.company_id = cid and (d.sent_at is not null or exists (select 1 from public.signature_requests r where r.document_id = d.id and r.status <> 'Cancelled'))), '[]'::jsonb),
    'findings', coalesce((select jsonb_agg(jsonb_build_object(
        'id', f.id, 'engagement_id', f.engagement_id, 'title', f.title, 'category', f.category, 'recommendation', f.recommendation,
        'annual_impact', f.annual_impact, 'one_time_cost', f.one_time_cost, 'status', f.status, 'client_decision', f.client_decision, 'client_decided_at', f.client_decided_at
      ) order by f.sort_order, f.created_at) from public.findings f join public.engagements e on e.id = f.engagement_id
      where e.company_id = cid and f.client_visible and f.status <> 'Declined'), '[]'::jsonb),
    'questions', coalesce((select jsonb_agg(jsonb_build_object(
        'id', q.id, 'engagement_id', q.engagement_id, 'prompt', q.prompt, 'help', q.help, 'section', q.section, 'field_type', q.field_type, 'options', q.options,
        'unit', q.unit, 'min_value', q.min_value, 'status', q.status, 'value', q.value, 'answered_at', q.answered_at
      ) order by q.sort, q.created_at) from public.engagement_questions q join public.engagements e on e.id = q.engagement_id
      where e.company_id = cid and q.status in ('sent','answered')), '[]'::jsonb),
    'file_requests', coalesce((select jsonb_agg(jsonb_build_object('id', r.id, 'engagement_id', r.engagement_id, 'label', r.label, 'status', r.status, 'received_at', r.received_at) order by r.sort, r.created_at)
      from public.file_requests r where r.company_id = cid and r.status <> 'cancelled'), '[]'::jsonb),
    'files', coalesce((select jsonb_agg(jsonb_build_object('id', f.id, 'name', f.name, 'mime_type', f.mime_type, 'size_bytes', f.size_bytes, 'storage_path', f.storage_path,
        'created_at', f.created_at, 'uploaded_by_name', f.uploaded_by_name, 'mine', f.file_role = 'Client Upload') order by f.created_at desc)
      from public.files f where f.company_id = cid and f.visibility = 'Shared With Client'), '[]'::jsonb),
    'meetings', coalesce((select jsonb_agg(jsonb_build_object('id', m.id, 'title', m.title, 'meeting_type', m.meeting_type, 'scheduled_at', m.scheduled_at,
        'duration_minutes', m.duration_minutes, 'location', m.location) order by m.scheduled_at)
      from public.engagement_meetings m where m.company_id = cid and m.scheduled_at >= now() - interval '2 hours' and coalesce(m.status,'') not in ('Cancelled','Canceled')), '[]'::jsonb),
    'messages', coalesce((select jsonb_agg(jsonb_build_object('id', m.id, 'sender', m.sender, 'author_name', m.author_name, 'body', m.body, 'file_ids', m.file_ids,
        'created_at', m.created_at, 'read', m.client_read_at is not null) order by m.created_at)
      from public.portal_messages m where m.company_id = cid), '[]'::jsonb)
  );
end $$;

-- ── Client writes ────────────────────────────────────────────────────────────
create or replace function public.client_answer(p_id uuid, p_value jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare cid uuid := public.client_company_id(); q public.engagement_questions; who text; n numeric; empty boolean;
begin
  if cid is null then raise exception 'Not signed in to the client portal.'; end if;
  select q2.* into q from public.engagement_questions q2 join public.engagements e on e.id = q2.engagement_id
    where q2.id = p_id and e.company_id = cid and q2.status in ('sent','answered');
  if q.id is null then raise exception 'That question could not be found.'; end if;
  empty := p_value is null or p_value = 'null'::jsonb or p_value = '""'::jsonb or p_value = '[]'::jsonb;
  if not empty and q.field_type in ('number','money','percent') then
    begin n := (p_value #>> '{}')::numeric; exception when others then raise exception 'Please enter a number.'; end;
    if q.field_type = 'number' and n <> trunc(n) then raise exception 'Please enter a whole number.'; end if;
    if n < coalesce(q.min_value, 0) then raise exception 'Please enter % or more.', coalesce(q.min_value, 0); end if;
    p_value := to_jsonb(n);
  end if;
  if not empty and jsonb_typeof(p_value) = 'string' and length(p_value #>> '{}') > 5000 then raise exception 'That answer is too long.'; end if;
  select coalesce(c.full_name, trim(concat(c.first_name,' ',c.last_name))) into who from public.contacts c where c.id = public.client_contact_id();
  update public.engagement_questions set value = case when empty then null else p_value end,
    status = case when empty then 'sent' else 'answered' end,
    answered_at = case when empty then null else now() end, answered_by_name = case when empty then null else who end, updated_at = now()
    where id = p_id;
  if not empty and q.status = 'sent' then
    insert into public.notifications (kind, title, body, link, ref_id)
    values ('portal_answer', who || ' answered a question', q.prompt, '/engagements/' || q.engagement_id || '?tab=discovery', q.id);
  end if;
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.client_approve_finding(p_id uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare cid uuid := public.client_company_id(); f public.findings; who text;
begin
  if cid is null then raise exception 'Not signed in to the client portal.'; end if;
  select f2.* into f from public.findings f2 join public.engagements e on e.id = f2.engagement_id
    where f2.id = p_id and e.company_id = cid and f2.client_visible and f2.status in ('Identified','Recommended');
  if f.id is null then raise exception 'That saving can no longer be approved.'; end if;
  select coalesce(c.full_name, trim(concat(c.first_name,' ',c.last_name))) into who from public.contacts c where c.id = public.client_contact_id();
  update public.findings set status = 'Approved', client_decision = 'approved', client_decided_at = now(), client_decided_by = who where id = p_id;
  insert into public.portal_messages (company_id, engagement_id, sender, author_id, author_name, body)
    values (cid, f.engagement_id, 'system', auth.uid(), who, who || ' approved: ' || f.title);
  insert into public.notifications (kind, title, body, link, ref_id)
    values ('portal_approval', who || ' approved a saving', f.title, '/engagements/' || f.engagement_id || '?tab=findings', f.id);
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.client_send_message(p_body text, p_engagement uuid default null, p_file_ids uuid[] default '{}') returns jsonb
language plpgsql security definer set search_path = public as $$
declare cid uuid := public.client_company_id(); who text; mid uuid; files uuid[];
begin
  if cid is null then raise exception 'Not signed in to the client portal.'; end if;
  p_body := trim(coalesce(p_body, ''));
  if p_body = '' then raise exception 'Write a message first.'; end if;
  if p_engagement is not null and not exists (select 1 from public.engagements where id = p_engagement and company_id = cid) then p_engagement := null; end if;
  select coalesce(array_agg(id), '{}') into files from public.files where id = any(coalesce(p_file_ids, '{}')) and company_id = cid and visibility = 'Shared With Client';
  select coalesce(c.full_name, trim(concat(c.first_name,' ',c.last_name))) into who from public.contacts c where c.id = public.client_contact_id();
  insert into public.portal_messages (company_id, engagement_id, sender, author_id, author_name, body, file_ids, client_read_at)
    values (cid, p_engagement, 'client', auth.uid(), who, left(p_body, 5000), files, now()) returning id into mid;
  insert into public.notifications (kind, title, body, link, ref_id)
    values ('portal_message', 'New message from ' || who, left(p_body, 280), '/companies/' || cid || '?tab=messages', mid);
  return jsonb_build_object('ok', true, 'id', mid);
end $$;

create or replace function public.client_mark_read() returns void
language sql security definer set search_path = public as $$
  update public.portal_messages set client_read_at = now()
  where company_id = public.client_company_id() and client_read_at is null and sender <> 'client';
$$;

-- Records a file the client uploaded to <company id>/client/… in the company-files bucket.
create or replace function public.client_add_file(p_name text, p_path text, p_mime text, p_size bigint, p_request uuid default null, p_engagement uuid default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare cid uuid := public.client_company_id(); who text; fid uuid; req public.file_requests;
begin
  if cid is null then raise exception 'Not signed in to the client portal.'; end if;
  if p_path is null or p_path not like cid::text || '/client/%' or p_path like '%..%' then raise exception 'That upload is not allowed.'; end if;
  if not exists (select 1 from storage.objects o where o.bucket_id = 'company-files' and o.name = p_path) then raise exception 'The upload did not finish. Please try again.'; end if;
  if p_request is not null then
    select * into req from public.file_requests where id = p_request and company_id = cid and status <> 'cancelled';
    if req.id is null then p_request := null; else p_engagement := coalesce(req.engagement_id, p_engagement); end if;
  end if;
  if p_engagement is not null and not exists (select 1 from public.engagements where id = p_engagement and company_id = cid) then p_engagement := null; end if;
  select coalesce(c.full_name, trim(concat(c.first_name,' ',c.last_name))) into who from public.contacts c where c.id = public.client_contact_id();
  insert into public.files (company_id, engagement_id, name, storage_path, mime_type, size_bytes, tags, visibility, uploaded_by, uploaded_by_name, file_role)
    values (cid, p_engagement, left(coalesce(nullif(trim(p_name), ''), 'Upload'), 200), p_path, p_mime, p_size, array['Client Upload'], 'Shared With Client', auth.uid(), who, 'Client Upload')
    returning id into fid;
  if p_request is not null then update public.file_requests set status = 'received', file_id = fid, received_at = now() where id = p_request; end if;
  insert into public.notifications (kind, title, body, link, ref_id)
    values ('portal_upload', who || ' uploaded a file', coalesce(req.label || ': ', '') || p_name, '/companies/' || cid || '?tab=files', fid);
  return jsonb_build_object('ok', true, 'id', fid);
end $$;

revoke all on function public.client_portal(), public.client_answer(uuid, jsonb), public.client_approve_finding(uuid),
  public.client_send_message(text, uuid, uuid[]), public.client_mark_read(), public.client_add_file(text, text, text, bigint, uuid, uuid) from public, anon;
grant execute on function public.client_portal(), public.client_answer(uuid, jsonb), public.client_approve_finding(uuid),
  public.client_send_message(text, uuid, uuid[]), public.client_mark_read(), public.client_add_file(text, text, text, bigint, uuid, uuid) to authenticated;

-- ── Storage: clients upload into their own folder and read files shared with them ──
create policy "Clients upload to their own folder" on storage.objects for insert to authenticated
  with check (bucket_id = 'company-files' and public.client_company_id() is not null
              and (storage.foldername(name))[1] = public.client_company_id()::text and (storage.foldername(name))[2] = 'client');
-- Checked inside a security-definer function, because clients cannot read the files tables directly.
create or replace function public.client_can_read_object(p_bucket text, p_name text) returns boolean
language sql stable security definer set search_path = public as $$
  select public.client_company_id() is not null and case p_bucket
    when 'company-files' then exists (select 1 from public.files f where f.storage_path = p_name and f.company_id = public.client_company_id() and f.visibility = 'Shared With Client')
    when 'signed-documents' then exists (select 1 from public.signature_requests r join public.documents d on d.id = r.document_id
      where r.signed_pdf_path = p_name and d.company_id = public.client_company_id())
    else false end
$$;
revoke all on function public.client_can_read_object(text, text) from public, anon;
grant execute on function public.client_can_read_object(text, text) to authenticated;
create policy "Clients read files shared with them" on storage.objects for select to authenticated
  using (bucket_id in ('company-files', 'signed-documents') and public.client_can_read_object(bucket_id, name));
