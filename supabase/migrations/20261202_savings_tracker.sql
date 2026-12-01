-- Applied 2026-12-02. Bill audit Savings Tracker: per-engagement savings terms (editable share, period, billing plan),
-- vendor-by-vendor savings, and which billing-schedule rows have been turned into invoices.
-- Admin-only for now; the client portal will read client-safe fields through its own policy later.

/* Company-wide defaults (Settings → Document Defaults) */
alter table public.org_settings add column if not exists default_savings_share numeric(6,3) not null default 25;
alter table public.org_settings add column if not exists default_share_months int not null default 12;
alter table public.org_settings add column if not exists default_upfront_discount numeric(6,3) not null default 5;
alter table public.org_settings add column if not exists default_review_fee numeric(12,2) not null default 0;

/* Terms for one engagement. Every field is editable per client. */
create table if not exists public.savings_terms (
  engagement_id uuid primary key references public.engagements(id) on delete cascade,
  review_fee numeric(12,2) not null default 0,
  share_pct numeric(6,3) not null default 25 check (share_pct >= 0 and share_pct <= 100),
  share_months int not null default 12 check (share_months between 1 and 120),
  start_month date,                                   -- first month the new rates show up (1st of the month)
  plan text not null default 'monthly' check (plan in ('monthly', 'periodic', 'upfront')),
  cadence_months int not null default 6 check (cadence_months between 1 and 60),
  upfront_discount_pct numeric(6,3) not null default 5 check (upfront_discount_pct >= 0 and upfront_discount_pct <= 100),
  share_on_credits boolean not null default true,     -- also take the share of one-time refunds/credits recovered
  credit_review_fee boolean not null default false,   -- review fee counts toward the savings share
  updated_at timestamptz not null default now()
);

/* Vendor-by-vendor savings. Discovery data (gathered during the engagement). */
create table if not exists public.savings_vendors (
  id uuid primary key default gen_random_uuid(),
  engagement_id uuid not null references public.engagements(id) on delete cascade,
  vendor text not null,
  category text,
  was_monthly numeric(12,2) not null default 0,
  now_monthly numeric(12,2) not null default 0,
  one_time_credit numeric(12,2) not null default 0,
  status text not null default 'Estimated' check (status in ('Estimated', 'Verified')),
  verified_on date,
  notes text,                                          -- internal only
  collected text not null default 'Discovery' check (collected in ('Intake', 'Discovery')),
  sort int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists savings_vendors_eng_idx on public.savings_vendors (engagement_id, sort);

/* Billing-schedule rows already invoiced (row 0 = first invoice). */
create table if not exists public.savings_invoices (
  id uuid primary key default gen_random_uuid(),
  engagement_id uuid not null references public.engagements(id) on delete cascade,
  period_index int not null,
  document_id uuid references public.documents(id) on delete set null,
  amount numeric(12,2) not null default 0,
  created_at timestamptz not null default now(),
  unique (engagement_id, period_index)
);

alter table public.savings_terms enable row level security;
alter table public.savings_vendors enable row level security;
alter table public.savings_invoices enable row level security;
do $$ declare t text; begin
  foreach t in array array['savings_terms', 'savings_vendors', 'savings_invoices'] loop
    execute format('drop policy if exists %I on public.%I', t || '_admin_all', t);
    execute format('create policy %I on public.%I for all to authenticated using (public.is_admin()) with check (public.is_admin())', t || '_admin_all', t);
  end loop;
end $$;

/* Fee clause for bill audit contracts (optional; uses the savings fill-in fields). */
insert into public.contract_clauses (title, category, body, default_included, sort, active)
select 'Bill Audit Fees', 'Fees',
  '<p>{{client}} will pay {{selah}} a flat review fee of {{review_fee}}, due at signing{{review_fee_credit}}. In addition, {{client}} will pay {{selah}} {{savings_share}} of the verified savings {{selah}} achieves, for {{share_months}} beginning with the first bill that shows the new rate{{credits_clause}}.</p><p>The savings share will be invoiced {{billing_plan}}. Savings are counted only once confirmed on an actual bill or statement, and {{selah}} will provide a savings summary with each invoice.</p>',
  false, 25, true
where not exists (select 1 from public.contract_clauses where title = 'Bill Audit Fees');

-- Applied 2026-12-02 (savings_invoices_coverage): what each invoice covered, so the schedule continues from the
-- months already billed (even if the payment plan changes midway) and one-time credits / fee credits apply once.
alter table public.savings_invoices add column if not exists label text;
alter table public.savings_invoices add column if not exists start_month date;
alter table public.savings_invoices add column if not exists months_covered int not null default 1;
alter table public.savings_invoices add column if not exists credit_share numeric(12,2) not null default 0;
alter table public.savings_invoices add column if not exists fee_credit numeric(12,2) not null default 0;
