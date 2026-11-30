-- Document Studio: clause library + pick lists. {{client}} and {{selah}} are filled in when a contract is created.
insert into public.contract_clauses (title, category, body, default_included, sort) values
('Scope Of Services', 'Scope', '<p>{{selah}} will perform the services described in this Agreement and its fee schedule (the "Services"). Any work outside that description requires a written Change Order signed by both parties before it begins.</p>', true, 10),
('Deliverables', 'Scope', '<p>{{selah}} will provide the deliverables listed in the Scope &amp; Deliverables section, typically including:</p><ul><li>A written findings report</li><li>A prioritized list of recommendations with estimated savings or time impact</li><li>A walkthrough meeting to review results</li></ul>', true, 20),
('Fees & Payment', 'Fees', '<p>{{client}} will pay the fees shown in the fee schedule. Invoices are due according to the payment terms on each invoice. Balances more than 30 days past due may accrue a late charge of 1.5% per month, and {{selah}} may pause work until the account is current.</p>', true, 30),
('Expenses', 'Fees', '<p>Pre-approved out-of-pocket expenses (such as travel beyond 50 miles of Chattanooga, TN) are billed at cost with no markup. Mileage is billed at the current IRS standard rate.</p>', true, 40),
('Client Responsibilities', 'Scope', '<p>{{client}} will provide timely access to the people, bills, contracts, systems and data reasonably needed to perform the Services, and will name one point of contact for day-to-day decisions. Delays in access may shift the schedule.</p>', true, 50),
('Confidentiality', 'Legal', '<p>Each party will keep the other party''s non-public business information confidential and use it only to perform this Agreement. This obligation survives for three (3) years after the Agreement ends. {{selah}} is vendor-neutral and does not accept referral fees from any vendor it recommends.</p>', true, 60),
('Independent Contractor', 'Legal', '<p>{{selah}} is an independent contractor. Nothing in this Agreement creates an employment, partnership or agency relationship. {{selah}} is responsible for its own taxes and insurance.</p>', true, 70),
('Limitation Of Liability', 'Legal', '<p>{{selah}} provides recommendations; {{client}} decides whether and how to act on them. Except for breaches of confidentiality, each party''s total liability under this Agreement is limited to the fees paid under it, and neither party is liable for indirect or consequential damages.</p>', true, 80),
('Term & Termination', 'Legal', '<p>This Agreement begins on the Effective Date and continues until the Services are complete. Either party may end it with fourteen (14) days'' written notice. {{client}} will pay for Services performed and approved expenses incurred through the termination date.</p>', true, 90),
('Governing Law — Tennessee', 'Legal', '<p>This Agreement is governed by the laws of the State of Tennessee. Any dispute will be resolved in the state or federal courts located in Hamilton County, Tennessee.</p>', true, 100),
('Entire Agreement', 'Legal', '<p>This Agreement, including its fee schedule and any signed Change Orders, is the entire agreement between the parties and replaces any prior proposals or discussions. Changes must be in writing and signed by both parties.</p>', true, 110),
('Savings Contingency', 'Fees', '<p>For contingency engagements, {{selah}}''s fee is the agreed percentage of verified savings for the first twelve (12) months after each change takes effect. Savings are measured against the baseline bills collected during Discovery.</p>', false, 120);

insert into public.pick_list_items (list_key, value, sort_order)
select v.list_key, v.value, v.sort_order from (values
  ('doc_terms','Due On Receipt',1),('doc_terms','Net 15',2),('doc_terms','Net 30',3),('doc_terms','Net 45',4),
  ('doc_unit','Each',1),('doc_unit','Hour',2),('doc_unit','Day',3),('doc_unit','Month',4),('doc_unit','Mile',5),('doc_unit','Project',6),
  ('payment_method','Check',1),('payment_method','ACH',2),('payment_method','Card',3),('payment_method','Cash',4),('payment_method','Other',5)
) as v(list_key, value, sort_order)
where not exists (select 1 from public.pick_list_items p where p.list_key = v.list_key and p.value = v.value);
