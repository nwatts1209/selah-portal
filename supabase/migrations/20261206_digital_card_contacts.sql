-- Digital business card (selahimpact.com/card): "Share Your Info" swaps arrive as website_inquiries with source 'Digital Card'.
-- People may share only a phone number, so email is optional when a phone is given.
alter table public.website_inquiries alter column email drop not null;
alter table public.website_inquiries drop constraint if exists website_inquiries_reachable;
alter table public.website_inquiries add constraint website_inquiries_reachable check (nullif(trim(email), '') is not null or nullif(trim(phone), '') is not null);

drop policy if exists "Anyone can submit a website inquiry" on public.website_inquiries;
create policy "Anyone can submit a website inquiry" on public.website_inquiries for insert to anon, authenticated
  with check (status = 'New' and source in ('Website', 'Digital Card') and internal_notes is null and company_id is null and contact_id is null);

create or replace function public.inquiry_to_crm() returns trigger language plpgsql security definer set search_path = public as $$
declare details text; co_id uuid; ct_id uuid; first text; rest text; card boolean := new.source = 'Digital Card';
  label text; src text; title text;
begin
  label := case when card then 'Digital Card' else 'Website Lead' end;
  src := case when card then 'Digital Card' else 'Website Inquiry' end;
  if card then
    details := concat_ws(E'\n', 'Shared their details from the digital business card (' || to_char(new.created_at at time zone 'America/New_York', 'Mon DD, YYYY') || ').',
      'Phone: ' || nullif(new.phone, ''), 'Email: ' || nullif(new.email, ''), 'Where we met: ' || nullif(new.challenge, ''));
  else
    details := concat_ws(E'\n', 'From the website consultation form (' || to_char(new.created_at at time zone 'America/New_York', 'Mon DD, YYYY') || ').',
      'Phone: ' || nullif(new.phone, ''), 'Employees: ' || nullif(new.company_size, ''),
      case when cardinality(new.interests) > 0 then 'Interested in: ' || array_to_string(new.interests, ', ') end,
      'Biggest challenge: ' || nullif(new.challenge, ''), 'Best times: ' || nullif(new.preferred_times, ''), 'Heard about us: ' || nullif(new.how_heard, ''));
  end if;

  co_id := new.company_id;
  if co_id is null and nullif(trim(new.company), '') is not null then
    select id into co_id from public.companies where lower(name) = lower(trim(new.company)) limit 1;
    if co_id is null then
      insert into public.companies (name, status, lead_source, notes, tags)
        values (trim(new.company), 'Lead', src, details, array[label]) returning id into co_id;
    else
      update public.companies set tags = case when label = any(tags) then tags else tags || label end,
        notes = concat_ws(E'\n\n', notes, details) where id = co_id;
    end if;
  end if;

  ct_id := new.contact_id;
  if ct_id is null then
    if nullif(trim(new.email), '') is not null then
      select id into ct_id from public.contacts where lower(email) = lower(trim(new.email)) limit 1;
    end if;
    if ct_id is null then
      first := split_part(trim(new.name), ' ', 1);
      rest := nullif(trim(substr(trim(new.name), length(first) + 1)), '');
      insert into public.contacts (first_name, last_name, email, phone_mobile, job_title, company_id, notes, lead_source)
        values (first, rest, nullif(trim(new.email), ''), nullif(trim(new.phone), ''), nullif(new.job_title, ''), co_id, details, src) returning id into ct_id;
    else
      update public.contacts set company_id = coalesce(company_id, co_id), phone_mobile = coalesce(phone_mobile, nullif(trim(new.phone), '')),
        notes = case when card then concat_ws(E'\n\n', notes, details) else notes end where id = ct_id;
    end if;
  end if;

  update public.website_inquiries set company_id = co_id, contact_id = ct_id where id = new.id;

  title := case when card then 'New card contact: ' else 'New website lead: ' end || new.name;
  perform public.add_notification('website_lead', title,
    case when card then concat_ws(' · ', nullif(trim(new.company), ''), nullif(trim(new.challenge), ''))
      else concat_ws(' · ', nullif(trim(new.company), ''), nullif(array_to_string(new.interests, ', '), '')) end,
    case when co_id is not null then '/companies/' || co_id else '/contacts/' || ct_id end, new.id);
  return new;
exception when others then
  perform public.add_notification('website_lead', case when card then 'New card contact: ' else 'New website lead: ' end || new.name,
    'Could not add to the CRM automatically: ' || sqlerrm, '/website?s=requests', new.id);
  return new;
end $$;
