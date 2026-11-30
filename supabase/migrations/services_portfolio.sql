-- Services portfolio: extend the services catalog with client-facing scope, pricing and timeline,
-- link engagements to a service, and fill the existing rows with real content (ids kept so
-- Document Studio line items keep pointing at the same services).

alter table public.services
  add column if not exists kind text not null default 'Core Service',
  add column if not exists summary text,
  add column if not exists best_for text,
  add column if not exists outcomes text[] not null default '{}',
  add column if not exists pricing_model text,
  add column if not exists price_min numeric,
  add column if not exists price_max numeric,
  add column if not exists contingency_pct numeric,
  add column if not exists price_note text,
  add column if not exists duration_min_weeks numeric,
  add column if not exists duration_max_weeks numeric,
  add column if not exists duration_label text,
  add column if not exists phases jsonb not null default '[]'::jsonb,
  add column if not exists deliverables text[] not null default '{}',
  add column if not exists not_included text[] not null default '{}',
  add column if not exists client_responsibilities text[] not null default '{}',
  add column if not exists addon_ids uuid[] not null default '{}',
  add column if not exists client_visible boolean not null default true,
  add column if not exists internal_notes text;

alter table public.services drop constraint if exists services_kind_check;
alter table public.services add constraint services_kind_check check (kind in ('Core Service', 'Add-On', 'Expense'));
alter table public.services drop constraint if exists services_pricing_model_check;
alter table public.services add constraint services_pricing_model_check check (pricing_model is null or pricing_model in ('Fixed Fee', 'Hourly', 'Contingency', 'Retainer', 'Per Day', 'Per Item', 'Per Mile'));
alter table public.services drop constraint if exists services_phases_array;
alter table public.services add constraint services_phases_array check (jsonb_typeof(phases) = 'array');

alter table public.engagements add column if not exists service_id uuid references public.services(id) on delete set null;
create index if not exists engagements_service_id_idx on public.engagements(service_id);
create index if not exists services_engagement_type_id_idx on public.services(engagement_type_id);

-- ---------- Content ----------
update public.services set name = 'Operational Efficiency Audit', kind = 'Core Service', unit = 'Each', sort_order = 10,
  summary = 'A 4–6 week, on-site look at how your business actually runs, with a prioritized plan to save time and money.',
  best_for = 'Owner-led businesses with 10–150 employees that feel busy but not efficient: field service, trades, multi-location offices.',
  outcomes = array['Clear picture of where time and money leak', 'Prioritized, costed recommendations', 'Quick wins you can act on in 30 days'],
  pricing_model = 'Fixed Fee', price_min = 3500, price_max = 7500, default_rate = 3500,
  price_note = 'Set by company size and number of locations. 50% due at kickoff, 50% at findings presentation.',
  duration_min_weeks = 4, duration_max_weeks = 6, duration_label = '4–6 Weeks',
  phases = '[{"name":"Kickoff & Intake","start_week":0,"end_week":1,"steps":["Kickoff call with owner and key staff","Intake questionnaire and document request","Confirm goals and success measures"]},
             {"name":"On-Site Observation","start_week":1,"end_week":3,"steps":["1–2 site visit days","Shadow dispatch, office and field teams","Interviews with 4–8 staff"]},
             {"name":"Analysis","start_week":2,"end_week":5,"steps":["Map current workflows","Benchmark against similar businesses","Estimate savings for each finding"]},
             {"name":"Findings & Plan","start_week":4,"end_week":6,"steps":["Written report with prioritized recommendations","60-minute findings presentation","30/60/90-day action plan"]}]'::jsonb,
  deliverables = array['Findings report (PDF)', 'Prioritized recommendations with savings estimates', '30/60/90-day action plan', 'Findings presentation (60 min)'],
  not_included = array['Implementing the recommendations (see Implementation Support)', 'Software licenses or purchases', 'Travel beyond 50 miles (billed as Travel & Mileage)'],
  client_responsibilities = array['Name a point person', 'Share requested documents within 5 business days', 'Make staff available for interviews'],
  client_visible = true
where code = 'EA-100';

