-- Document Studio: invoices, proposals, contracts and change orders.
alter table public.companies add column if not exists payment_terms text;
alter table public.companies add column if not exists billing_email text;

create table public.doc_counters (
  doc_type text primary key,
  last_no integer not null
);

create table public.documents (
  id uuid primary key default gen_random_uuid(),
  number text unique,
  doc_type text not null check (doc_type in ('invoice','proposal','contract','change_order')),
  status text not null default 'Draft',
  title text,
  company_id uuid not null references public.companies(id) on delete restrict,
  engagement_id uuid references public.engagements(id) on delete set null,
  contact_id uuid references public.contacts(id) on delete set null,
  bill_to_address text,
  issue_date date not null default current_date,
  due_date date,
  valid_until date,
  terms text,
  client_po text,
  subtotal numeric(14,2) not null default 0,
  discount_total numeric(14,2) not null default 0,
  tax_rate numeric(7,4) not null default 0,
  tax_amount numeric(14,2) not null default 0,
  total numeric(14,2) not null default 0,
  retainage_pct numeric(7,4) not null default 0,
  retainage_amount numeric(14,2) not null default 0,
  amount_paid numeric(14,2) not null default 0,
  balance_due numeric(14,2) not null default 0,
  summary text,
  notes text,
  settings jsonb not null default '{}'::jsonb,
  extras jsonb not null default '{}'::jsonb,
  source_doc_id uuid references public.documents(id) on delete set null,
  is_example boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  sent_at timestamptz,
  created_by uuid default auth.uid() references auth.users(id) on delete set null
);
create index documents_company_idx on public.documents(company_id);
create index documents_engagement_idx on public.documents(engagement_id);
create index documents_type_idx on public.documents(doc_type);

create table public.document_sections (
  id uuid primary key default gen_random_uuid(),
  document_id uuid not null references public.documents(id) on delete cascade,
  title text not null default '',
  sort integer not null default 0
);
create index document_sections_doc_idx on public.document_sections(document_id);

create table public.document_lines (
  id uuid primary key default gen_random_uuid(),
  document_id uuid not null references public.documents(id) on delete cascade,
  section_id uuid references public.document_sections(id) on delete cascade,
  item_no text,
  service_id uuid references public.services(id) on delete set null,
  code text,
  description text not null default '',
  detail text,
  qty numeric(14,4) not null default 1,
  unit text,
  rate numeric(14,2) not null default 0,
  is_reimbursable boolean not null default false,
  sort integer not null default 0
);
create index document_lines_doc_idx on public.document_lines(document_id);

create table public.document_discounts (
  id uuid primary key default gen_random_uuid(),
  document_id uuid not null references public.documents(id) on delete cascade,
  label text not null default 'Discount',
  kind text not null default 'percent' check (kind in ('percent','amount')),
  value numeric(14,4) not null default 0,
  scope text not null default 'document', -- 'document' or a document_sections.id
  enabled boolean not null default true,
  sort integer not null default 0
);
create index document_discounts_doc_idx on public.document_discounts(document_id);

create table public.document_options (
  id uuid primary key default gen_random_uuid(),
  document_id uuid not null references public.documents(id) on delete cascade,
  description text not null default '',
  detail text,
  amount numeric(14,2) not null default 0,
  included boolean not null default false,
  sort integer not null default 0
);
create index document_options_doc_idx on public.document_options(document_id);

create table public.document_payments (
  id uuid primary key default gen_random_uuid(),
  document_id uuid not null references public.documents(id) on delete cascade,
  paid_on date not null default current_date,
  amount numeric(14,2) not null default 0,
  method text,
  reference text,
  created_at timestamptz not null default now()
);
create index document_payments_doc_idx on public.document_payments(document_id);

create table public.contract_clauses (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  category text,
  body text not null default '',
  default_included boolean not null default true,
  sort integer not null default 0,
  active boolean not null default true
);

create table public.document_clauses (
  id uuid primary key default gen_random_uuid(),
  document_id uuid not null references public.documents(id) on delete cascade,
  clause_id uuid references public.contract_clauses(id) on delete set null,
  title text not null default '',
  body text not null default '',
  included boolean not null default true,
  sort integer not null default 0
);
create index document_clauses_doc_idx on public.document_clauses(document_id);

