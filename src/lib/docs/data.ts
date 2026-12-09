import { cleanTerms } from "../savings";
import "server-only";
import { supabaseServer } from "@/lib/supabase/server";
import { toService, withPackageItems } from "@/lib/services";
import type { DocFull, DocLookups, DocRow, DocTemplateRow, LibraryClause, OrgSettings } from "./types";

const n = (v: unknown) => Number(v ?? 0);

export async function getOrgSettings(): Promise<OrgSettings> {
  const sb = await supabaseServer();
  const { data } = await sb.from("org_settings").select("*").eq("id", 1).maybeSingle();
  return { ...(data ?? { company_name: "Selah Consulting" }), default_tax_rate: n(data?.default_tax_rate), default_valid_days: n(data?.default_valid_days) || 30 } as OrgSettings;
}

export async function getClauseLibrary(): Promise<LibraryClause[]> {
  const sb = await supabaseServer();
  const { data } = await sb.from("contract_clauses").select("*").order("sort");
  return (data ?? []) as LibraryClause[];
}

export async function getDocTemplates(includeInactive = false): Promise<DocTemplateRow[]> {
  const sb = await supabaseServer();
  let q = sb.from("document_templates").select("*").order("sort").order("name");
  if (!includeInactive) q = q.eq("active", true);
  const { data } = await q;
  return ((data ?? []) as DocTemplateRow[]).map((t) => ({ ...t, sections: Array.isArray(t.sections) ? t.sections : [] }));
}

export async function getDocRows(scope: { companyId?: string; engagementId?: string } = {}): Promise<DocRow[]> {
  const sb = await supabaseServer();
  let q = sb.from("documents").select("id, number, doc_type, status, title, company_id, engagement_id, issue_date, due_date, valid_until, total, amount_paid, balance_due, retainage_amount, source_doc_id, is_example, deposit:extras->deposit, kept_source:extras->>source_number, document_payments(paid_on, amount)")
    .order("issue_date", { ascending: false }).order("number", { ascending: false });
  if (scope.companyId) q = q.eq("company_id", scope.companyId);
  if (scope.engagementId) q = q.eq("engagement_id", scope.engagementId);
  const { data } = await q;
  // "From" numbers: parents in this list, plus parents outside it (another engagement) looked up in one go.
  const nums = new Map((data ?? []).map((d) => [d.id as string, d.number as string]));
  const missing = [...new Set((data ?? []).map((d) => d.source_doc_id as string | null).filter((x): x is string => !!x && !nums.has(x)))];
  if (missing.length) {
    const { data: more } = await sb.from("documents").select("id, number").in("id", missing);
    for (const m of more ?? []) nums.set(m.id, m.number);
  }
  return (data ?? []).map(({ document_payments, deposit, kept_source, ...d }) => ({
    ...d, total: n(d.total), amount_paid: n(d.amount_paid), balance_due: n(d.balance_due), retainage_amount: n(d.retainage_amount),
    deposit: deposit === true, source_number: (d.source_doc_id ? nums.get(d.source_doc_id) : null) ?? (kept_source as string | null) ?? null,
    payments: (document_payments ?? []).map((p: { paid_on: string; amount: number }) => ({ paid_on: p.paid_on, amount: n(p.amount) })),
  })) as DocRow[];
}

