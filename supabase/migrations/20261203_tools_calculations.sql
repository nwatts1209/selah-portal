-- Applied 2026-12-03. Tools page: calculations saved to a company. If the company has no engagement of the matching
-- kind, the calculation shows on the company profile as a Recommended Solution (a lead to follow up on).
-- Internal only (admin): never shown to clients.

alter table public.org_settings add column if not exists default_card_rate numeric(6,3) not null default 2.75;  -- national average all-in card rate

create table if not exists public.calculations (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  engagement_id uuid references public.engagements(id) on delete set null,
  calc_key text not null,                         -- which calculator (bill, merchant, seats, loaded, waste, roi, price, retainer)
  title text not null,
  summary text,                                   -- one line, e.g. "Overpaying ≈ $1,188/yr on card processing"
  annual_value numeric(14,2),                     -- yearly dollar opportunity (for sorting / totals)
  suggested_type text,                            -- engagement type that would deliver it, e.g. "Bill & Vendor Cost Review"
  inputs jsonb not null default '{}'::jsonb,
  results jsonb not null default '{}'::jsonb,
  status text not null default 'Recommended' check (status in ('Recommended', 'Attached', 'Engagement Started', 'Dismissed', 'Saved')),
  collected text not null default 'Discovery' check (collected in ('Intake', 'Discovery')),
  created_by uuid references auth.users(id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists calculations_company_idx on public.calculations (company_id, created_at desc);
create index if not exists calculations_engagement_idx on public.calculations (engagement_id);
alter table public.calculations enable row level security;
drop policy if exists calculations_admin_all on public.calculations;
create policy calculations_admin_all on public.calculations for all to authenticated using (public.is_admin()) with check (public.is_admin());
