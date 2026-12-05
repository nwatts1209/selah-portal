"use client";
import "./docs.css";
import { DataTable, type Column } from "@/components/ui/DataTable";
import { KpiTile } from "@/components/ui/KpiTile";
import { KpiGroup, type Details } from "@/components/ui/DetailsPanel";
import { docRow } from "@/lib/details";
import { byEngagement, rollup, rollupLists, type EngagementLine } from "@/lib/docs/rollup";
import type { DocRow } from "@/lib/docs/types";
import { DocumentsList, NewDocMenu } from "./DocumentsList";
import { m0, pctFmt } from "./format";
import { term } from "@/lib/terms";

type Props = { rows: DocRow[]; today: string; companyId: string | null; engagementId: string | null; companyName: string; engagements: { id: string; name: string }[] };

export function DocumentsRollupView({ rows, today, companyId, engagementId, companyName, engagements }: Props) {
  const r = rollup(rows, today);
  const eng = term("engagement"), co = term("company"), inv = term("invoice"), doc = term("document"), pro = term("proposal"), ctr = term("contract");
  const engName = Object.fromEntries(engagements.map((e) => [e.id, e.name]));
  const lines = engagementId ? [] : byEngagement(rows, today, engagements.map((e) => e.id));
  const cols: Column<EngagementLine & { id: string }>[] = [
    { key: "eng", label: eng.singular, width: 2.4, text: (l) => (l.engagementId ? engName[l.engagementId] ?? eng.singular : `${co.singular} Account`),
      render: (l) => l.engagementId ? engName[l.engagementId] ?? eng.singular : <span><b>{co.singular} Account</b> <span className="note">No {eng.singular}</span></span> },
    { key: "cv", label: `${ctr.singular} Value`, width: 1.2, numeric: true, text: (l) => m0(l.contractValue), sortValue: (l) => l.contractValue },
    { key: "inv", label: "Invoiced", width: 1.1, numeric: true, text: (l) => m0(l.invoiced), sortValue: (l) => l.invoiced },
    { key: "bal", label: "Balance", width: 1.1, numeric: true, text: (l) => m0(l.balance), sortValue: (l) => l.balance,
      render: (l) => <span style={{ color: l.overdue ? "var(--sl-red)" : undefined, fontWeight: l.overdue ? 700 : undefined }}>{m0(l.balance)}</span> },
    { key: "pct", label: "% Billed", width: 1.6, text: (l) => pctFmt(l.pctBilled), sortValue: (l) => l.pctBilled,
      render: (l) => <div className="mbar"><div className="progress"><i style={{ width: `${l.pctBilled}%` }} /></div><span>{l.contractValue ? pctFmt(Math.round(l.pctBilled)) : "—"}</span></div> },
  ];
  const L = rollupLists(rows, today);
  const newest = (a: DocRow, b: DocRow) => (b.issue_date ?? "").localeCompare(a.issue_date ?? "");
  const pick = (list: DocRow[], show: "total" | "balance" | "paid", empty: string, value?: (d: DocRow) => number): Details => ({
    sub: `${list.length} ${list.length === 1 ? doc.singular : doc.plural}`, empty,
    rows: [...list].sort(newest).map((d) => { const row = docRow(d, undefined, show, today);
      return { ...row, sub: [row.sub, d.engagement_id ? engName[d.engagement_id] : null].filter(Boolean).join(" · "), group: d.engagement_id ? engName[d.engagement_id] ?? eng.singular : `${co.singular} Account`, ...(value ? { value: m0(value(d)) } : {}) }; }),
  });
  const aging: [keyof typeof r.aging, string][] = [["current", "Current"], ["d1_30", "1–30 Days"], ["d31_60", "31–60 Days"], ["d60", "60+ Days"]];
  return (
    <div className="rollup" style={{ display: "flex", flexDirection: "column", gap: "var(--sl-gap)" }}>
      <KpiGroup style={{ marginBottom: 0 }}>
        <KpiTile title="Total Contracted" value={m0(r.contracted)} back={`Accepted ${pro.inSentencePlural} + signed or active ${ctr.inSentencePlural} + approved ${term("changeOrder").inSentencePlural}.`}
          details={() => pick(L.contracted, "total", "Nothing accepted or signed yet.")} />
        <KpiTile title="Invoiced" value={m0(r.invoiced)} color="var(--sl-blue-soft)" back={`Total of ${inv.inSentencePlural} that have been sent (drafts and void ${inv.inSentencePlural} are left out).`}
          details={() => pick(L.billed, "total", `No ${inv.inSentencePlural} sent yet.`)} />
        <KpiTile title="Collected" value={m0(r.collected)} color="var(--sl-lime)" back={`Payments recorded against these ${inv.inSentencePlural}.`}
          details={() => pick(L.collected, "paid", "No payments recorded yet.")} />
        <KpiTile title="Outstanding" value={m0(r.outstanding)} color={r.overdueCount ? "var(--sl-red)" : "var(--sl-yellow-ink)"} back={r.overdueCount ? `${m0(r.overdue)} of this is overdue on ${r.overdueCount} ${r.overdueCount === 1 ? inv.inSentence : inv.inSentencePlural}.` : `Unpaid balances on sent ${inv.inSentencePlural}. Nothing is overdue.`}
          details={() => pick(L.open, "balance", `No unpaid ${inv.inSentencePlural}.`)} />
        <KpiTile title="Retainage Held" value={m0(r.retainageHeld)} color="var(--sl-faint)" back={`Amounts held back on ${inv.inSentencePlural} as retainage, to be billed when the work is accepted.`}
          details={() => pick(L.retainage, "total", "No retainage held.", (d) => d.retainage_amount)} />
      </KpiGroup>
      {!engagementId && (
        <section className="card">
          <div className="c-h"><span className="dot" /><h3>{eng.plural} Summary</h3><span className="meta">{companyName}</span></div>
          <DataTable tableKey="docs-rollup-engagements" columns={cols} rows={lines.map((l) => ({ ...l, id: l.engagementId ?? "account" }))} empty={`No ${eng.inSentencePlural} or ${doc.inSentencePlural} yet.`} />
        </section>
      )}
      <section className="card" style={{ "--c": "var(--sl-red)" } as React.CSSProperties}>
        <div className="c-h"><span className="dot" /><h3>Receivables Aging</h3><span className="meta">{m0(r.outstanding)} Open</span></div>
        <div className="aging">{aging.map(([k, label]) => <div key={k} className={`b ${k !== "current" && r.aging[k] > 0 ? "late" : ""}`}><span>{label}</span><b>{m0(r.aging[k])}</b></div>)}</div>
      </section>
      <section className="card">
        <div className="c-h"><span className="dot" /><h3>{doc.plural}</h3><NewDocMenu companyId={companyId} engagementId={engagementId} /></div>
        <DocumentsList rows={rows} names={{ companies: companyId ? { [companyId]: companyName } : {}, engagements: engName }} today={today}
          tableKey={engagementId ? "docs-rollup-eng" : "docs-rollup-co"} showCompany={false} showEngagement={!engagementId} />
      </section>
    </div>
  );
}
