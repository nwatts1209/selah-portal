-- Release Gate (iPad Phase 3, design/mockups/ipad/Engagement.dc.html "3 · Release Report").
-- A client sees a finding's details only once the engagement's release rule says so:
--   'paid'  : when the release invoice is paid in full (the default for new engagements)
--   'plan'  : step by step as a payment plan is paid (payment 1 opens step-1 findings, and so on)
--   'now'   : right away (how the portal worked before this change; existing engagements keep it)
-- Nathan can also press "Release Now" (released_at) to open everything early.
-- Locked findings still show in the Client Portal as locked sections: category and which payment opens them, never the
-- title, amount, description or recommendation. Clients still cannot read tables directly (client_portal() only).

alter table public.engagements
  add column if not exists release_rule text not null default 'paid' check (release_rule in ('paid', 'plan', 'now')),
  add column if not exists release_invoice_id uuid references public.documents(id) on delete set null,
  add column if not exists release_payments integer not null default 2 check (release_payments between 1 and 12),
  add column if not exists released_at timestamptz,
  add column if not exists released_by text;

-- Nothing a client can see today disappears: every engagement that already exists keeps "right away".
update public.engagements set release_rule = 'now' where created_at < now();

alter table public.findings
  add column if not exists release_step integer not null default 1 check (release_step between 1 and 12);

comment on column public.engagements.release_rule is 'When the client sees finding details: paid (invoice paid in full), plan (step by step as payments come in), now (right away).';
comment on column public.engagements.release_invoice_id is 'The invoice the release rule watches. Empty = the newest sent invoice on the engagement.';
comment on column public.engagements.release_payments is 'Payment plan: how many equal payments (release_rule = plan).';
comment on column public.engagements.released_at is 'Set by Release Now: everything is open regardless of payment.';
comment on column public.findings.release_step is 'Payment plan step that opens this finding (1 = first payment).';

-- The invoice an engagement's release rule watches: the picked one, else the newest sent invoice.
create or replace function public.release_invoice(p_engagement uuid)
returns public.documents language sql stable security definer set search_path = public as $$
  select d.* from public.documents d join public.engagements e on e.id = p_engagement
  where d.engagement_id = p_engagement and d.doc_type = 'invoice' and d.status not in ('Draft', 'Void')
  -- Same pick as src/lib/moneyBoard.ts gateInvoice(): the chosen one if it is still live, else the newest by issue date.
  order by coalesce(d.id = e.release_invoice_id, false) desc, d.issue_date desc nulls last, coalesce(d.sent_at, d.created_at) desc
  limit 1
$$;

-- How many release steps are open: 0 = nothing yet, 1000 = everything.
create or replace function public.release_level(p_engagement uuid)
returns integer language plpgsql stable security definer set search_path = public as $$
declare e public.engagements; d public.documents;
begin
  select * into e from public.engagements where id = p_engagement;
  if e.id is null then return 0; end if;
  if e.released_at is not null or e.release_rule = 'now' then return 1000; end if;
  d := public.release_invoice(p_engagement);
  if d.id is null or coalesce(d.total, 0) <= 0 then return 0; end if;
  if coalesce(d.balance_due, 0) <= 0 then return 1000; end if;
  if e.release_rule = 'plan' then
    return floor((coalesce(d.amount_paid, 0) / d.total) * e.release_payments + 0.0001)::int;
  end if;
  return 0;
end $$;

-- Admin-only "Release Now" / "Lock Again".
create or replace function public.set_engagement_released(p_engagement uuid, p_released boolean)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Only the business can release a report.'; end if;
  update public.engagements
    set released_at = case when p_released then now() else null end,
        released_by = case when p_released then (select coalesce(p.full_name, p.email) from public.profiles p where p.id = auth.uid()) else null end
    where id = p_engagement;
end $$;

revoke all on function public.release_invoice(uuid) from public, anon;
revoke all on function public.release_level(uuid) from public, anon;
revoke all on function public.set_engagement_released(uuid, boolean) from public, anon;
-- Supabase grants new functions to signed-in users by default; only client_portal() (running as the owner) may call these two.
revoke all on function public.release_invoice(uuid) from authenticated;
revoke all on function public.release_level(uuid) from authenticated;
grant execute on function public.set_engagement_released(uuid, boolean) to authenticated;