create table public.org_settings (
  id integer primary key default 1 check (id = 1),
  company_name text not null default 'Selah Consulting',
  tagline text default 'Turn insight into impact.',
  website text default 'selahimpact.com',
  email text default 'nathan@selahimpact.com',
  phone text default '(423) 555-0100',
  address1 text default '100 Market Street, Suite 200',
  city text default 'Chattanooga',
  state text default 'TN',
  postal_code text default '37402',
  default_terms text default 'Net 15',
  default_tax_rate numeric(7,4) not null default 0,
  default_valid_days integer not null default 30,
  invoice_footer text default 'Thank you for your business. Questions about this invoice? Email nathan@selahimpact.com.',
  remit_to text default 'Selah Consulting, 100 Market Street, Suite 200, Chattanooga, TN 37402',
  pay_online_text text default 'Pay by ACH or card using the secure link in your invoice email, or mail a check to the remit-to address.',
  signer_name text default 'Nathan',
  signer_title text default 'Principal, Selah Consulting',
  updated_at timestamptz not null default now()
);
insert into public.org_settings (id) values (1) on conflict do nothing;

-- Atomic per-type numbering: INV-1001, PRO-1001, CTR-1001, CO-1001
create or replace function public.assign_document_number() returns trigger
language plpgsql security definer set search_path = public as $$
declare n integer; prefix text;
begin
  if new.number is null or new.number = '' then
    insert into public.doc_counters(doc_type, last_no) values (new.doc_type, 1001)
      on conflict (doc_type) do update set last_no = public.doc_counters.last_no + 1
      returning last_no into n;
    prefix := case new.doc_type when 'invoice' then 'INV' when 'proposal' then 'PRO' when 'contract' then 'CTR' else 'CO' end;
    new.number := prefix || '-' || n;
  end if;
  return new;
end $$;
create trigger documents_number before insert on public.documents for each row execute function public.assign_document_number();

create or replace function public.touch_document() returns trigger language plpgsql as $$
begin new.updated_at := now(); return new; end $$;
create trigger documents_touch before update on public.documents for each row execute function public.touch_document();

