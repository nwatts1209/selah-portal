/**
 * Start Engagement guide: pure builders for the engagement rows, the draft proposal and the deposit invoice.
 * The server action (lib/engagementFlowActions.ts) and the e-sign finish step call these.
 */
import { addWeeks, engagementFeeFromService, scopeHtml } from "./services";
import { blankDoc, blankLine, defaultClauses, lineFromService } from "./docs/convert";
import { lineAmount, round2 } from "./docs/pricing";
import { newId, type DocFull, type LibraryClause, type OrgSettings } from "./docs/types";
import { fixedFee } from "./process";
import { term } from "./terms";
import type { CatalogService } from "./types";

export type StartOptions = { proposal: boolean; agreement: boolean; deposit: boolean; queue: boolean };
export type StartInput = {
  companyId: string; contactId: string | null; serviceIds: string[]; custom: boolean; bundle: boolean;
  /** Name for one (or one bundled) engagement. Separate engagements are named per service. */
  name: string; start: string | null; opts: StartOptions;
};
export const DEPOSIT_PCT = 50;

/** One group per engagement: everything together, or one per service. Custom-only = one empty group. */
export function groupServices(ids: string[], bundle: boolean): string[][] {
  if (!ids.length) return [[]];
  return bundle || ids.length === 1 ? [ids] : ids.map((x) => [x]);
}

/** "Ridgeline" from "Ridgeline HVAC Services" (DBA first). */
export const shortName = (c: { name: string; dba?: string | null }) => (c.dba || c.name).trim().split(/\s+/)[0] || c.name;

export function defaultName(company: { name: string; dba?: string | null }, services: Pick<CatalogService, "name">[]): string {
  const head = shortName(company);
  if (!services.length) return `${head} — New ${term("engagement").singular}`;
  if (services.length === 1) return `${head} — ${services[0].name}`;
  if (services.length === 2) return `${head} — ${services[0].name} + ${services[1].name}`;
  return `${head} — ${services[0].name} + ${services.length - 1} More`;
}

/** Fee fields for an engagement covering these services. */
export function feeFields(services: CatalogService[]): Record<string, unknown> {
  if (services.length === 1) { const f = engagementFeeFromService(services[0]); for (const k of Object.keys(f)) if (f[k] === "") f[k] = null; return f; }
  if (!services.length) return {};
  const fixed = services.reduce((a, s) => a + fixedFee(s), 0);
  const cont = services.find((s) => s.pricing_model === "Contingency");
  const hourly = services.find((s) => s.pricing_model === "Hourly");
  const allFixed = services.every((s) => (s.pricing_model ?? "Fixed Fee") === "Fixed Fee");
  return {
    engagement_type_id: services.find((s) => s.engagement_type_id)?.engagement_type_id ?? null,
    fee_type: allFixed ? "Fixed Fee" : fixed > 0 || cont ? "Hybrid" : hourly ? "Hourly" : null,
    fee_amount: fixed || null, contingency_pct: cont?.contingency_pct ?? null, hourly_rate: hourly ? (hourly.price_min ?? hourly.default_rate) : null,
  };
}

/** Target end: start + the longest service timeline. */
export function targetEnd(start: string | null, services: CatalogService[]): string | null {
  const weeks = Math.max(0, ...services.map((s) => s.duration_max_weeks ?? 0));
  return start && weeks ? addWeeks(start, weeks) : null;
}

/** Timeline label for a bundle: "4–6 Weeks" for one, the longest for several. */
export function durationLabel(services: CatalogService[]): string | null {
  if (services.length === 1) return services[0].duration_label;
  const max = Math.max(0, ...services.map((s) => s.duration_max_weeks ?? 0));
  const min = Math.max(0, ...services.map((s) => s.duration_min_weeks ?? 0));
  if (!max) return services.find((s) => s.duration_label)?.duration_label ?? null;
  return min && min < max ? `${min}–${max} Weeks` : `${max} Weeks`;
}

/**
 * The draft proposal: one section per service when bundled (one "Scope & Fees" section for one service), each
 * service's scope in the Overview, deliverables / not included merged, optional agreement terms, and a
 * deposit-on-signing note for fixed-fee work.
 */
export function buildProposal(base: DocFull, services: CatalogService[], o: { title: string; agreement: boolean; deposit: boolean; library: LibraryClause[] }): DocFull {
  const doc: DocFull = { ...base, title: o.title, sections: [], lines: [] };
  const many = services.length > 1;
  const first = base.sections[0];
  services.forEach((s, i) => {
    const sid = many ? newId() : first?.id ?? newId();
    if (many || i === 0) doc.sections.push({ id: sid, title: many ? s.name : first?.title ?? "Scope & Fees", sort: doc.sections.length });
    doc.lines.push(lineFromService(sid, doc.lines.length, s));
  });
  if (!services.length) { doc.sections = base.sections; doc.lines = base.lines; }
  const merge = (lists: string[][]) => { const out: string[] = []; for (const l of lists) for (const x of l) if (x.trim() && !out.includes(x.trim())) out.push(x.trim()); return out; };
  const html = services.map((s) => scopeHtml(s)).filter(Boolean).join("");
  doc.summary = html || base.summary;
  doc.extras = {
    ...base.extras, duration: durationLabel(services) ?? base.extras.duration,
    inclusions: merge(services.map((s) => s.deliverables)), exclusions: merge(services.map((s) => s.not_included)),
  };
  if (o.agreement) {
    doc.clauses = defaultClauses(o.library);
    doc.settings = { ...doc.settings, as_agreement: true };
  }
  const fixedIds = services.filter((s) => fixedFee(s) > 0).map((s) => s.id);
  if (o.deposit && fixedIds.length) {
    doc.extras.deposit_on_sign = { pct: DEPOSIT_PCT, service_ids: fixedIds };
    doc.extras.schedule = [{ id: newId(), label: "At Signing (Deposit)", pct: DEPOSIT_PCT }, { id: newId(), label: "At Final Report", pct: 100 - DEPOSIT_PCT }];
  }
  return doc;
}

/** Deposit amount for a proposal that asked for one: pct of its lines for the fixed-fee services. */
export function depositAmount(p: Pick<DocFull, "lines" | "extras">): number {
  const d = p.extras?.deposit_on_sign;
  if (!d || !d.pct) return 0;
  const ids = new Set(d.service_ids ?? []);
  const base = p.lines.filter((l) => l.service_id && ids.has(l.service_id)).reduce((a, l) => a + lineAmount(l), 0);
  return round2((base * d.pct) / 100);
}

/** A draft deposit invoice from a signed proposal (null when there's nothing to bill). */
export function depositInvoice(p: DocFull, org: OrgSettings, today: string): DocFull | null {
  const amount = depositAmount(p);
  if (!p.id || amount <= 0) return null;
  const inv = blankDoc("invoice", org, [], today);
  const sid = inv.sections[0]?.id ?? newId();
  const pct = p.extras.deposit_on_sign?.pct ?? DEPOSIT_PCT;
  return {
    ...inv, title: p.title, company_id: p.company_id, engagement_id: p.engagement_id, contact_id: p.contact_id, bill_to_address: p.bill_to_address,
    terms: "Due On Receipt", due_date: today, source_doc_id: p.id,
    sections: [{ id: sid, title: inv.sections[0]?.title ?? "Services Provided", sort: 0 }],
    lines: [{ ...blankLine(sid, 0), description: `${pct}% Deposit${p.title ? ` — ${p.title}` : ""}`, detail: p.number ? `Per ${term("proposal").singular} ${p.number}` : null, rate: amount }],
    extras: { ...inv.extras, deposit: true },
  };
}