export async function getDocFull(id: string): Promise<DocFull | null> {
  const sb = await supabaseServer();
  const { data: d } = await sb.from("documents")
    .select("*, document_sections(*), document_lines(*), document_discounts(*), document_options(*), document_payments(*), document_clauses(*)")
    .eq("id", id).maybeSingle();
  if (!d) return null;
  const by = <T extends { sort?: number }>(a: T[]) => [...(a ?? [])].sort((x, y) => (x.sort ?? 0) - (y.sort ?? 0));
  const { document_sections, document_lines, document_discounts, document_options, document_payments, document_clauses, ...h } = d;
  return {
    ...h, tax_rate: n(h.tax_rate), retainage_pct: n(h.retainage_pct), settings: h.settings ?? {}, extras: h.extras ?? {},
    sections: by(document_sections),
    lines: by(document_lines).map((l: Record<string, unknown>) => ({ ...l, qty: n(l.qty), rate: n(l.rate) })),
    discounts: by(document_discounts).map((x: Record<string, unknown>) => ({ ...x, value: n(x.value) })),
    options: by(document_options).map((x: Record<string, unknown>) => ({ ...x, amount: n(x.amount) })),
    payments: [...(document_payments ?? [])].sort((a: { paid_on: string }, b: { paid_on: string }) => a.paid_on.localeCompare(b.paid_on)).map((x: Record<string, unknown>) => ({ ...x, amount: n(x.amount) })),
    clauses: by(document_clauses),
  } as DocFull;
}

export async function getDocLookups(): Promise<DocLookups> {
  const sb = await supabaseServer();
  const [co, en, ct, lo, sv, pl, st, pk] = await Promise.all([
    sb.from("companies").select("id, name, dba, aliases, website, main_phone, payment_terms, billing_email, legal_name, deleted_at, status").order("name"),
    sb.from("engagements").select("id, company_id, name, stage, fee_type, fee_amount, scope_summary, engagement_types(name)").order("name"),
    sb.from("contacts").select("id, company_id, first_name, last_name, email, job_title, phone_office, contact_role_assignments(contact_roles(name))").order("first_name").order("last_name"),
    sb.from("company_locations").select("company_id, address1, address2, city, state, postal_code, is_primary"),
    sb.from("services").select("*").eq("active", true).order("sort_order"), // * so recipe / package columns come along once migrated
    sb.from("pick_list_items").select("list_key, value, sort_order").in("list_key", ["doc_terms", "doc_unit", "payment_method"]).order("sort_order"),
    sb.from("savings_terms").select("*"),
    sb.from("service_package_items").select("*").order("sort"),
  ]);
  const list = (k: string, fb: string[]) => { const v = (pl.data ?? []).filter((r) => r.list_key === k).map((r) => r.value); return v.length ? v : fb; };
  type RoleJoin = { contact_roles: { name: string } | { name: string }[] | null };
  const roleNames = (r: RoleJoin[] | null) => (r ?? []).flatMap((x) => (Array.isArray(x.contact_roles) ? x.contact_roles : x.contact_roles ? [x.contact_roles] : []).map((y) => y.name));
  return {
    companies: (co.data ?? []) as DocLookups["companies"],
    engagements: (en.data ?? []).map(({ engagement_types, ...e }) => ({ ...e, fee_amount: e.fee_amount == null ? null : n(e.fee_amount),
      type_name: (Array.isArray(engagement_types) ? engagement_types[0]?.name : (engagement_types as { name: string } | null)?.name) ?? null })),
    contacts: (ct.data ?? []).map(({ contact_role_assignments, ...c }) => {
      const roles = roleNames(contact_role_assignments as RoleJoin[]);
      return { ...c, is_billing: roles.includes("Billing Contact") || roles.includes("Accounts Payable"), is_signer: roles.includes("Authorized Signer") || roles.includes("Decision Maker") };
    }),
    locations: (lo.data ?? []) as DocLookups["locations"],
    services: withPackageItems((sv.data ?? []).map((s) => toService(s as Record<string, unknown>)), pk.error ? [] : pk.data),
    terms: list("doc_terms", ["Due On Receipt", "Net 15", "Net 30", "Net 45"]),
    units: list("doc_unit", ["Each", "Hour", "Day", "Month", "Mile", "Project"]),
    methods: list("payment_method", ["Check", "ACH", "Card", "Cash", "Other"]),
    savings: (st.data ?? []).map((x) => cleanTerms(x as Record<string, unknown>)),
  };
}
