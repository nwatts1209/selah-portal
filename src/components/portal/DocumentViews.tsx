"use client";
import Link from "next/link";
import { useToast } from "@/components/ui/Toast";
import { term } from "@/lib/terms";
import { docKind, docName, docPill, doneItems, invoiceOpen, invoicePill, isInvoice, longDate, money, shortDate, todos } from "@/lib/portal/derive";
import type { PortalDocument } from "@/lib/portal/types";
import { usePortal } from "./PortalContext";
import { TodoList } from "./parts";

export function TodoView() {
  const p = usePortal();
  return (
    <>
      <div><h1>Your To-Do</h1><p className="cp-sub">Everything we need from you, in one place.</p></div>
      <section className="cp-card"><TodoList items={todos(p)} done={doneItems(p)} /></section>
    </>
  );
}

function DocRow({ d }: { d: PortalDocument }) {
  const pill = docPill(d);
  return (
    <div className="cp-row">
      <span className="cp-ft" aria-hidden="true">PDF</span>
      <span><b title={docName(d)}>{docName(d)}</b><small>{[d.number, docKind(d)].filter(Boolean).join(" · ")}</small></span>
      <span className="right">
        <span className={`pill ${pill.cls}`}>{pill.text}</span>
        {d.needsMySignature && d.signUrl && <a className="btn primary sm" href={d.signUrl}>Review &amp; Sign</a>}
        {!d.needsMySignature && d.viewUrl && <a className="btn sm" href={d.viewUrl} target="_blank" rel="noopener noreferrer">View</a>}
      </span>
    </div>
  );
}

function InvoiceRow({ d, detail }: { d: PortalDocument; detail?: boolean }) {
  const pill = invoicePill(d);
  const open = invoiceOpen(d);
  const when = open
    ? [detail && d.issue_date ? `Issued ${shortDate(d.issue_date)}` : null, d.due_date ? `Due ${shortDate(d.due_date)}` : null].filter(Boolean).join(" · ")
    : /^paid/i.test(d.status) ? "Paid" : longDate(d.issue_date);
  return (
    <div className="cp-row">
      <span className="cp-ft inv" aria-hidden="true">INV</span>
      <span><b title={[d.number, d.title].filter(Boolean).join(" · ")}>{[d.number, d.title].filter(Boolean).join(" · ") || term("invoice").singular}</b><small>{when || " "}</small></span>
      <span className="right">
        <span className={`pill ${pill.cls}`}>{pill.text}</span>
        {detail && d.viewUrl && <a className="btn sm" href={d.viewUrl} target="_blank" rel="noopener noreferrer">View</a>}
      </span>
    </div>
  );
}

export function DocumentsView() {
  const p = usePortal();
  const docs = p.documents.filter((d) => !isInvoice(d));
  const invs = p.documents.filter(isInvoice);
  return (
    <>
      <div><h1>{term("document").plural}</h1></div>
      <section className="cp-card">
        <div className="cp-rows">{docs.map((d) => <DocRow key={d.id} d={d} />)}</div>
        {!docs.length && <p className="cp-empty">Nothing here yet.</p>}
      </section>
      <section className="cp-card">
        <div className="cp-rowhead"><h2>{term("invoice").plural}</h2>{invs.length > 0 && <Link className="btn sm" href="/portal/invoices">View All</Link>}</div>
        <div className="cp-rows">{invs.slice(0, 3).map((d) => <InvoiceRow key={d.id} d={d} />)}</div>
        {!invs.length && <p className="cp-empty">No {term("invoice").inSentencePlural} yet.</p>}
      </section>
    </>
  );
}

export function InvoicesView() {
  const p = usePortal();
  const toast = useToast();
  const invs = p.documents.filter(isInvoice);
  const due = invs.filter(invoiceOpen).reduce((s, d) => s + Number(d.balance_due ?? 0), 0);
  return (
    <>
      <div><h1>{term("invoice").plural}</h1></div>
      <section className="cp-card">
        <div className="cp-rowhead" style={{ marginBottom: 0 }}>
          <div><span className="cp-sub">Balance Due</span><div className="cp-big ink">{money(due, true)}</div></div>
          {due > 0 && <button type="button" className="btn primary" onClick={() => toast("Online payment is coming soon.")}>Pay Now</button>}
        </div>
        {due > 0 && <p className="cp-sub" style={{ fontSize: 13, marginTop: 8 }}>Online payment by card or bank transfer is coming soon.</p>}
      </section>
      <section className="cp-card">
        <div className="cp-rows">{invs.map((d) => <InvoiceRow key={d.id} d={d} detail />)}</div>
        {!invs.length && <p className="cp-empty">No {term("invoice").inSentencePlural} yet.</p>}
      </section>
    </>
  );
}
