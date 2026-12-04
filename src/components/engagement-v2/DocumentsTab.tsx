"use client";
import "./engagement-v2.css";
import "@/components/docs/docs.css";
import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { DataTable, type Column } from "@/components/ui/DataTable";
import { ActionMenu } from "@/components/ui/ActionMenu";
import { Icon } from "@/components/ui/Icon";
import { useToast } from "@/components/ui/Toast";
import { NewDocMenu } from "@/components/docs/DocumentsList";
import { m2 } from "@/components/docs/format";
import { rollup, statusOf } from "@/lib/docs/rollup";
import { DOC_TYPES, STATUS_PILL, type DocRow, type DocType } from "@/lib/docs/types";
import { docFamilies, type FamilyRow } from "@/lib/engagementV2";
import { term } from "@/lib/terms";
import { fmtDate } from "@/lib/types";

type Props = { rows: DocRow[]; savingsDocIds: string[]; waitingToSign: string[]; companyId: string; engagementId: string; today: string };
type Filter = "all" | DocType | "sign";

/** Documents: one list grouped by family (agreement → contract → invoices, change orders, savings share invoices, other). */
export function DocumentsTab({ rows, savingsDocIds, waitingToSign, companyId, engagementId, today }: Props) {
  const [f, setF] = useState<Filter>("all");
  const router = useRouter(); const toast = useToast();
  const doc = term("document"), inv = term("invoice");
  const share = useMemo(() => new Set(savingsDocIds), [savingsDocIds]);
  const signing = useMemo(() => new Set(waitingToSign), [waitingToSign]);
  const fam = useMemo(() => docFamilies(rows, share, {
    main: "Main Agreement", agreement: (r) => `${DOC_TYPES[r.doc_type].label} ${r.number}`,
    changeOrders: term("changeOrder").plural, savingsShare: `Savings Share ${inv.plural}`, other: `Other ${doc.plural}`,
  }), [rows, share, inv.plural, doc.plural]);
  const byId = useMemo(() => new Map(rows.map((r) => [r.id, r])), [rows]);
  const shown = fam.rows.filter((r) => f === "all" || (f === "sign" ? signing.has(r.id) : r.doc_type === f));
  const types = (["proposal", "contract", "invoice", "change_order", "document"] as DocType[]).filter((t) => rows.some((r) => r.doc_type === t));
  const r = rollup(rows.filter((d) => d.status !== "Void"), today);
  const typeText = (d: FamilyRow) => [DOC_TYPES[d.doc_type].label, d.deposit ? "Deposit" : null, share.has(d.id) ? "Savings Share" : null, d.title].filter(Boolean).join(" · ");
  const newFrom = (d: DocRow) => `/documents?new=invoice&company=${companyId}&engagement=${engagementId}&link=${d.id}`;
  const copy = (d: DocRow) => navigator.clipboard?.writeText(`${location.origin}/documents?doc=${d.id}`).then(() => toast("Link Copied"), () => toast("Couldn't copy the link", true));

  const cols: Column<FamilyRow>[] = [
    { key: "number", label: "Number", width: 1.15, text: (d) => d.number, sortValue: (d) => d.number,
      render: (d) => <span className="doc-num">{d.level > 0 && <span className="doc-tree" aria-hidden="true">{" ".repeat((d.level - 1) * 2)}{d.last ? "└" : "├"}</span>}<span className="ell" title={d.number}>{d.number}</span></span> },
    { key: "type", label: "Type", width: 2.6, text: typeText,
      render: (d) => d.invoiced && d.invoiced.total > 0
        ? <span className="doc-type"><span className="ell" title={typeText(d)}>{typeText(d)}</span>
          <span className="doc-mini" role="progressbar" aria-label={`${inv.plural} Billed`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(Math.min(100, (d.invoiced.invoiced / d.invoiced.total) * 100))}><i style={{ width: `${Math.min(100, (d.invoiced.invoiced / d.invoiced.total) * 100)}%` }} /></span>
          <small className="ell" title={`Invoiced ${m2(d.invoiced.invoiced)} Of ${m2(d.invoiced.total)}`}>Invoiced {m2(d.invoiced.invoiced)} Of {m2(d.invoiced.total)}</small></span>
        : <span className="ell" title={typeText(d)}>{typeText(d)}</span> },
    { key: "status", label: "Status", width: 1.45, text: (d) => statusOf(d, today), render: (d) => { const s = statusOf(d, today); return <span className={`pill ${STATUS_PILL[s] ?? "p-mute"}`} title={s}>{s}</span>; } },
    { key: "amount", label: "Amount", width: 1.1, numeric: true, text: (d) => (d.doc_type === "document" ? "—" : m2(d.total)), sortValue: (d) => d.total },
    { key: "date", label: "Date", width: 1.1, text: (d) => fmtDate(d.issue_date), sortValue: (d) => d.issue_date, render: (d) => <span className="mono">{fmtDate(d.issue_date)}</span> },
    { key: "related", label: "Related", width: 1.05, text: (d) => d.source_number ?? "",
      render: (d) => { const parent = d.source_doc_id ? byId.get(d.source_doc_id) : undefined;
        return parent ? <Link className="doc-rel ell" href={`/documents?doc=${parent.id}`} title={`Made From ${parent.number}`} onClick={(ev) => ev.stopPropagation()}>{parent.number}</Link>
          : d.source_number ? <span className="note" title={`Made From ${d.source_number}`}>{d.source_number}</span> : <span className="note">—</span>; } },
    { key: "more", label: "More", width: 0.65, text: () => "",
      render: (d) => <span onClick={(ev) => ev.stopPropagation()} onKeyDown={(ev) => ev.stopPropagation()}><ActionMenu label={`${d.number} Options`} items={[
        { label: "Open", icon: <Icon name="eye" />, onSelect: () => router.push(`/documents?doc=${d.id}`) },
        ...(d.doc_type === "proposal" || d.doc_type === "contract" ? [{ label: `Create ${inv.singular} From This`, icon: <Icon name="plus" />, onSelect: () => router.push(newFrom(d)) }] : []),
        { label: "Copy Link", icon: <Icon name="copy" />, onSelect: () => copy(d) },
      ]} /></span> },
  ];

  return (
    <div className="ev">
      <div className="ev-bar">
        <div className="ev-chips" role="tablist" aria-label={`Show ${doc.plural}`}>
          <button type="button" role="tab" aria-selected={f === "all"} className={`ev-chip ${f === "all" ? "on" : ""}`} onClick={() => setF("all")}>All <span className="n">{rows.length}</span></button>
          {types.map((t) => <button key={t} type="button" role="tab" aria-selected={f === t} className={`ev-chip ${f === t ? "on" : ""}`} onClick={() => setF(t)}>
            {t === "document" ? "General" : term(t === "change_order" ? "changeOrder" : t).plural} <span className="n">{rows.filter((x) => x.doc_type === t).length}</span></button>)}
          {signing.size > 0 && <button type="button" role="tab" aria-selected={f === "sign"} className={`ev-chip ${f === "sign" ? "on" : ""}`} onClick={() => setF("sign")}>Waiting To Sign <span className="n">{signing.size}</span></button>}
        </div>
        <div className="ev-acts"><NewDocMenu companyId={companyId} engagementId={engagementId} /></div>
      </div>
      <section className="card ev-card">
        <DataTable tableKey="eng-docs-v2" rows={shown} columns={cols} onRowClick={(d) => router.push(`/documents?doc=${d.id}`)} empty={`No ${doc.inSentencePlural} yet.`}
          groups={f === "all" ? { of: (d) => d.family, label: (k) => fam.groups[k] ?? "" } : undefined}
          bulk={{ table: "documents", noun: "document", noEdit: true, nameOf: (d) => [d.number, d.title || DOC_TYPES[d.doc_type].label].filter(Boolean).join(" · ") }} />
        <div className="doc-foot"><span>Each {inv.inSentence} sits under the {doc.inSentence} it was made from.</span>
          <span>Invoiced <b>{m2(r.invoiced)}</b> · Paid <b>{m2(r.collected)}</b>{r.outstanding > 0 && <> · Open <b style={r.overdueCount ? { color: "var(--sl-red)" } : undefined}>{m2(r.outstanding)}</b></>}</span></div>
      </section>
    </div>
  );
}
