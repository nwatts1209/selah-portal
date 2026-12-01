-- Applied 2026-12-01. Document Studio: general documents (letterhead, letters, NDAs…) and reusable templates.
-- Fill-in fields in template text: {{client}} {{client_address}} {{client_signer}} {{client_signer_title}}
-- {{effective_date}} {{today}} {{engagement}} {{selah}} {{selah_signer}} {{selah_signer_title}}

-- 1. A fifth document type, "document" (numbered DOC-1001…). It may be written without a company (e.g. plain letterhead).
alter table public.documents drop constraint documents_doc_type_check;
alter table public.documents add constraint documents_doc_type_check check (doc_type in ('invoice','proposal','contract','change_order','document'));
alter table public.documents alter column company_id drop not null;
alter table public.documents add constraint documents_company_required check (company_id is not null or doc_type = 'document');

create or replace function public.assign_document_number() returns trigger
language plpgsql security definer set search_path = public as $$
declare n integer; prefix text;
begin
  if new.number is null or new.number = '' then
    insert into public.doc_counters(doc_type, last_no) values (new.doc_type, 1001)
      on conflict (doc_type) do update set last_no = public.doc_counters.last_no + 1
      returning last_no into n;
    prefix := case new.doc_type when 'invoice' then 'INV' when 'proposal' then 'PRO' when 'contract' then 'CTR' when 'document' then 'DOC' else 'CO' end;
    new.number := prefix || '-' || n;
  end if;
  return new;
end $$;

-- 2. Templates: the starting wording for new general documents.
create table if not exists public.document_templates (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 120),
  category text not null default 'General',
  description text,
  title text,                                   -- document title printed on the page
  body text,                                    -- rich text (sanitized HTML) shown before the sections
  sections jsonb not null default '[]'::jsonb,  -- [{title, body, included, optional}]
  show_signatures boolean not null default false,
  sort int not null default 100,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.document_templates enable row level security;
create policy "Admins manage document templates" on public.document_templates for all using (public.is_admin()) with check (public.is_admin());
create or replace function public.touch_document_template() returns trigger language plpgsql set search_path = '' as $$
begin new.updated_at := now(); return new; end $$;
create trigger document_templates_touch before update on public.document_templates for each row execute function public.touch_document_template();

-- 3. Starter templates.
insert into public.document_templates (name, category, description, title, body, sections, show_signatures, sort) values
('Blank Letterhead', 'General', 'An empty page on your letterhead. Write anything.', null, null, '[]', false, 10),

('Business Letter', 'General', 'Date, address block, greeting and signature, ready to type.', null,
$h$<p>{{today}}</p><p><b>{{client_signer}}</b><br>{{client}}<br>{{client_address}}</p><p>Dear {{client_signer}},</p><p>Write your letter here.</p><p>Sincerely,</p><p><br><b>{{selah_signer}}</b><br>{{selah_signer_title}}, {{selah}}</p>$h$,
'[]', false, 20),

('Meeting Recap', 'General', 'Attendees, what we discussed, decisions and next steps.', 'Meeting Recap',
$h$<p><b>Date:</b> {{today}}<br><b>Client:</b> {{client}}<br><b>Attendees:</b> </p><h3>What We Discussed</h3><ul><li></li></ul><h3>Decisions</h3><ul><li></li></ul><h3>Next Steps</h3><ul><li><b>Who:</b>  <b>What:</b>  <b>By When:</b> </li></ul>$h$,
'[]', false, 30),

('Client Confidentiality Agreement', 'Agreements', 'Selah promises to protect everything the client shares. One-way NDA for new clients.', 'Confidentiality & Non-Disclosure Agreement',
$h$<p>This Confidentiality &amp; Non-Disclosure Agreement is made on <b>{{effective_date}}</b> between <b>{{selah}}</b> of Chattanooga, Tennessee ("Selah") and <b>{{client}}</b>, {{client_address}} (the "Client").</p>$h$,
$j$[
 {"title":"Purpose","included":true,"body":"<p>The Client will share information with Selah so Selah can review the Client's operations, bills, vendor contracts and costs and recommend improvements (the \"Purpose\"). This Agreement explains how Selah will protect that information.</p>"},
 {"title":"What Is Confidential","included":true,"body":"<p>\"Confidential Information\" means all non-public information the Client shares with Selah, in any form, including:</p><ul><li>financial records, bills, invoices, statements and pricing;</li><li>vendor and customer contracts, lists and terms;</li><li>payroll, employee and customer personal information;</li><li>business processes, plans and systems, including any login access;</li><li>any notes, analyses and reports Selah prepares from that information.</li></ul>"},
 {"title":"Selah's Promises","included":true,"body":"<p>Selah will: (a) use Confidential Information only for the Purpose; (b) not disclose it to anyone outside Selah without the Client's written permission; (c) share it only with Selah staff or contractors who need it for the Purpose and who are bound by confidentiality duties at least as strict as these; (d) protect it with at least the care Selah uses for its own confidential information, and never less than reasonable care; and (e) never sell, rent or share it for marketing.</p><p>Selah will contact the Client's vendors only as the Client authorizes in writing, such as through a signed Letter of Authorization.</p>"},
 {"title":"Data Security","included":true,"body":"<p>Selah will store Confidential Information only in access-controlled, password-protected systems, will not keep system passwords longer than needed, and will tell the Client promptly if it learns of any unauthorized access to Confidential Information.</p>"},
 {"title":"Exceptions","included":true,"body":"<p>Confidential Information does not include information that (a) is or becomes public through no fault of Selah; (b) Selah already lawfully knew; (c) Selah lawfully receives from someone else without a duty of confidentiality; or (d) Selah develops independently without using the Client's information.</p>"},
 {"title":"Legally Required Disclosure","included":true,"body":"<p>If a law, court or government agency requires Selah to disclose Confidential Information, Selah will (where allowed) notify the Client promptly so the Client can seek protection, and will disclose only what is legally required.</p>"},
 {"title":"Return Or Destruction","included":true,"body":"<p>Within 30 days after the Client asks, or after the engagement ends, Selah will return or securely delete the Client's Confidential Information and confirm this in writing. Selah may keep one archived copy only where the law requires it, and that copy stays protected by this Agreement.</p>"},
 {"title":"Anonymous Benchmarks","included":false,"optional":true,"body":"<p>Selah may use information from this engagement in combined, anonymous form (for example, average telecom costs per employee) to benchmark future work, so long as no one could identify the Client from it.</p>"},
 {"title":"How Long This Lasts","included":true,"body":"<p>Selah's obligations last during the engagement and for three (3) years after it ends. Obligations for trade secrets and personal information last as long as the information remains a trade secret or personal information.</p>"},
 {"title":"General Terms","included":true,"body":"<p>All Confidential Information remains the Client's property. Because unauthorized disclosure could cause harm money cannot fix, the Client may seek a court order to stop it, in addition to other remedies. This Agreement is governed by Tennessee law, with courts in Hamilton County, Tennessee. It is the parties' entire agreement on this subject, may be changed only in writing signed by both, and may be signed electronically and in counterparts.</p>"}
]$j$::jsonb, true, 40),

