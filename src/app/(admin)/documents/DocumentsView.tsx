"use client";
import Link from "next/link";
import { PageHeader } from "@/components/ui/PageHeader";
import { KpiTile } from "@/components/ui/KpiTile";
import { DocEditor, type EsignData } from "@/components/docs/DocEditor";
import { DocumentsList, NewDocMenu } from "@/components/docs/DocumentsList";
import { m0 } from "@/components/docs/format";
import { rollup } from "@/lib/docs/rollup";
import { term, withArticle } from "@/lib/terms";
import type { DocFull, DocLookups, DocRow, LibraryClause, OrgSettings } from "@/lib/docs/types";

type Props = {
  rows: DocRow[]; lookups: DocLookups; org: OrgSettings; library: LibraryClause[]; today: string;
  initial: DocFull | null; banner: string | null; sourceNumber: string | null; notFound: boolean; editorKey: string; startEditing?: boolean; esign?: EsignData;
};

export function DocumentsView({ rows, lookups, org, library, today, initial, banner, sourceNumber, notFound, editorKey, startEditing, esign }: Props) {
  if (initial) {
    return <DocEditor key={editorKey} initial={initial} lookups={lookups} org={org} library={library} rows={rows} banner={banner} sourceNumber={sourceNumber} startEditing={startEditing} esign={esign} />;
  }
  const r = rollup(rows, today);
  const doc = term("document"), inv = term("invoice"), n = (k: number, t: { inSentence: string; inSentencePlural: string }) => (k === 1 ? t.inSentence : t.inSentencePlural);
  const names = {
    companies: Object.fromEntries(lookups.companies.map((c) => [c.id, c.name])),
    engagements: Object.fromEntries(lookups.engagements.map((e) => [e.id, e.name])),
    deletedCompanies: Object.fromEntries(lookups.companies.filter((c) => c.deleted_at).map((c) => [c.id, true])),
  };
  return (
    <>
      <PageHeader eyebrow="Billing & Agreements" title={doc.plural} sub={`Create, send, print and track ${inv.inSentencePlural}, ${term("proposal").inSentencePlural}, ${term("contract").inSentencePlural} and ${term("changeOrder").inSentencePlural}.`}
        actions={<><Link className="btn" href="/settings/documents">Letterhead & Clauses</Link><NewDocMenu /></>} />
      {notFound && <div className="banner">That {doc.inSentence} no longer exists. It may have been deleted.</div>}
      <div className="kpis docs-kpis">
        <KpiTile title="Outstanding A/R" value={m0(r.outstanding)} color={r.overdueCount ? "var(--sl-red)" : "var(--sl-yellow-ink)"} back={`Unpaid balance on ${r.openCount} sent ${n(r.openCount, inv)}, after retainage and payments.`} />
        <KpiTile title="Overdue" value={m0(r.overdue)} color="var(--sl-red)" back={`${r.overdueCount} ${n(r.overdueCount, inv)} ${r.overdueCount === 1 ? "is" : "are"} past the due date with money still owed.`} />
        <KpiTile title="Collected (This Year)" value={m0(r.collectedThisYear)} color="var(--sl-lime)" back={`Payments recorded in ${today.slice(0, 4)} across all ${inv.inSentencePlural}.`} />
        <KpiTile title="Pending Approval" value={m0(r.pendingValue)} color="var(--sl-blue-soft)" back={`${r.pendingCount} sent ${n(r.pendingCount, term("proposal"))}, ${n(r.pendingCount, term("contract"))} or ${n(r.pendingCount, term("changeOrder"))} waiting on the client.`} />
        <KpiTile title="Accepted / Signed Value" value={m0(r.contracted)} back={`Accepted ${term("proposal").inSentencePlural} + signed or active ${term("contract").inSentencePlural} + approved ${term("changeOrder").inSentencePlural}. ${withArticle(term("proposal").inSentence, true)} turned into a signed ${term("contract").inSentence} counts once.`} />
      </div>
      <section className="card">
        <div className="c-h"><span className="dot" /><h3>All {doc.plural}</h3><span className="meta">{rows.length} Total</span></div>
        <DocumentsList rows={rows} names={names} today={today} tableKey="documents" />
      </section>
    </>
  );
}