-- Save a whole document (header + all child rows) in one transaction. RLS still applies.
-- Empty strings must be sent as null. Updates never touch number/doc_type/created_by.
create or replace function public.save_document(p jsonb) returns uuid
language plpgsql security invoker set search_path = public as $$
declare r public.documents; d_id uuid;
begin
  if not public.is_admin() then raise exception 'Your account does not have permission to edit documents.'; end if;
  r := jsonb_populate_record(null::public.documents, p->'doc');
  d_id := r.id;
  if d_id is not null and exists (select 1 from public.documents where id = d_id) then
    update public.documents set status = coalesce(r.status,'Draft'), title = r.title, company_id = r.company_id,
      engagement_id = r.engagement_id, contact_id = r.contact_id, bill_to_address = r.bill_to_address,
      issue_date = coalesce(r.issue_date, current_date), due_date = r.due_date, valid_until = r.valid_until, terms = r.terms,
      client_po = r.client_po, subtotal = coalesce(r.subtotal,0), discount_total = coalesce(r.discount_total,0),
      tax_rate = coalesce(r.tax_rate,0), tax_amount = coalesce(r.tax_amount,0), total = coalesce(r.total,0),
      retainage_pct = coalesce(r.retainage_pct,0), retainage_amount = coalesce(r.retainage_amount,0),
      amount_paid = coalesce(r.amount_paid,0), balance_due = coalesce(r.balance_due,0), summary = r.summary, notes = r.notes,
      settings = coalesce(r.settings,'{}'::jsonb), extras = coalesce(r.extras,'{}'::jsonb), source_doc_id = r.source_doc_id,
      sent_at = coalesce(r.sent_at, sent_at)
    where id = d_id;
  else
    if d_id is null then d_id := gen_random_uuid(); end if;
    insert into public.documents (id, doc_type, status, title, company_id, engagement_id, contact_id, bill_to_address,
      issue_date, due_date, valid_until, terms, client_po, subtotal, discount_total, tax_rate, tax_amount, total,
      retainage_pct, retainage_amount, amount_paid, balance_due, summary, notes, settings, extras, source_doc_id, sent_at, is_example)
    values (d_id, r.doc_type, coalesce(r.status,'Draft'), r.title, r.company_id, r.engagement_id, r.contact_id, r.bill_to_address,
      coalesce(r.issue_date, current_date), r.due_date, r.valid_until, r.terms, r.client_po, coalesce(r.subtotal,0),
      coalesce(r.discount_total,0), coalesce(r.tax_rate,0), coalesce(r.tax_amount,0), coalesce(r.total,0),
      coalesce(r.retainage_pct,0), coalesce(r.retainage_amount,0), coalesce(r.amount_paid,0), coalesce(r.balance_due,0),
      r.summary, r.notes, coalesce(r.settings,'{}'::jsonb), coalesce(r.extras,'{}'::jsonb), r.source_doc_id, r.sent_at,
      coalesce(r.is_example,false));
  end if;

  delete from public.document_sections where document_id = d_id;
  delete from public.document_lines where document_id = d_id;
  delete from public.document_discounts where document_id = d_id;
  delete from public.document_options where document_id = d_id;
  delete from public.document_payments where document_id = d_id;
  delete from public.document_clauses where document_id = d_id;

  insert into public.document_sections (id, document_id, title, sort)
    select coalesce(x.id, gen_random_uuid()), d_id, coalesce(x.title,''), coalesce(x.sort,0)
    from jsonb_to_recordset(coalesce(p->'sections','[]'::jsonb)) as x(id uuid, title text, sort int);
  insert into public.document_lines (id, document_id, section_id, item_no, service_id, code, description, detail, qty, unit, rate, is_reimbursable, sort)
    select coalesce(x.id, gen_random_uuid()), d_id, x.section_id, x.item_no, x.service_id, x.code, coalesce(x.description,''), x.detail,
      coalesce(x.qty,0), x.unit, coalesce(x.rate,0), coalesce(x.is_reimbursable,false), coalesce(x.sort,0)
    from jsonb_to_recordset(coalesce(p->'lines','[]'::jsonb)) as x(id uuid, section_id uuid, item_no text, service_id uuid, code text,
      description text, detail text, qty numeric, unit text, rate numeric, is_reimbursable boolean, sort int);
  insert into public.document_discounts (id, document_id, label, kind, value, scope, enabled, sort)
    select coalesce(x.id, gen_random_uuid()), d_id, coalesce(x.label,'Discount'), coalesce(x.kind,'percent'), coalesce(x.value,0),
      coalesce(x.scope,'document'), coalesce(x.enabled,true), coalesce(x.sort,0)
    from jsonb_to_recordset(coalesce(p->'discounts','[]'::jsonb)) as x(id uuid, label text, kind text, value numeric, scope text, enabled boolean, sort int);
  insert into public.document_options (id, document_id, description, detail, amount, included, sort)
    select coalesce(x.id, gen_random_uuid()), d_id, coalesce(x.description,''), x.detail, coalesce(x.amount,0), coalesce(x.included,false), coalesce(x.sort,0)
    from jsonb_to_recordset(coalesce(p->'options','[]'::jsonb)) as x(id uuid, description text, detail text, amount numeric, included boolean, sort int);
  insert into public.document_payments (id, document_id, paid_on, amount, method, reference)
    select coalesce(x.id, gen_random_uuid()), d_id, coalesce(x.paid_on, current_date), coalesce(x.amount,0), x.method, x.reference
    from jsonb_to_recordset(coalesce(p->'payments','[]'::jsonb)) as x(id uuid, paid_on date, amount numeric, method text, reference text);
  insert into public.document_clauses (id, document_id, clause_id, title, body, included, sort)
    select coalesce(x.id, gen_random_uuid()), d_id, x.clause_id, coalesce(x.title,''), coalesce(x.body,''), coalesce(x.included,true), coalesce(x.sort,0)
    from jsonb_to_recordset(coalesce(p->'clauses','[]'::jsonb)) as x(id uuid, clause_id uuid, title text, body text, included boolean, sort int);
  return d_id;
end $$;

-- Row-level security: admin/staff only (client portal access comes later).
do $$ declare t text; begin
  foreach t in array array['doc_counters','documents','document_sections','document_lines','document_discounts','document_options','document_payments','contract_clauses','document_clauses','org_settings'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy "Admins manage %s" on public.%I for all using (public.is_admin()) with check (public.is_admin())', t, t);
  end loop;
end $$;