('Mutual NDA', 'Agreements', 'Both sides protect each other''s information. For partners and referral relationships.', 'Mutual Non-Disclosure Agreement',
$h$<p>This Mutual Non-Disclosure Agreement is made on <b>{{effective_date}}</b> between <b>{{selah}}</b> of Chattanooga, Tennessee and <b>{{client}}</b>, {{client_address}} (each a "Party").</p>$h$,
$j$[
 {"title":"Purpose","included":true,"body":"<p>The Parties want to share information to explore or carry out a business relationship (the \"Purpose\"). Each Party may be the one sharing (\"Discloser\") or the one receiving (\"Recipient\").</p>"},
 {"title":"What Is Confidential","included":true,"body":"<p>\"Confidential Information\" means non-public business, financial, customer, vendor, pricing, process and technical information a Discloser shares, in any form, that is marked confidential or that a reasonable person would understand to be confidential.</p>"},
 {"title":"Each Party's Promises","included":true,"body":"<p>The Recipient will use Confidential Information only for the Purpose, will not disclose it to anyone except its employees and advisors who need it for the Purpose and are bound by confidentiality duties at least as strict as these, and will protect it with at least reasonable care.</p>"},
 {"title":"Exceptions","included":true,"body":"<p>Confidential Information does not include information that is or becomes public through no fault of the Recipient, that the Recipient already lawfully knew, that the Recipient lawfully receives from someone else without a duty of confidentiality, or that the Recipient develops independently.</p>"},
 {"title":"Legally Required Disclosure","included":true,"body":"<p>If the law requires the Recipient to disclose Confidential Information, it will (where allowed) notify the Discloser promptly and disclose only what is legally required.</p>"},
 {"title":"Return Or Destruction","included":true,"body":"<p>On request, the Recipient will return or securely delete the Discloser's Confidential Information within 30 days and confirm this in writing.</p>"},
 {"title":"Non-Solicitation","included":false,"optional":true,"body":"<p>During this Agreement and for twelve (12) months after, neither Party will solicit the other's clients introduced under this Agreement without the other's written consent.</p>"},
 {"title":"How Long This Lasts","included":true,"body":"<p>These obligations last for three (3) years after the last disclosure, and for trade secrets as long as they remain trade secrets.</p>"},
 {"title":"General Terms","included":true,"body":"<p>No license or ownership rights are granted. Either Party may seek a court order to stop an unauthorized disclosure. This Agreement is governed by Tennessee law, with courts in Hamilton County, Tennessee. It is the Parties' entire agreement on this subject, may be changed only in a signed writing, and may be signed electronically and in counterparts.</p>"}
]$j$::jsonb, true, 50),

('Letter Of Authorization', 'Agreements', 'Lets Selah talk to the client''s vendors about their bills and contracts.', 'Letter Of Authorization',
$h$<p>{{effective_date}}</p><p>To Whom It May Concern:</p><p><b>{{client}}</b> ("the Company") authorizes <b>{{selah}}</b> and its representatives to act as the Company's agent to:</p><ul><li>request and receive copies of bills, invoices, statements, contracts and account records;</li><li>discuss rates, services, billing errors and account history;</li><li>request quotes, credits and refunds; and</li><li>negotiate rates and service changes, which take effect only with the Company's written approval.</li></ul><p>This authorization applies to all of the Company's accounts with your organization. Selah may not cancel or change services, or sign new agreements, without the Company's written approval.</p><p>This authorization stays in effect for twelve (12) months from the date above unless the Company withdraws it in writing. A copy or electronic version of this letter is as valid as the original.</p><p>Please direct questions to {{selah_signer}} at {{selah}}.</p>$h$,
'[]', true, 60);
