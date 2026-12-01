-- Applied 2026-12-03. New bill audit terms: review fee per bill reviewed, number of payments, 40% / 24-month defaults.
-- Each engagement's savings_terms row holds that client's negotiated terms; documents and invoices read from it.

alter table public.savings_terms add column if not exists bills_reviewed int not null default 1 check (bills_reviewed >= 0);
alter table public.savings_terms add column if not exists fee_per_bill numeric(12,2) not null default 500;
alter table public.savings_terms add column if not exists payments int check (payments is null or payments >= 1);  -- null = one per period
update public.savings_terms set fee_per_bill = review_fee, bills_reviewed = 1 where fee_per_bill = 500 and review_fee <> 500 and bills_reviewed = 1;
alter table public.savings_terms alter column share_pct set default 40;
alter table public.savings_terms alter column share_months set default 24;
alter table public.savings_invoices alter column months_covered type numeric(8,3) using months_covered::numeric;
alter table public.savings_invoices alter column months_covered set default 1;

-- Company-wide defaults (Settings → Document Defaults). default_review_fee is now per bill.
alter table public.org_settings alter column default_savings_share set default 40;
alter table public.org_settings alter column default_share_months set default 24;
alter table public.org_settings alter column default_review_fee set default 500;
update public.org_settings set default_savings_share = 40, default_share_months = 24, default_review_fee = 500 where id = 1;

-- Bill audit clauses: category "Bill Audit" (added automatically to contracts for bill audit engagements).
update public.contract_clauses set category = 'Bill Audit',
  body = '<p>{{client}} will pay {{selah}} a review fee of {{review_fee_per_bill}} for each bill or service reviewed ({{bills_reviewed}}, {{review_fee}} total), due at signing{{review_fee_credit}}. In addition, {{client}} will pay {{selah}} {{savings_share}} of the verified savings {{selah}} achieves, for {{share_months}} beginning with the first bill that shows the new rate{{credits_clause}}.</p><p>The savings share will be paid {{billing_plan}}. Savings are counted once confirmed on an actual bill or statement, and {{selah}} will provide a savings summary with each invoice.</p>'
where title = 'Bill Audit Fees';

insert into public.contract_clauses (title, category, body, default_included, sort, active)
select 'Savings Share Obligation', 'Bill Audit',
  '<p>{{client}}''s obligation to pay the Savings Share begins when each savings is first achieved (the date the new rate, credit, cancellation or other change takes effect) and continues for the full Share Period of {{share_months}}. This obligation is not reduced, suspended or ended if {{client}} later changes, upgrades, downgrades, cancels, renegotiates or moves away from the service or provider in place when the audit was completed, or ends its relationship with {{selah}}.</p><p>If a change made by {{client}} makes the savings impossible to measure, the savings for each remaining month will equal the average monthly savings verified before that change. Savings from cancelling a service {{selah}} identified as unnecessary equal the full monthly cost eliminated. If {{client}} sells or closes the business, or does not pay a Savings Share invoice within 30 days of its due date, the remaining Savings Share for the full Share Period becomes due immediately.</p>',
  false, 26, true
where not exists (select 1 from public.contract_clauses where title = 'Savings Share Obligation');
