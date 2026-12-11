"use client";
import "./docs.css";
import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { DataTable, type Column } from "@/components/ui/DataTable";
import { Icon } from "@/components/ui/Icon";
import { fmtDate } from "@/lib/types";
import { term } from "@/lib/terms";
import { DeletedPill } from "@/components/crm/CompanyName";
import { statusOf } from "@/lib/docs/rollup";
import { DOC_TYPES, DOC_TYPE_KEYS, STATUS_PILL, type DocRow, type DocType } from "@/lib/docs/types";

const coName = (names: NameMaps, r: DocRow) => (r.company_id ? names.companies[r.company_id] ?? "" : "");
import { m2 } from "./format";

export type NameMaps = { companies: Record<string, string>; engagements: Record<string, string>; /** Company ids that were deleted (soft delete). */ deletedCompanies?: Record<string, boolean> };

/** "+ New Document": opens the Start A New Document page (types and templates), keeping the company / engagement. */
export function NewDocMenu({ companyId, engagementId, label = `New ${term("document").singular}` }: { companyId?: string | null; engagementId?: string | null; label?: string }) {
  const q = new URLSearchParams();
  if (companyId) q.set("company", companyId);
  if (engagementId) q.set("engagement", engagementId);
  const qs = q.toString();
  return <Link className="btn primary shimmer" href={`/documents/new${qs ? `?${qs}` : ""}`}><Icon name="plus" />{label}</Link>;
}

/** Type tabs + search + the shared Glow Rail table. Click a row to open it. */
export function DocumentsList({ rows, names, today, tableKey, showCompany = true, showEngagement = true }: {
  rows: DocRow[]; names: NameMaps; today: string; tableKey: string; showCompany?: boolean; showEngagement?: boolean;
}) {
  const [type, setType] = useState<DocType | "all">("all");
  const [q, setQ] = useState("");
  const router = useRouter();
  const co = term("company"), eng = term("engagement"), doc = term("document");
  const counts = useMemo(() => Object.fromEntries(DOC_TYPE_KEYS.map((t) => [t, rows.filter((r) => r.doc_type === t).length])), [rows]);
  const shown = useMemo(() => {
    const s = q.trim().toLowerCase();
    return rows.filter((r) => (type === "all" || r.doc_type === type) && (!s || [r.number, r.title, coName(names, r), r.engagement_id ? names.engagements[r.engagement_id] : "Account", statusOf(r, today), DOC_TYPES[r.doc_type].label].join(" ").toLowerCase().includes(s)));
  }, [rows, type, q, names, today]);
  const cols: Column<DocRow>[] = [
    { key: "type", label: "Type", width: 1.35, text: (r) => DOC_TYPES[r.doc_type].label, render: (r) => <span className={`typepill ${DOC_TYPES[r.doc_type].pill}`}>{DOC_TYPES[r.doc_type].label}</span> },
    { key: "number", label: "Number", width: 1, text: (r) => r.number, render: (r) => <span className="mono">{r.number}</span> },
    ...(showCompany ? [{ key: "company", label: co.singular, width: 1.8, text: (r: DocRow) => coName(names, r), render: (r: DocRow) => <span className="co-deleted"><span className="ell">{coName(names, r) || "—"}</span>{r.company_id && names.deletedCompanies?.[r.company_id] && <DeletedPill />}</span> }] : []),
    ...(showEngagement ? [{ key: "eng", label: eng.singular, width: 2, text: (r: DocRow) => (r.engagement_id ? names.engagements[r.engagement_id] ?? eng.singular : "Account"), render: (r: DocRow) => <span className="ell">{r.engagement_id ? names.engagements[r.engagement_id] ?? eng.singular : "Account"}</span> }] : []),
    { key: "from", label: "From", width: 0.95, text: (r) => r.source_number ?? "", sortValue: (r) => r.source_number ?? "",
      render: (r) => (r.source_number ? <span className="from-n" title={`Made From ${r.source_number}`}>{r.source_number}</span> : <span className="note">—</span>) },
    { key: "date", label: "Date", width: 1.35, text: (r) => fmtDate(r.issue_date), sortValue: (r) => r.issue_date, render: (r) => <span className="mono">{fmtDate(r.issue_date)}</span> },
    { key: "amount", label: "Amount", width: 1.1, numeric: true, text: (r) => (r.doc_type === "document" ? "—" : m2(r.total)), sortValue: (r) => r.total },
    { key: "balance", label: "Balance", width: 1.1, numeric: true, text: (r) => (r.doc_type === "invoice" ? m2(r.balance_due) : "—"), sortValue: (r) => (r.doc_type === "invoice" ? r.balance_due : -1) },
    { key: "status", label: "Status", width: 1.45, text: (r) => statusOf(r, today), render: (r) => { const s = statusOf(r, today); return <span className={`pill ${STATUS_PILL[s] ?? "p-mute"}`}>{s}</span>; } },
  ];
  return (
    <div>
      <div className="toolbar" style={{ alignItems: "center" }}>
        <div className="tabs" role="tablist" style={{ margin: 0 }}>
          <button role="tab" aria-selected={type === "all"} className={`tab ${type === "all" ? "on" : ""}`} onClick={() => setType("all")}>All <span className="cnt">{rows.length}</span></button>
          {DOC_TYPE_KEYS.map((t) => <button key={t} role="tab" aria-selected={type === t} className={`tab ${type === t ? "on" : ""}`} onClick={() => setType(t)}>{t === "document" ? "General" : term(t === "change_order" ? "changeOrder" : t).plural} <span className="cnt">{counts[t]}</span></button>)}
        </div>
        <div className="grow searchbox"><label className="fl" htmlFor={`${tableKey}-q`} style={{ position: "absolute", width: 1, height: 1, overflow: "hidden", clip: "rect(0 0 0 0)" }}>Search {doc.plural}</label>
          <Icon name="search" /><input id={`${tableKey}-q`} className="inp" type="search" value={q} placeholder={`Search Number, ${co.singular}, Status…`} onChange={(e) => setQ(e.target.value)} /></div>
      </div>
      <DataTable tableKey={tableKey} columns={cols} rows={shown} onRowClick={(r) => router.push(`/documents?doc=${r.id}`)} rowHref={(r) => `/documents?doc=${r.id}`} empty={`No ${doc.inSentencePlural} match.`}
        bulk={{ table: "documents", noun: "document", noEdit: true, nameOf: (r) => [r.number, r.title || DOC_TYPES[r.doc_type].label, coName(names, r)].filter(Boolean).join(" · ") }} />
    </div>
  );
}
