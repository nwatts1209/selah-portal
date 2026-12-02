"use client";
import "./docs.css";
import { useMemo, useState } from "react";
import Link from "next/link";
import { Modal } from "@/components/ui/Modal";
import { Picker } from "@/components/ui/Picker";
import { term } from "@/lib/terms";
import { linkCandidates, relatedItems, relatedSub, type RelatedItem } from "@/lib/docs/links";
import { DOC_TYPES, STATUS_PILL, type DocFull, type DocLookups, type DocRow } from "@/lib/docs/types";
import { m2 } from "./format";

/** Builds the Related lines for a document from the documents list and lookups. */
export function useRelated(doc: Pick<DocFull, "id" | "source_doc_id" | "extras" | "company_id" | "engagement_id">, rows: DocRow[], lookups: DocLookups, today: string): RelatedItem[] {
  return useMemo(() => {
    const e = lookups.engagements.find((x) => x.id === doc.engagement_id);
    const c = lookups.companies.find((x) => x.id === doc.company_id);
    return relatedItems(doc, rows, today, {
      typeLabel: (r) => DOC_TYPES[r.doc_type].label, pillOf: (s) => STATUS_PILL[s] ?? "p-mute",
      engagement: e ? { id: e.id, name: e.name, stage: e.stage } : null, company: c ? { id: c.id, name: c.name, status: c.status } : null,
      engagementLabel: term("engagement").singular, companyLabel: term("company").singular,
    });
  }, [doc, rows, lookups, today]);
}

/**
 * The plain "Related" card (approved mockup): one link per line with number, type, status and amount.
 * Lists the document it was made from, everything made from it, its engagement and its company. Hidden when empty.
 */
export function RelatedDocs({ items }: { items: RelatedItem[] }) {
  if (!items.length) return null;
  return (
    <section className="card rel-card">
      <div className="c-h"><span className="dot" /><h3>Related</h3></div>
      <div className="rel-list">
        {items.map((it) => {
          const inner = <>
            <b className="rel-n ell" title={it.label}>{it.label}</b>
            <span className="rel-r">
              {it.amount != null && <span className="rel-amt">{m2(it.amount)}</span>}
              {it.status && <span className={`pill ${it.pill}`}>{it.status}</span>}
            </span>
            <span className="rel-t">{it.sub}</span>
          </>;
          return it.href
            ? <Link key={it.key} href={it.href} className="rel-a" title={it.title}>{inner}</Link>
            : <div key={it.key} className="rel-a gone" title={it.title}>{inner}</div>;
        })}
      </div>
    </section>
  );
}

/** Proposal billing progress: "$750.00 Of $1,500.00", or a Fully Invoiced pill. */
export function InvoicedCard({ invoiced, total, full }: { invoiced: number; total: number; full: boolean }) {
  const pct = total > 0 ? Math.min(100, (invoiced / total) * 100) : full ? 100 : 0;
  return (
    <section className="card rel-card">
      <div className="c-h"><span className="dot" /><h3>Invoiced</h3>{full && <span className="pill p-done">Fully Invoiced</span>}</div>
      <div className="rel-billed">
        <div className="progress" role="progressbar" aria-label="Invoiced" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(pct)}><i style={{ width: `${pct}%` }} /></div>
        <span className="rel-of">{m2(invoiced)} Of {m2(total)}</span>
      </div>
    </section>
  );
}

/** "Link To…": pick the document this one came from (same company by default, or all). Hides itself and its descendants. */
export function LinkPicker({ docId, companyId, current, rows, names, onPick, onClose }: {
  docId: string; companyId: string | null; current: string | null; rows: DocRow[]; names: Record<string, string>;
  onPick: (sourceId: string) => Promise<void> | void; onClose: () => void;
}) {
  const [all, setAll] = useState(!companyId);
  const [busy, setBusy] = useState(false);
  const options = useMemo(() => linkCandidates(rows, docId)
    .filter((r) => all || r.company_id === companyId)
    .sort((a, b) => b.issue_date.localeCompare(a.issue_date))
    .map((r) => ({ value: r.id, label: `${r.number} · ${relatedSub(r, DOC_TYPES[r.doc_type].label)}`,
      sub: [r.title, r.company_id ? names[r.company_id] : null, r.doc_type === "document" ? null : m2(r.total)].filter(Boolean).join(" · "), search: r.status })), [rows, docId, all, companyId, names]);
  const co = term("company");
  return (
    <Modal title="Link To…" onClose={onClose} initialFocus="#link-pick">
      <div className="form-grid link-pick" style={{ gridTemplateColumns: "1fr" }}>
        {companyId && <div className="tabs" role="tablist" aria-label="Which Documents" style={{ margin: 0 }}>
          <button type="button" role="tab" aria-selected={!all} className={`tab ${!all ? "on" : ""}`} onClick={() => setAll(false)}>This {co.singular}</button>
          <button type="button" role="tab" aria-selected={all} className={`tab ${all ? "on" : ""}`} onClick={() => setAll(true)}>All {term("document").plural}</button>
        </div>}
        <div className="field-row full">
          <label className="fl" htmlFor="link-pick">Made From</label>
          <Picker id="link-pick" value={current} options={options} allowEmpty={false} placeholder={`Search Number, Title, ${co.singular}…`}
            onChange={async (v) => { if (!v || busy) return; setBusy(true); await onPick(v); setBusy(false); }} />
        </div>
        {!options.length && <p className="note" style={{ margin: 0 }}>No other {term("document").inSentencePlural} to link to{!all ? ` for this ${co.inSentence}` : ""}.</p>}
      </div>
    </Modal>
  );
}
