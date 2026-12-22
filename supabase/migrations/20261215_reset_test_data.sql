-- Reset And Clear Test Data (Settings → Data → Reset Test Data).
-- One admin-only function that wipes every business record and every company the admin did not tick to keep.
--  * Kept: setup (services, questions, templates, clauses, terms, pick lists, roles, org settings, layouts,
--    signatures, website content, logins, email accounts) and each kept company with its contacts, locations,
--    domains and services.
--  * Deleted for EVERY company, kept or not: engagements, documents (proposals, contracts, invoices), files,
--    folders, findings, calculations, messages, communications, meetings, tasks, notes, signatures requests,
--    notifications, website inquiries, sync log.
--  * Contacts linked to Outlook are never deleted (that would remove them from the real Outlook address book);
--    when their company is deleted they are only unlinked from it.
--  * Numbering starts over: proposals / contracts / invoices at 1001, engagements at ENG-1001.
--  * dry_run = true does the whole thing inside a savepoint, counts, then rolls it back.
--  * Returns { counts: {table: n}, objects: [{bucket, name}] } — the app removes those storage objects afterwards.

create or replace function public.reset_test_data(keep_company_ids uuid[], dry_run boolean default true, confirm text default null)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  keep uuid[] := coalesce(keep_company_ids, '{}');
  counts jsonb := '{}'::jsonb;
  objs jsonb;
  n bigint;
  t text;
begin
  if not public.is_admin() then raise exception 'Only an admin can reset test data.'; end if;
  if not dry_run and coalesce(confirm, '') <> 'RESET' then raise exception 'Type RESET to confirm.'; end if;

  -- Stored files to remove (everything except kept companies' logos).
  select coalesce(jsonb_agg(jsonb_build_object('bucket', o.bucket_id, 'name', o.name)), '[]'::jsonb) into objs
  from storage.objects o
  where o.bucket_id in ('company-files', 'signed-documents')
    and not exists (select 1 from public.companies c where c.id = any (keep) and c.logo_path = o.name);

  begin
    -- Break the links that point both ways.
    update public.findings set comparison_id = null where comparison_id is not null;
    update public.calc_comparisons set finding_id = null where finding_id is not null;
    update public.engagements set release_invoice_id = null where release_invoice_id is not null;
    update public.documents set source_doc_id = null where source_doc_id is not null;
    update public.file_requests set file_id = null where file_id is not null;

    -- Business records, children first. Order matters for links that refuse a delete.
    foreach t in array array[
      'signature_events', 'signature_signers', 'signature_requests',
      'findings', 'calc_comparisons', 'calculations',
      'savings_invoices', 'savings_terms', 'savings_vendors',
      'document_clauses', 'document_discounts', 'document_options', 'document_payments', 'document_lines', 'document_sections', 'documents',
      'ink_notes', 'file_markups', 'file_requests', 'files', 'folders',
      'logged_communications', 'portal_messages', 'research_notes',
      'engagement_meetings', 'engagement_tasks', 'engagement_checklist', 'engagement_questions', 'engagement_services',
      'engagement_stage_history', 'discovery_answers', 'engagements',
      'notifications', 'crm_action_states', 'website_inquiries', 'sync_log'
    ] loop
      execute format('delete from public.%I where true', t);
      get diagnostics n = row_count;
      counts := counts || jsonb_build_object(t, n);
    end loop;

    -- Contacts of companies not kept (and contacts with no company). Outlook-linked ones are only unlinked.
    create temp table _reset_gone on commit drop as
      select id from public.contacts c
      where (c.company_id is null or not (c.company_id = any (keep))) and c.outlook_id is null;
    update public.contacts set reports_to_id = null where reports_to_id in (select id from _reset_gone);
    delete from public.contacts where id in (select id from _reset_gone);
    get diagnostics n = row_count; counts := counts || jsonb_build_object('contacts', n);
    update public.contacts set company_id = null where company_id is not null and not (company_id = any (keep));
    get diagnostics n = row_count; counts := counts || jsonb_build_object('contacts_unlinked', n);
    drop table _reset_gone;

    -- Companies not kept, with their locations, domains and services.
    foreach t in array array['company_domains', 'company_locations', 'company_services'] loop
      execute format('delete from public.%I where not (company_id = any ($1))', t) using keep;
      get diagnostics n = row_count;
      counts := counts || jsonb_build_object(t, n);
    end loop;
    delete from public.companies where not (id = any (keep));
    get diagnostics n = row_count; counts := counts || jsonb_build_object('companies', n);

    -- Numbering starts over.
    delete from public.doc_counters where true;

    if dry_run then raise exception using errcode = 'P0001', message = '__reset_dry_run__'; end if;
  exception when sqlstate 'P0001' then
    if sqlerrm <> '__reset_dry_run__' then raise; end if;
  end;

  if not dry_run then
    -- Sequences ignore rollbacks, so this only runs for real.
    perform setval('public.engagement_number_seq', 1000, true);
    insert into public.deletion_log (user_id, user_email, table_name, label, tier, action, reason, snapshot)
    values (auth.uid(), (select email from public.profiles where id = auth.uid()), 'all', 'Reset And Clear Test Data', 3, 'Deleted',
            'Kept ' || coalesce(array_length(keep, 1), 0) || ' companies', jsonb_build_object('counts', counts, 'files', jsonb_array_length(objs)));
  end if;

  return jsonb_build_object('counts', counts, 'objects', objs);
end $$;

revoke execute on function public.reset_test_data(uuid[], boolean, text) from public, anon;
grant execute on function public.reset_test_data(uuid[], boolean, text) to authenticated;