-- Client Portal: same as before, plus each engagement's release state and locked findings shown as locked.
create or replace function public.client_portal()
 returns jsonb language plpgsql stable security definer set search_path to 'public'
as $function$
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
        'history', coalesce((select jsonb_agg(jsonb_build_object('stage', h.stage, 'entered_at', h.entered_at) order by h.entered_at) from public.engagement_stage_history h where h.engagement_id = e.id), '[]'::jsonb),
        'release', jsonb_build_object('rule', e.release_rule, 'payments', e.release_payments, 'level', public.release_level(e.id),
          'invoice_id', (public.release_invoice(e.id)).id)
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
    'findings', coalesce((select jsonb_agg(case when f.release_step <= public.release_level(f.engagement_id) then jsonb_build_object(
        'id', f.id, 'engagement_id', f.engagement_id, 'title', f.title, 'category', f.category, 'recommendation', f.recommendation,
        'annual_impact', f.annual_impact, 'one_time_cost', f.one_time_cost, 'status', f.status, 'client_decision', f.client_decision, 'client_decided_at', f.client_decided_at)
      else jsonb_build_object('id', f.id, 'engagement_id', f.engagement_id, 'category', f.category, 'locked', true, 'release_step', f.release_step) end
      order by f.sort_order, f.created_at) from public.findings f join public.engagements e on e.id = f.engagement_id
      where e.company_id = cid and f.client_visible and f.status <> 'Declined'), '[]'::jsonb),
    'questions', coalesce((select jsonb_agg(jsonb_build_object(
        'id', q.id, 'engagement_id', q.engagement_id, 'prompt', q.prompt, 'help', q.help, 'section', q.section, 'field_type', q.field_type, 'options', q.options,
        'unit', q.unit, 'min_value', q.min_value, 'status', q.status, 'value', q.value, 'answered_at', q.answered_at
      ) order by q.sort, q.created_at) from public.engagement_questions q join public.engagements e on e.id = q.engagement_id
      where e.company_id = cid and q.status in ('sent','answered')), '[]'::jsonb),
    'file_requests', coalesce((select jsonb_agg(jsonb_build_object('id', r.id, 'engagement_id', r.engagement_id, 'label', r.label, 'status', r.status, 'received_at', r.received_at) order by r.sort, r.created_at)
      from public.file_requests r where r.company_id = cid and r.status in ('open','received')), '[]'::jsonb),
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
end $function$;

-- A client can only approve a finding that is open to them.
create or replace function public.client_approve_finding(p_id uuid)
 returns jsonb language plpgsql security definer set search_path to 'public'
as $function$
declare cid uuid := public.client_company_id(); f public.findings; who text;
begin
  if cid is null then raise exception 'Not signed in to the client portal.'; end if;
  select f2.* into f from public.findings f2 join public.engagements e on e.id = f2.engagement_id
    where f2.id = p_id and e.company_id = cid and f2.client_visible and f2.status in ('Identified','Recommended')
      and f2.release_step <= public.release_level(f2.engagement_id);
  if f.id is null then raise exception 'That saving can no longer be approved.'; end if;
  select coalesce(c.full_name, trim(concat(c.first_name,' ',c.last_name))) into who from public.contacts c where c.id = public.client_contact_id();
  update public.findings set status = 'Approved', client_decision = 'approved', client_decided_at = now(), client_decided_by = who where id = p_id;
  insert into public.portal_messages (company_id, engagement_id, sender, author_id, author_name, body)
    values (cid, f.engagement_id, 'system', auth.uid(), who, who || ' approved: ' || f.title);
  insert into public.notifications (kind, title, body, link, ref_id)
    values ('portal_approval', who || ' approved a saving', f.title, '/engagements/' || f.engagement_id || '?tab=findings', f.id);
  return jsonb_build_object('ok', true);
end $function$;
