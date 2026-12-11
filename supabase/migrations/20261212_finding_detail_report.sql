-- Finding Detail + Report Builder (iPad Phase 3, design/mockups/ipad/Finding.dc.html and Report.dc.html).
--
-- Findings get three admin-only fields (never returned by client_portal()):
--   confidence      how sure we are of the number (High / Medium / Low)
--   internal_note   "My Notes": private notes about the finding
--   proof_file_ids  engagement files that back the number up (statements, contracts, screenshots)
-- Engagements get the report the client reads:
--   report               { summary, next_steps, order: [section keys], hidden: [section keys] }
--   report_published_at  set by Publish To Client; client_portal() returns the summary and next steps only after it
-- Data timing: Discovery (gathered during an engagement).

alter table public.findings
  add column if not exists confidence text check (confidence in ('High', 'Medium', 'Low')),
  add column if not exists internal_note text,
  add column if not exists proof_file_ids uuid[] not null default '{}';

alter table public.engagements
  add column if not exists report jsonb not null default '{}'::jsonb,
  add column if not exists report_published_at timestamptz;

comment on column public.findings.confidence is 'How sure we are of the number: High, Medium or Low. Internal.';
comment on column public.findings.internal_note is 'Private notes about the finding (Finding Detail "My Notes"). Never shown to clients.';
comment on column public.findings.proof_file_ids is 'Engagement files that prove the finding. Internal list; the files keep their own client visibility.';
comment on column public.engagements.report is 'Report Builder: summary, next_steps, section order and hidden sections.';
comment on column public.engagements.report_published_at is 'When the report was published to the client portal. Empty = not published.';

-- Client Portal: same as before, plus each engagement's published report (summary and next steps only).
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
          'invoice_id', (public.release_invoice(e.id)).id),
        'report', case when e.report_published_at is not null then jsonb_build_object(
          'summary', e.report->>'summary', 'next_steps', e.report->>'next_steps', 'published_at', e.report_published_at) end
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
