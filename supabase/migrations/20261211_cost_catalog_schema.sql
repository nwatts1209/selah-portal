-- PENDING (not applied). Cost item catalog, part 1 of 2: schema only (additive).
-- Five catalog types, retired items, the Pricing Recipe, packages, and the As You Save plan on savings terms.

-- ---------- services: new kinds, retired flag, pricing recipe, package price ----------
alter table public.services drop constraint if exists services_kind_check;
alter table public.services add constraint services_kind_check
  check (kind in ('Core Service', 'Add-On', 'Hourly & Day Rate', 'Package', 'Expense'));

alter table public.services
  add column if not exists retired boolean not null default false,   -- kept for old documents, gone from the picker
  add column if not exists pricing_recipe jsonb,                     -- review fee + savings share + payment options
  add column if not exists package_price numeric(12,2) check (package_price is null or package_price >= 0);

-- Recipe shape: {fee_per_bill, credit_fee, share_pct, share_months,
--   options: {full: {on, discount_pct}, monthly: {on, payments}, as_you_save: {on, months}}}
alter table public.services drop constraint if exists services_pricing_recipe_object;
alter table public.services add constraint services_pricing_recipe_object
  check (pricing_recipe is null or jsonb_typeof(pricing_recipe) = 'object');

-- ---------- packages: the items inside each package ----------
create table if not exists public.service_package_items (
  id uuid primary key default gen_random_uuid(),
  package_id uuid not null references public.services(id) on delete cascade,
  item_id uuid not null references public.services(id) on delete restrict,
  qty numeric(10,2) not null default 1 check (qty > 0),
  sort int not null default 0,
  created_at timestamptz not null default now(),
  constraint service_package_items_not_self check (package_id <> item_id),
  constraint service_package_items_unique unique (package_id, item_id)
);
create index if not exists service_package_items_package_idx on public.service_package_items(package_id);
create index if not exists service_package_items_item_idx on public.service_package_items(item_id);

alter table public.service_package_items enable row level security;
drop policy if exists "Admins manage service_package_items" on public.service_package_items;
create policy "Admins manage service_package_items" on public.service_package_items
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- ---------- savings_terms: locked savings, As You Save plan, credit on by default ----------
alter table public.savings_terms
  add column if not exists locked_monthly_savings numeric(12,2) check (locked_monthly_savings is null or locked_monthly_savings >= 0),
  add column if not exists save_months int not null default 36 check (save_months between 1 and 120);

alter table public.savings_terms drop constraint if exists savings_terms_plan_check;
alter table public.savings_terms add constraint savings_terms_plan_check
  check (plan in ('monthly', 'periodic', 'upfront', 'as_you_save'));

alter table public.savings_terms alter column credit_review_fee set default true;
alter table public.savings_terms alter column share_pct set default 30;
alter table public.savings_terms alter column share_months set default 36;
alter table public.savings_terms alter column upfront_discount_pct set default 10;

-- ---------- org_settings: new company defaults (30% · 36 Mo · 10% off) ----------
alter table public.org_settings alter column default_savings_share set default 30;
alter table public.org_settings alter column default_share_months set default 36;
alter table public.org_settings alter column default_upfront_discount set default 10;
