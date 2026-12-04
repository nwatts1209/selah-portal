-- Engagement page v2: Discovery "Who Answers", calculator notes + comparisons, client choosing an option.

-- Discovery: who usually answers a question (library default) and per client.
alter table public.discovery_questions add column if not exists audience text;
alter table public.engagement_questions add column if not exists audience text;

-- Calculators: a short label per saved calculation (e.g. "Verizon · Business Unlimited Quote"), the pasted
-- features/notes as typed, and the auto-formatted bullet list built from them.
alter table public.calculations
  add column if not exists label text,
  add column if not exists notes_raw text,
  add column if not exists notes_list text[] not null default '{}';

-- Findings can point back to the calculation / comparison they came from.
alter table public.findings
  add column if not exists calculation_id uuid references public.calculations(id) on delete set null,
  add column if not exists comparison_id uuid;

-- Comparisons: 2–4 saved calculations from the SAME calculator, side by side.
create table if not exists public.calc_comparisons (
  id uuid primary key default gen_random_uuid(),
  engagement_id uuid not null references public.engagements(id) on delete cascade,
  calc_key text not null,
  title text,
  calc_ids uuid[] not null check (cardinality(calc_ids) between 2 and 4),
  base_id uuid,            -- the option the others are measured against ("Current")
  recommended_id uuid,     -- Nathan's pick
  finding_id uuid references public.findings(id) on delete set null,
  sent_at timestamptz,     -- sent to the client to choose
  chosen_id uuid,          -- the client's pick
  chosen_at timestamptz,
  chosen_by text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists calc_comparisons_eng on public.calc_comparisons(engagement_id);
alter table public.calc_comparisons enable row level security;
create policy "Admins manage calc_comparisons" on public.calc_comparisons for all using (public.is_admin()) with check (public.is_admin());
alter table public.findings drop constraint if exists findings_comparison_fk;
alter table public.findings add constraint findings_comparison_fk foreign key (comparison_id) references public.calc_comparisons(id) on delete set null;

alter table public.notifications drop constraint if exists notifications_kind_check;
alter table public.notifications add constraint notifications_kind_check check (kind = any (array['website_lead','doc_opened','doc_signed','doc_completed','link_expired','email_failed','portal_message','portal_answer','portal_approval','portal_upload','portal_choice']));

-- Client side: the comparisons sent to this client, client-safe only (no fees, no internal notes).
create or replace function public.client_comparisons() returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', cc.id, 'title', cc.title, 'calc_key', cc.calc_key, 'engagement_id', cc.engagement_id,
    'base_id', cc.base_id, 'recommended_id', cc.recommended_id, 'chosen_id', cc.chosen_id, 'chosen_at', cc.chosen_at, 'sent_at', cc.sent_at,
    'options', (select jsonb_agg(jsonb_build_object('id', c.id, 'label', coalesce(c.label, c.title), 'inputs', c.inputs, 'results', c.results,
                 'annual_value', c.annual_value, 'features', c.notes_list) order by array_position(cc.calc_ids, c.id))
                from public.calculations c where c.id = any(cc.calc_ids))
  ) order by cc.sent_at desc), '[]'::jsonb)
  from public.calc_comparisons cc join public.engagements e on e.id = cc.engagement_id
  where e.company_id = public.client_company_id() and cc.sent_at is not null
$$;

create or replace function public.client_choose_option(p_comparison uuid, p_choice uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare cid uuid := public.client_company_id(); cc public.calc_comparisons; who text; lbl text;
begin
  if cid is null then raise exception 'Not signed in to the client portal.'; end if;
  select x.* into cc from public.calc_comparisons x join public.engagements e on e.id = x.engagement_id
    where x.id = p_comparison and e.company_id = cid and x.sent_at is not null;
  if cc.id is null then raise exception 'That comparison could not be found.'; end if;
  if not (p_choice = any(cc.calc_ids)) then raise exception 'Pick one of the options shown.'; end if;
  select coalesce(c.full_name, trim(concat(c.first_name,' ',c.last_name))) into who from public.contacts c where c.id = public.client_contact_id();
  select coalesce(label, title) into lbl from public.calculations where id = p_choice;
  update public.calc_comparisons set chosen_id = p_choice, chosen_at = now(), chosen_by = who, updated_at = now() where id = cc.id;
  insert into public.portal_messages (company_id, engagement_id, sender, author_id, author_name, body)
    values (cid, cc.engagement_id, 'system', auth.uid(), who, who || ' chose: ' || coalesce(lbl, 'an option') || coalesce(' (' || cc.title || ')', ''));
  insert into public.notifications (kind, title, body, link, ref_id)
    values ('portal_choice', who || ' made a choice', coalesce(cc.title || ': ', '') || coalesce(lbl, ''), '/engagements/' || cc.engagement_id || '?tab=calculators', cc.id);
  return jsonb_build_object('ok', true);
end $$;
revoke all on function public.client_comparisons(), public.client_choose_option(uuid, uuid) from public, anon;
grant execute on function public.client_comparisons(), public.client_choose_option(uuid, uuid) to authenticated;
