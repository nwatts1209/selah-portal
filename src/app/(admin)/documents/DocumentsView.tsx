"use client";
import Link from "next/link";
import { PageHeader } from "@/components/ui/PageHeader";
import { KpiTile } from "@/components/ui/KpiTile";
import { DocEditor } from "@/components/docs/DocEditor";
import { DocumentsList, NewDocMenu } from "@/components/docs/DocumentsList";
import { m0 } from "@/components/docs/format";
import { rollup } from "@/lib/docs/rollup";
import type { DocFull, DocLookups, DocRow, LibraryClause, OrgSettings } from "@/lib/docs/types";

type Props = {
  rows: DocRow[]; lookups: DocLookups; org: OrgSettings; library: LibraryClause[]; today: string;
  initial: DocFull | null; banner: string | null; sourceNumber: string | null; notFound: boolean; editorKey: string;
};

export function DocumentsView({ rows, lookups, org, library, today, initial, banner, sourceNumber, notFound, editorKey }: Props) {
  if (initial) {
    return <DocEditor key={editorKey} initial={initial} lookups={lookups} org={org} library={library} rows={rows} banner={banner} sourceNumber={sourceNumber} />;
  }
  const r = rollup(rows, today);
  const names = {
    companies: Object.fromEntries(lookups.companies.map((c) => [c.id, c.name])),
    engagements: Object.fromEntries(lookups.engagements.map((e) => [e.id, e.name])),
  };
  return (
    <>
      <PageHeader eyebrow="Billing & Agreements" title="Document Studio" sub="Create, send, print and track invoices, proposals, contracts and change orders."
        actions={<><Link className="btn" href="/settings/documents">Letterhead & Clauses</Link><NewDocMenu /></>} />
      {notFound && <div className="banner">That document no longer exists. It may have been deleted.</div>}
      <div className="kpis docs-kpis">
        <KpiTile title="Outstanding A/R" value={m0(r.outstanding)} color={r.overdueCount ? "var(--sl-red)" : "var(--sl-yellow-ink)"} back={`Unpaid balance on ${r.openCount} sent invoice${r.openCount === 1 ? "" : "s"}, after retainage and payments.`} />
        <KpiTile title="Overdue" value={m0(r.overdue)} color="var(--sl-red)" back={`${r.overdueCount} invoice${r.overdueCount === 1 ? " is" : "s are"} past the due date with money still owed.`} />
        <KpiTile title="Collected (This Year)" value={m0(r.collectedThisYear)} color="var(--sl-lime)" back={`Payments recorded in ${today.slice(0, 4)} across all invoices.`} />
        <KpiTile title="Pending Approval" value={m0(r.pendingValue)} color="var(--sl-blue-soft)" back={`${r.pendingCount} sent proposal${r.pendingCount === 1 ? "" : "s"}, contract${r.pendingCount === 1 ? "" : "s"} or change order${r.pendingCount === 1 ? "" : "s"} waiting on the client.`} />
        <KpiTile title="Accepted / Signed Value" value={m0(r.contracted)} back="Accepted proposals + signed or active contracts + approved change orders. A proposal turned into a signed contract counts once." />
      </div>
      <section className="card">
        <div className="c-h"><span className="dot" /><h3>All Documents</h3><span className="meta">{rows.length} Total</span></div>
        <DocumentsList rows={rows} names={names} today={today} tableKey="documents" />
      </section>
    </>
  );
}
