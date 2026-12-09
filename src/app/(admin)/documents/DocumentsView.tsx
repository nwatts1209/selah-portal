"use client";
import Link from "next/link";
import { PageHeader } from "@/components/ui/PageHeader";
import { KpiTile } from "@/components/ui/KpiTile";
import type { Details } from "@/components/ui/DetailsPanel";
import { PageBoard, listTile, usePageBoard } from "@/components/ui/PageBoard";
import type { TileDef } from "@/components/ui/Tiles";
import { docRow } from "@/lib/details";
import { DocEditor, type EsignData } from "@/components/docs/DocEditor";
import { DocumentsList, NewDocMenu } from "@/components/docs/DocumentsList";
import { m0 } from "@/components/docs/format";
import { rollup, rollupLists } from "@/lib/docs/rollup";
import type { DocRow as DocRowT } from "@/lib/docs/types";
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
  return <DocumentsBoard rows={rows} lookups={lookups} today={today} notFound={notFound} />;
}

/** The Documents list page as a tile board: Key Numbers, every document, and what is unpaid, waiting or just sent. */
function DocumentsBoard({ rows, lookups, today, notFound }: { rows: DocRow[]; lookups: DocLookups; today: string; notFound: boolean }) {
  const board = usePageBoard();
  const r = rollup(rows, today);
  const doc = term("document"), inv = term("invoice"), n = (k: number, t: { inSentence: string; inSentencePlural: string }) => (k === 1 ? t.inSentence : t.inSentencePlural);
  const names = {
    companies: Object.fromEntries(lookups.companies.map((c) => [c.id, c.name])),
    engagements: Object.fromEntries(lookups.engagements.map((e) => [e.id, e.name])),
    deletedCompanies: Object.fromEntries(lookups.companies.filter((c) => c.deleted_at).map((c) => [c.id, true])),
  };
  const L = rollupLists(rows, today);
  const newest = (a: DocRowT, b: DocRowT) => (b.issue_date ?? "").localeCompare(a.issue_date ?? "");
  const byDue = (a: DocRowT, b: DocRowT) => (a.due_date ?? "").localeCompare(b.due_date ?? "");
  const typeOf = (d: DocRowT) => term(d.doc_type === "change_order" ? "changeOrder" : (d.doc_type as "proposal")).plural;
  const pick = (list: DocRowT[], show: "total" | "balance" | "paid", empty: string, sort = newest, group?: (d: DocRowT) => string): Details => ({
    sub: `${list.length} ${list.length === 1 ? doc.singular : doc.plural}`, empty,
    rows: [...list].sort(sort).map((d) => ({ ...docRow(d, names.companies[d.company_id ?? ""], show, today), group: group?.(d) })),
  });
  const metric = (id: string, title: string, body: React.ReactNode): TileDef => ({ id, title, bare: true, w: 6, body });
  const sent = rows.filter((d) => !["Draft", "Void"].includes(d.status) && !d.is_example);
  const unpaid = pick(L.open, "balance", "", byDue, (d) => (L.overdue.includes(d) ? "Overdue" : "Not Due Yet"));
  const waiting = pick(L.pending, "total", "", newest, typeOf);

  const tiles: TileDef[] = [
    metric("k-ar", "Outstanding A/R", <KpiTile title="Outstanding A/R" value={m0(r.outstanding)} color={r.overdueCount ? "var(--sl-red)" : "var(--sl-yellow-ink)"} back={`Unpaid balance on ${r.openCount} sent ${n(r.openCount, inv)}, after retainage and payments.`}
      details={() => ({ ...pick(L.open, "balance", `No unpaid ${inv.inSentencePlural}.`, byDue, (d) => (L.overdue.includes(d) ? "Overdue" : "Not Due Yet")), groups: ["Overdue", "Not Due Yet"] })} />),
    metric("k-overdue", "Overdue", <KpiTile title="Overdue" value={m0(r.overdue)} color="var(--sl-red)" back={`${r.overdueCount} ${n(r.overdueCount, inv)} ${r.overdueCount === 1 ? "is" : "are"} past the due date with money still owed.`}
      details={() => pick(L.overdue, "balance", "Nothing overdue. Nice.", byDue)} />),
    metric("k-collected", "Collected (This Year)", <KpiTile title="Collected (This Year)" value={m0(r.collectedThisYear)} color="var(--sl-lime)" back={`Payments recorded in ${today.slice(0, 4)} across all ${inv.inSentencePlural}.`}
      details={() => ({ sub: `${L.collectedThisYear.length} ${L.collectedThisYear.length === 1 ? inv.singular : inv.plural}`, empty: `No payments recorded in ${today.slice(0, 4)} yet.`, rows: L.collectedThisYear.sort((a, b) => b.amount - a.amount).map(({ d, amount }) => ({ ...docRow(d, names.companies[d.company_id ?? ""], "paid", today), value: m0(amount), valueColor: "var(--sl-lime)", group: undefined })) })} />),
    metric("k-pending", "Pending Approval", <KpiTile title="Pending Approval" value={m0(r.pendingValue)} color="var(--sl-blue-soft)" back={`${r.pendingCount} sent ${n(r.pendingCount, term("proposal"))}, ${n(r.pendingCount, term("contract"))} or ${n(r.pendingCount, term("changeOrder"))} waiting on the client.`}
      details={() => pick(L.pending, "total", "Nothing waiting on a client.", newest, typeOf)} />),
    { ...metric("k-signed", "Accepted / Signed Value", <KpiTile title="Accepted / Signed Value" value={m0(r.contracted)} back={`Accepted ${term("proposal").inSentencePlural} + signed or active ${term("contract").inSentencePlural} + approved ${term("changeOrder").inSentencePlural}. ${withArticle(term("proposal").inSentence, true)} turned into a signed ${term("contract").inSentence} counts once.`}
      details={() => pick(L.contracted, "total", `Nothing accepted or signed yet.`, newest, typeOf)} />), startHidden: true },
    { id: "list", title: `All ${doc.plural}`, meta: `${rows.length} Total`, w: 24, body: <DocumentsList rows={rows} names={names} today={today} tableKey="documents" /> },
    listTile({ id: "unpaid", title: "Unpaid", meta: m0(r.outstanding), w: 8, color: "var(--sl-red)", empty: "Nothing owed right now.", rows: unpaid.rows, details: { groups: ["Overdue", "Not Due Yet"] } }),
    listTile({ id: "waiting", title: "Waiting On Client", w: 8, color: "var(--sl-blue-soft)", empty: "Nothing waiting on a client.", rows: waiting.rows }),
    listTile({ id: "sent", title: "Recently Sent", w: 8, empty: `Nothing sent yet.`, rows: [...sent].sort(newest).map((d) => docRow(d, names.companies[d.company_id ?? ""], "total", today)) }),
  ];

  return (
    <>
      <PageHeader eyebrow="Billing & Agreements" title={doc.plural} sub={`Create, send, print and track ${inv.inSentencePlural}, ${term("proposal").inSentencePlural}, ${term("contract").inSentencePlural} and ${term("changeOrder").inSentencePlural}.`}
        actions={<><Link className="btn" href="/settings/documents">Letterhead & Clauses</Link><NewDocMenu />{board.button}</>} />
      {notFound && <div className="banner">That {doc.inSentence} no longer exists. It may have been deleted.</div>}
      <PageBoard pageKey="documents" board={board} tiles={tiles} />
    </>
  );
}