update public.services set name = 'Bill & Vendor Cost Audit', kind = 'Core Service', unit = 'Each', sort_order = 20,
  summary = 'We review every recurring bill and vendor contract and negotiate lower rates. You only pay from verified savings.',
  best_for = 'Businesses spending $5k+/month across telecom, merchant processing, software, waste, utilities and insurance.',
  outcomes = array['Lower recurring costs', 'Cleaned-up contracts and auto-renewals', 'No savings, no fee'],
  pricing_model = 'Contingency', contingency_pct = 30, price_min = null, price_max = null, default_rate = null,
  price_note = 'Billed monthly as savings are verified on your bills. Nothing owed if we find no savings.',
  duration_min_weeks = 6, duration_max_weeks = 10, duration_label = '6–10 Weeks',
  phases = '[{"name":"Collect Bills","start_week":0,"end_week":2,"steps":["3 months of bills per vendor","Contracts and renewal dates","Letter of authorization"]},
             {"name":"Analyze & Benchmark","start_week":2,"end_week":5,"steps":["Line-by-line bill review","Compare to market rates","Flag errors and unused services"]},
             {"name":"Negotiate","start_week":4,"end_week":8,"steps":["Vendor negotiations","Cancel unused services","Recover billing errors"]},
             {"name":"Verify Savings","start_week":7,"end_week":10,"steps":["Confirm new rates on next bills","Savings summary report"]}]'::jsonb,
  deliverables = array['Vendor and contract inventory', 'Savings summary report', 'Renewal calendar'],
  not_included = array['Switching vendors without your approval', 'Legal review of contracts'],
  client_responsibilities = array['Sign letter of authorization', 'Forward bills for 3 months'],
  client_visible = true
where code = 'BR-100';

update public.services set name = 'Process Mapping & SOPs', kind = 'Core Service', unit = 'Each', sort_order = 30,
  summary = 'We map how work really gets done, fix the bottlenecks, and write the standard operating procedures your team follows.',
  best_for = 'Teams with inconsistent results, tribal knowledge, or a growth push coming.',
  outcomes = array['Documented, repeatable processes', 'Faster onboarding of new hires', 'Fewer handoff mistakes'],
  pricing_model = 'Fixed Fee', price_min = 2500, price_max = null, default_rate = 2500,
  price_note = 'Includes up to 3 processes and 5 SOPs. Extra SOPs $450 each.',
  duration_min_weeks = 3, duration_max_weeks = 5, duration_label = '3–5 Weeks',
  phases = '[{"name":"Pick Processes","start_week":0,"end_week":1,"steps":["Choose up to 3 processes","Gather existing docs"]},
             {"name":"Mapping Workshops","start_week":1,"end_week":3,"steps":["Facilitated sessions (2 hrs each)","Current and future-state maps"]},
             {"name":"Write SOPs","start_week":2,"end_week":5,"steps":["Up to 5 written SOPs","One revision round"]}]'::jsonb,
  deliverables = array['Process maps (current + future)', 'Up to 5 SOPs', 'Rollout checklist'],
  not_included = array['Training sessions (available hourly)', 'Software configuration'],
  client_responsibilities = array['Process owners attend workshops', 'Review SOP drafts within 1 week'],
  client_visible = true
where code = 'PC-100';

update public.services set name = 'Technology & Software Review', kind = 'Core Service', unit = 'Each', sort_order = 40,
  summary = 'A vendor-neutral review of the software you pay for, what is overlapping, and what is missing.',
  best_for = 'Businesses with 5+ software subscriptions or a system that no longer fits.',
  outcomes = array['Fewer, better-fit tools', 'Lower software spend', 'A clear roadmap'],
  pricing_model = 'Fixed Fee', price_min = 2500, price_max = null, default_rate = 2500,
  price_note = '50% at kickoff, 50% on delivery.',
  duration_min_weeks = 2, duration_max_weeks = 4, duration_label = '2–4 Weeks',
  phases = '[{"name":"Inventory","start_week":0,"end_week":1,"steps":["List every tool, seat and cost"]},
             {"name":"Review","start_week":1,"end_week":3,"steps":["User interviews","Overlap and gap analysis"]},
             {"name":"Roadmap","start_week":2,"end_week":4,"steps":["Recommendations and roadmap"]}]'::jsonb,
  deliverables = array['Software inventory', 'Recommendations', '12-month roadmap'],
  not_included = array['Data migration', 'Vendor contracts on your behalf'],
  client_responsibilities = array['Admin access or exports for key tools'],
  client_visible = true
