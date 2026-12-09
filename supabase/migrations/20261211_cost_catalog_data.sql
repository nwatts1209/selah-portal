-- PENDING (not applied). Cost item catalog, part 2 of 2: data. Run after 20261211_cost_catalog_schema.sql.
-- Only touches catalog rows and company defaults. Existing engagements' savings terms are NOT changed.

-- BR-100: $500 per bill (credited if successful), 30% of savings for 36 months,
-- paid in full (10% off), in 12 payments, or as they save over 36 months.
update public.services set
  pricing_recipe = '{"fee_per_bill":500,"credit_fee":true,"share_pct":30,"share_months":36,
    "options":{"full":{"on":true,"discount_pct":10},"monthly":{"on":true,"payments":12},"as_you_save":{"on":true,"months":36}}}'::jsonb,
  unit = 'Bill', price_min = 500, default_rate = 500, contingency_pct = 30,
  price_note = 'Review fee always charged; credited off the share balance if we save you money.'
where code = 'BR-100';

-- BR-200 "30% of first-year savings" is replaced by the BR-100 savings share. Old documents keep showing it.
update public.services set retired = true, active = false, client_visible = false where code = 'BR-200';
update public.services set addon_ids = array_remove(addon_ids, (select id from public.services where code = 'BR-200'))
where code = 'BR-100' and exists (select 1 from public.services where code = 'BR-200');

-- Hourly & day rates get their own type.
update public.services set kind = 'Hourly & Day Rate' where code in ('IM-100', 'EA-110');

-- Suggested rates: hidden from clients until Nathan sets the price.
insert into public.services (code, name, kind, pricing_model, unit, price_min, default_rate, summary, price_note, duration_label, client_visible, active, sort_order)
select 'HR-120', 'Travel Time', 'Hourly & Day Rate', 'Hourly', 'Hour', null, null,
  'Travel to a client beyond 50 miles.', 'Suggested: half your hourly rate. Set your price.', 'As Needed', false, true, 84
where not exists (select 1 from public.services where code = 'HR-120');

insert into public.services (code, name, kind, pricing_model, unit, price_min, default_rate, summary, price_note, duration_label, client_visible, active, sort_order)
select 'HR-130', 'Rush / After-Hours', 'Hourly & Day Rate', 'Hourly', 'Hour', null, null,
  'Rush work or work outside business hours.', 'Suggested: 1.5× your hourly rate. Set your price.', 'As Needed', false, true, 86
where not exists (select 1 from public.services where code = 'HR-130');

-- Sample packages (inactive until Nathan turns them on).
insert into public.services (code, name, kind, pricing_model, unit, package_price, price_min, default_rate, summary, client_visible, active, sort_order)
select 'PK-100', 'Cost & Efficiency Bundle', 'Package', 'Fixed Fee', 'Each', 5500, 5500, 5500,
  'Efficiency Audit plus up to 6 bills reviewed, at a bundle price.', true, false, 92
where not exists (select 1 from public.services where code = 'PK-100');

insert into public.services (code, name, kind, pricing_model, unit, package_price, price_min, default_rate, summary, client_visible, active, sort_order)
select 'PK-200', 'Process Starter', 'Package', 'Fixed Fee', 'Each', 3400, 3400, 3400,
  'Process Mapping & SOPs, 2 extra SOPs and 4 consulting hours.', true, false, 94
where not exists (select 1 from public.services where code = 'PK-200');

insert into public.service_package_items (package_id, item_id, qty, sort)
select p.id, i.id, x.qty, x.sort
from (values ('PK-100', 'EA-100', 1, 0), ('PK-100', 'BR-100', 6, 1),
             ('PK-200', 'PC-100', 1, 0), ('PK-200', 'PC-110', 2, 1), ('PK-200', 'IM-100', 4, 2)) as x(pk, item, qty, sort)
join public.services p on p.code = x.pk
join public.services i on i.code = x.item
on conflict (package_id, item_id) do nothing;

-- Company defaults: 30% share · 36 months · 10% off in full · $500 per bill.
update public.org_settings set default_savings_share = 30, default_share_months = 36, default_upfront_discount = 10, default_review_fee = 500 where id = 1;