where code = 'TR-100';

update public.services set name = 'Implementation Support', kind = 'Core Service', unit = 'Month', sort_order = 50,
  summary = 'Hands-on help putting recommendations into place, as a monthly retainer or by the hour.',
  best_for = 'Clients who finished an audit and want help making changes stick.',
  outcomes = array['Recommendations actually implemented', 'Accountability and check-ins'],
  pricing_model = 'Retainer', price_min = 1500, price_max = null, default_rate = 1500,
  price_note = 'Or $150/hour for one-off help. 3-month minimum on retainer.',
  duration_min_weeks = 4, duration_max_weeks = 12, duration_label = '1–3 Months',
  phases = '[{"name":"Plan","start_week":0,"end_week":1,"steps":["Confirm priorities"]},
             {"name":"Implement","start_week":1,"end_week":10,"steps":["Weekly check-ins","Vendor and staff coordination"]},
             {"name":"Review","start_week":10,"end_week":12,"steps":["Results review"]}]'::jsonb,
  deliverables = array['Monthly progress report'],
  not_included = array['Hardware or software purchases'],
  client_responsibilities = array['Weekly 30-min check-in'],
  client_visible = true
where code = 'IM-200';

update public.services set name = 'Site Visit Day', kind = 'Add-On', unit = 'Day', sort_order = 60,
  summary = 'An extra full day on site.', pricing_model = 'Per Day', price_min = 1200, default_rate = 1200,
  duration_min_weeks = 0, duration_max_weeks = 0, duration_label = '1 Day', client_visible = true
where code = 'EA-110';

update public.services set name = 'Additional SOP', kind = 'Add-On', unit = 'Each', sort_order = 70,
  summary = 'One more written standard operating procedure.', pricing_model = 'Per Item', price_min = 450, default_rate = 450,
  duration_min_weeks = 0, duration_max_weeks = 1, duration_label = '3–5 Days', client_visible = true
where code = 'PC-110';

update public.services set name = 'Consulting Hour', kind = 'Add-On', unit = 'Hour', sort_order = 80,
  summary = 'One-off advisory or hands-on time.', pricing_model = 'Hourly', price_min = 150, default_rate = 150,
  duration_min_weeks = 0, duration_max_weeks = 0, duration_label = 'As Needed', client_visible = true
where code = 'IM-100';

update public.services set name = 'Savings Contingency Fee', kind = 'Add-On', unit = 'Each', sort_order = 90,
  summary = 'A share of verified savings, billed as savings show up on your bills.', pricing_model = 'Contingency', contingency_pct = 30,
  default_rate = null, price_note = 'Percent of first-year verified savings.', duration_label = 'As Verified', client_visible = true
where code = 'BR-200';

update public.services set name = 'Travel & Mileage', kind = 'Expense', unit = 'Mile', sort_order = 100,
  summary = 'Reimbursable travel beyond 50 miles.', pricing_model = 'Per Mile', price_min = 0.70, default_rate = 0.70,
  duration_label = null, client_visible = false
where code = 'EXP-100';

-- Suggested add-ons per core service
update public.services set addon_ids = array(select id from public.services where code in ('EA-110', 'EXP-100') order by sort_order) where code = 'EA-100';
update public.services set addon_ids = array(select id from public.services where code = 'BR-200') where code = 'BR-100';
update public.services set addon_ids = array(select id from public.services where code = 'PC-110') where code = 'PC-100';
update public.services set addon_ids = array(select id from public.services where code = 'IM-100') where code = 'IM-200';

-- ---------- services_default_rate_sync (applied as a second migration) ----------
-- Keeps default_rate (used by Document Studio lines) equal to price_min; contingency services have no rate.
create or replace function public.services_sync_default_rate()
returns trigger language plpgsql security invoker set search_path = '' as $$
begin
  if new.pricing_model is not null then
    new.default_rate := case when new.pricing_model = 'Contingency' then null else new.price_min end;
  end if;
  return new;
end $$;
revoke execute on function public.services_sync_default_rate() from public, anon, authenticated;
drop trigger if exists services_sync_default_rate on public.services;
create trigger services_sync_default_rate before insert or update on public.services
  for each row execute function public.services_sync_default_rate();
