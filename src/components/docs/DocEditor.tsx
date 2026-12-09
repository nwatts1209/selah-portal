"use client";
import { NumberField } from "@/components/ui/NumberField";
import "./docs.css";
import { useEffect, useMemo, useRef, useState } from "react";
import { useDraft } from "@/lib/drafts/useDraft";
import { useRouter } from "next/navigation";
import { Icon } from "@/components/ui/Icon";
import { Picker } from "@/components/ui/Picker";
import { RichText } from "@/components/ui/RichText";
import { useToast } from "@/components/ui/Toast";
import { ThemeToggle } from "@/components/ui/Shell";
import { useLayoutStore } from "@/lib/useLayout";
import { term, withArticle } from "@/lib/terms";
import { computeTotals, contractSummary, dueDateFromTerms, effectiveStatus, lineAmount, milestoneAmounts, round2 } from "@/lib/docs/pricing";
import { applyCompany, applyEngagement, blankLine, defaultClauses, fileName, linesFromService, withServiceScope } from "@/lib/docs/convert";
import { priceShort } from "@/lib/services";
import { contractedValue } from "@/lib/docs/rollup";
import { saveDocument, templateFromDoc } from "@/lib/docs/actions";
import { DeleteConfirm } from "@/components/ui/DeleteConfirm";
import { companyPickList } from "@/lib/companies";
import { CompanyName } from "@/components/crm/CompanyName";
import { CO_REASONS, DOC_TYPES, FILL_FIELDS, LETTERHEADS, STATUS_PILL, newId, type Letterhead } from "@/lib/docs/types";
import { letterheadOf } from "./DocTemplate";
import type { DocClause, DocFull, DocLine, DocLookups, DocRow, LibraryClause, OrgSettings } from "@/lib/docs/types";
import { DocPreview, PrintCopy } from "./DocPreview";
import { PayOptionsEditor } from "./PayOptions";
import { ActionMenu } from "@/components/ui/ActionMenu";
import { InvoicedCard, LinkPicker, RelatedDocs, useRelated } from "./RelatedDocs";
import { deleteNote, invoicedAgainst, liveContractFrom } from "@/lib/docs/links";
import { linkDocument } from "@/lib/docs/linkActions";
import { SendDialog } from "@/components/esign/SendDialog";
import { SigningPanel, type SigRequest } from "@/components/esign/SigningPanel";
import type { SavedSignature } from "@/lib/esignTypes";

export type EsignData = { requests: SigRequest[]; saved: SavedSignature | null; sendReady: boolean };
import { m2, pctFmt, todayIso } from "./format";

type Props = {
  initial: DocFull; lookups: DocLookups; org: OrgSettings; library: LibraryClause[]; rows: DocRow[];
  banner?: string | null; sourceNumber?: string | null; backHref?: string; startEditing?: boolean; esign?: EsignData;
};

const FEE_TYPES = ["Fixed Fee", "Hourly", "Contingency", "Retainer", "Fixed Fee + Contingency"];
const SUMMARY_LABEL = { invoice: "Services Provided", proposal: "Overview", contract: "Recitals / Overview", change_order: "Description Of Change", document: "Body" } as const;

export function DocEditor({ initial, lookups, org, library, rows, banner, sourceNumber, backHref = "/documents", startEditing = false, esign }: Props) {
  const [doc, setDoc] = useState<DocFull>(initial);
  const [saved, setSaved] = useState(() => (initial.id ? JSON.stringify(initial) : ""));
  const [busy, setBusy] = useState("");
  const [pane, setPane] = useState(0);
  const [split, saveSplit] = useLayoutStore<number>("split:doc-editor", 540);
  const [live, setLive] = useState<number | null>(null);
  const [confirmDel, setConfirmDel] = useState(false);
  const [payOpen, setPayOpen] = useState(false);
  // Saved documents open read-only; Edit switches to the form. New or just-converted documents open in Edit.
  const [mode, setMode] = useState<"view" | "edit">(initial.id && !banner && !startEditing ? "view" : "edit");
  const splitRef = useRef<HTMLDivElement>(null);
  const router = useRouter();
  const toast = useToast();
  const today = todayIso();
  const co = term("company"), eng = term("engagement"), ct = term("contact"), inv = term("invoice"), ctr = term("contract"), cos = term("changeOrder"), svc = term("catalogService"), doc_ = term("document");
  const info = DOC_TYPES[doc.doc_type];
  const t = useMemo(() => computeTotals(doc), [doc]);
  const status = effectiveStatus({ ...doc, balance_due: t.balanceDue }, today);
  const dirty = JSON.stringify(doc) !== saved;
  // Never Lose My Work: the editor's work is kept as a draft until saved or undone on purpose.
  const draft = useDraft({
    form: `doc:${initial.id ?? `new-${initial.doc_type}-${initial.source_doc_id ?? initial.company_id ?? ""}`}`,
    label: `${DOC_TYPES[initial.doc_type].label} ${initial.number ?? ""}`.trim(),
    value: doc, setValue: setDoc, savedJson: saved || JSON.stringify(initial),
    version: (initial as { updated_at?: string }).updated_at ?? null,
    save: async () => !!(await save()),
  });
  useEffect(() => { if (draft.restoredAt) setMode("edit"); }, [draft.restoredAt]);
  const company = lookups.companies.find((c) => c.id === doc.company_id);
  const gen = doc.doc_type === "document"; // general document: letterhead, letters, NDAs — no pricing
  const [tplName, setTplName] = useState<string | null>(null);
  const [sending, setSending] = useState<"sign" | "email" | null>(null);
  const canSign = ["proposal", "contract", "change_order"].includes(doc.doc_type) || (gen && !!doc.settings.show_signatures);
  /** From the editor: save first (the email always sends the saved version), then open the send panel. */
  async function openSend(kind: "sign" | "email") { const s = await ensureSaved(); if (s?.id) setSending(kind); }

  useEffect(() => { setDoc(initial); setSaved(initial.id ? JSON.stringify(initial) : ""); setMode(initial.id && !banner && !startEditing ? "view" : "edit"); }, [initial, banner, startEditing]);
  // Tab close / refresh with unsaved edits is handled app-wide (UnsavedHost); the draft is already kept.

  const set = (patch: Partial<DocFull>) => setDoc((d) => ({ ...d, ...patch }));
  const setX = (patch: Partial<DocFull["extras"]>) => setDoc((d) => ({ ...d, extras: { ...d.extras, ...patch } }));
  const setS = (patch: Partial<DocFull["settings"]>) => setDoc((d) => ({ ...d, settings: { ...d.settings, ...patch } }));
  const setLine = (id: string, patch: Partial<DocLine>) => setDoc((d) => ({ ...d, lines: d.lines.map((l) => (l.id === id ? { ...l, ...patch } : l)) }));
  const move = <T,>(arr: T[], i: number, dir: number) => { const j = i + dir; if (j < 0 || j >= arr.length) return arr; const a = [...arr]; [a[i], a[j]] = [a[j], a[i]]; return a; };

  // ---------- Saving ----------
  async function save(nextStatus?: string, override?: DocFull) {
    const base = override ?? doc;
    if (!base.company_id && base.doc_type !== "document") { toast(`Pick ${withArticle(term("company").inSentence)} first.`, true); return null; }
    setBusy("Saving…");
    const r = await saveDocument({ ...base, status: nextStatus ?? base.status });
    setBusy("");
    if (!r.ok) { toast(r.error, true); return null; }
    const next = { ...base, id: r.id, number: r.number ?? base.number, status: r.status ?? nextStatus ?? base.status };
    setDoc(next); setSaved(JSON.stringify(next)); draft.clear();
    toast(nextStatus && nextStatus !== base.status ? `Saved And Marked ${r.status}` : `${info.label} Saved`);
    if (!base.id) router.replace(`/documents?doc=${r.id}&edit=1`); // stay in the editor after the first save
    router.refresh();
    return next;
  }
  async function saveAsTemplate(name: string) {
    if (!name.trim()) return toast("Give the template a name.", true);
    const r = await templateFromDoc(doc, name.trim(), "General");
    if (!r.ok) return toast(r.error, true);
    toast("Saved As A Template. Find It Under New Document."); setTplName(null);
  }
  async function ensureSaved() { return dirty || !doc.id ? save() : doc; }

  function print() {
    const old = document.title;
    document.title = fileName(company?.name ?? "", doc);
    window.print();
    setTimeout(() => { document.title = old; }, 500);
  }

  function del() {
    if (!doc.id) { router.push(backHref); return; }
    setConfirmDel(true);
  }
  function deleted() {
    setConfirmDel(false); setSaved(JSON.stringify(doc));
    toast(`${info.label} Deleted`); router.push(backHref); router.refresh();
  }

  async function goConvert(target: "invoice" | "contract" | "change_order", remaining = false) {
    const s = await ensureSaved(); if (!s?.id) return;
    router.push(`/documents?new=${target}&from=${s.id}${remaining ? "&remaining=1" : ""}`);
  }

  // ---------- Related documents ----------
  const related = useRelated(doc, rows, lookups, today);
  const liveContract = doc.doc_type === "proposal" ? liveContractFrom(rows, doc.id) : null;
  const billed = doc.doc_type === "proposal" ? invoicedAgainst(rows, doc.id, t.total) : null;
  const [linking, setLinking] = useState(false);
  /** Saves a new "made from" link (or clears it) and keeps unsaved edits unsaved. */
  async function setLink(sourceId: string | null) {
    if (!doc.id) return;
    const r = await linkDocument(doc.id, sourceId);
    if (!r.ok) { toast(r.error, true); return; }
    const patch = (d: DocFull): DocFull => { const { source_number: _x, ...extras } = d.extras; void _x; return { ...d, source_doc_id: sourceId, extras }; };
    setDoc((d) => patch(d));
    setSaved((s) => (s ? JSON.stringify(patch(JSON.parse(s) as DocFull)) : s));
    setLinking(false);
    toast(sourceId ? `Linked To ${rows.find((x) => x.id === sourceId)?.number ?? "Document"}` : "Link Removed");
    router.refresh();
  }
  /** The convert buttons, smart about what already exists (used in the side column and the Actions card). */
  const can = {
    contract: doc.doc_type === "proposal" && !liveContract,               // gone once a non-void contract was made from it
    invoice: !!billed && billed.count === 0,                               // no invoices yet: the normal conversion
    remaining: !!billed && billed.count > 0 && !billed.full,               // some invoiced: bill what's left
    changeOrder: doc.doc_type === "contract" && !!doc.id,
  };
  /** `skipMain` leaves out the ones already shown as the header's main action. */
  const convertButtons = (skipMain: boolean) => (
    <>
      {can.contract && <button className="btn sm" onClick={() => goConvert("contract")}>Convert To {ctr.singular}</button>}
      {can.invoice && <button className="btn sm" onClick={() => goConvert("invoice")}>Convert To {inv.singular}</button>}
      {can.remaining && !skipMain && <button className="btn sm" onClick={() => goConvert("invoice", true)}>{inv.singular} Remaining {m2(billed!.remaining)}</button>}
      {can.changeOrder && !skipMain && <button className="btn sm" onClick={() => goConvert("change_order")}><Icon name="plus" />New {cos.singular}</button>}
    </>
  );
  /** The one main action in the view header (approved mockup): bill what's left on a proposal, or change a contract. */
  const mainAction = can.remaining && billed
    ? <button className="btn primary shimmer" onClick={() => goConvert("invoice", true)}><Icon name="money" />{inv.singular} Remaining {m2(billed.remaining)}</button>
    : can.changeOrder ? <button className="btn primary shimmer" onClick={() => goConvert("change_order")}><Icon name="plus" />New {cos.singular}</button> : null;
  const delNote = deleteNote(rows, doc.id, doc.number);
  const companyNames = useMemo(() => Object.fromEntries(lookups.companies.map((c) => [c.id, c.name])), [lookups.companies]);
  const linkModal = linking && doc.id && <LinkPicker docId={doc.id} companyId={doc.company_id} current={doc.source_doc_id} rows={rows} names={companyNames} onPick={(v) => setLink(v)} onClose={() => setLinking(false)} />;
  const deleteModal = confirmDel && doc.id && <DeleteConfirm table="documents" id={doc.id} name={[doc.number, info.label].filter(Boolean).join(" · ")} note={delNote ?? undefined}
    onClose={() => setConfirmDel(false)} onDeleted={deleted} />;
  async function goDuplicate() {
    const s = await ensureSaved(); if (!s?.id) return;
    router.push(`/documents?new=${doc.doc_type}&dup=${s.id}`);
  }

  // ---------- Engagement numbers ----------
  function fillFromEngagement() {
    if (!doc.engagement_id) { toast(`Pick ${withArticle(term("engagement").inSentence)} first.`, true); return; }
    const mine = rows.filter((r) => r.engagement_id === doc.engagement_id && r.id !== doc.id);
    const contracts = mine.filter((r) => r.doc_type === "contract" || r.doc_type === "proposal");
    const original = contractedValue(contracts, today) || Number(lookups.engagements.find((e) => e.id === doc.engagement_id)?.fee_amount ?? 0);
    const prior = round2(mine.filter((r) => r.doc_type === "change_order" && r.status === "Approved").reduce((a, r) => a + r.total, 0));
    const billed = round2(mine.filter((r) => r.doc_type === "invoice" && ["Sent", "Partially Paid", "Paid"].includes(r.status)).reduce((a, r) => a + r.total, 0));
    const signed = mine.filter((r) => r.doc_type === "contract" && ["Signed", "Active", "Completed"].includes(r.status)).sort((a, b) => b.issue_date.localeCompare(a.issue_date))[0];
    setDoc((d) => ({ ...d, source_doc_id: d.doc_type === "change_order" && signed && !d.source_doc_id ? signed.id : d.source_doc_id,
      extras: { ...d.extras, contract: { original, prior_cos: prior, previously_billed: billed } } }));
    toast(`Filled From ${eng.singular}`);
  }

  // ---------- Split pane ----------
  function startDrag(e: React.PointerEvent<HTMLDivElement>) {
    e.preventDefault(); const bar = e.currentTarget; bar.setPointerCapture(e.pointerId); bar.classList.add("on");
    const x0 = splitRef.current!.getBoundingClientRect().left, max = splitRef.current!.clientWidth - 400; let w = split;
    const mv = (ev: PointerEvent) => { w = Math.min(Math.max(ev.clientX - x0, 340), max); setLive(w); };
    const up = () => { bar.classList.remove("on"); bar.removeEventListener("pointermove", mv); bar.removeEventListener("pointerup", up); saveSplit(w); setLive(null); };
    bar.addEventListener("pointermove", mv); bar.addEventListener("pointerup", up);
  }
  const rootRef = useRef<HTMLDivElement>(null);
  const [boxW, setBoxW] = useState(0);
  useEffect(() => {
    const el = rootRef.current; if (!el) return;
    const ro = new ResizeObserver(() => setBoxW(el.clientWidth)); ro.observe(el);
    return () => ro.disconnect();
  }, [mode]);
  const narrow = boxW > 0 && boxW < 940; // too tight for form + paper side by side → Edit / Preview tabs
  const leftW = Math.round(Math.max(340, Math.min(live ?? split, boxW ? boxW - 400 : 9999)));

  // ---------- Pickers ----------
  const coOptions = companyPickList(lookups.companies, doc.company_id).map((c) => ({ value: c.id, label: c.label, sub: c.website ?? undefined, search: [c.dba, c.legal_name, ...(c.aliases ?? [])].filter(Boolean).join(" ") }));
  const engOptions = lookups.engagements.filter((e) => !doc.company_id || e.company_id === doc.company_id)
    .map((e) => ({ value: e.id, label: e.name, sub: [e.type_name, lookups.companies.find((c) => c.id === e.company_id)?.name].filter(Boolean).join(" · ") }));
  const ctOptions = lookups.contacts.filter((c) => c.company_id === doc.company_id)
    .map((c) => ({ value: c.id, label: [c.first_name, c.last_name].filter(Boolean).join(" "), sub: [c.job_title, c.email, c.is_billing ? `Billing ${ct.singular}` : ""].filter(Boolean).join(" · ") }));
  const svcOptions = [{ value: "__blank__", label: "Blank Item", sub: "Type your own description and rate" },
    ...lookups.services.map((s) => ({ value: s.id, label: s.name, sub: [s.code, s.pricing_model, s.duration_label, priceShort(s) || (s.default_rate != null ? `${m2(s.default_rate)} / ${s.unit ?? "Each"}` : null)].filter(Boolean).join(" · "), search: [s.description, s.summary, s.kind].filter(Boolean).join(" ") }))];
  const scopeOptions = lookups.services.filter((s) => s.kind === "Core Service" && (s.phases.length || s.deliverables.length || s.summary))
    .map((s) => ({ value: s.id, label: s.name, sub: [s.code, s.duration_label, `${s.phases.length} Phases`].filter(Boolean).join(" · ") }));
  const insertScope = (svcId: string | null) => {
    const s = lookups.services.find((x) => x.id === svcId); if (!s) return;
    setDoc((d) => withServiceScope(d, s)); toast(`Scope Added From ${s.name}`);
  };
  const statuses = [...new Set([...info.statuses, ...(info.statuses.includes(doc.status) ? [] : [doc.status])])];

  const addItem = (sectionId: string, svcId: string | null) => {
    const s = lookups.services.find((x) => x.id === svcId);
    // Recipe items add the review fee + savings share lines and Payment Options; packages add their items + bundle discount.
    const add = s ? linesFromService(sectionId, doc.lines.length, s, lookups.services) : { lines: [blankLine(sectionId, doc.lines.length)], share: null };
    if (add.share && doc.extras.savings_share) toast("Payment Options Already Set. Replaced With This Item's.");
    else if (add.lines.length > 1) toast(s?.kind === "Package" ? "Package Lines Added" : "Review Fee, Share And Payment Options Added");
    // Proposals: the first Core Service added writes the scope, timeline and deliverables (only if the Overview is still empty).
    const autoScope = !!s && doc.doc_type === "proposal" && s.kind === "Core Service" && !doc.summary && (s.phases.length > 0 || s.deliverables.length > 0);
    if (autoScope) toast(`Scope Added From ${s!.name}. Edit It Under Overview.`);
    setDoc((prev) => {
      const d = autoScope ? withServiceScope(prev, s!) : prev;
      const lines = [...d.lines]; let at = -1;
      lines.forEach((x, i) => { if (x.section_id === sectionId) at = i; });
      lines.splice(at < 0 ? lines.length : at + 1, 0, ...add.lines);
      return { ...d, lines, extras: add.share ? { ...d.extras, savings_share: add.share } : d.extras };
    });
  };
  const sectionOptions = [{ v: "document", l: `Whole ${doc_.singular}` }, ...doc.sections.map((s) => ({ v: s.id, l: `Section: ${s.title || "Untitled"}` }))];
  const sch = doc.extras.schedule ?? [];
  const mil = milestoneAmounts(sch, t.total);
  const cs = contractSummary(doc.extras.contract, t.total);

  const val = (v: string | null | undefined) => v ?? "";
  const nul = (v: string) => (v === "" ? null : v);

  const srcNumber = rows.find((r) => r.id === doc.source_doc_id)?.number ?? sourceNumber;
  const previewProps = { doc, totals: t, org, lookups, status, sourceNumber: srcNumber };

  // ---------- Read-only view ----------
  async function finishEditing() {
    if (dirty) { const r = await save(); if (!r) return; }
    setMode("view"); window.scrollTo({ top: 0 });
  }
  function cancelEditing() {
    // Unsaved edits: Save / Keep Draft / Undo Changes (Undo puts back the saved version).
    draft.requestClose(() => { setMode("view"); window.scrollTo({ top: 0 }); });
  }
  if (mode === "view" && doc.id) {
    const party = lookups.contacts.find((c) => c.id === doc.contact_id);
    const engName = lookups.engagements.find((e) => e.id === doc.engagement_id)?.name;
    const dateLabel = doc.doc_type === "invoice" ? `${inv.singular} Date` : doc.doc_type === "contract" ? "Effective Date" : "Date";
    const sg = doc.extras.signatures ?? {};
    const isSigned = doc.status === "Signed";
    const fmtD = (d: string | null | undefined) => (d ? new Date(`${d}T12:00:00`).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) : "—");
    const facts: [string, React.ReactNode][] = [
      [co.singular, company ? <CompanyName company={company} /> : "—"],
      ...(gen && doc.extras.template_name ? [["Template", doc.extras.template_name]] as [string, React.ReactNode][] : []),
      ...(party ? [[doc.doc_type === "invoice" ? "Bill To" : ct.singular, `${party.first_name} ${party.last_name ?? ""}`.trim()] as [string, React.ReactNode]] : []),
      ...(engName ? [[eng.singular, engName] as [string, React.ReactNode]] : []),
      [dateLabel, fmtD(doc.issue_date)],
      ...(doc.doc_type === "invoice" ? [["Due Date", fmtD(doc.due_date)], ["Terms", doc.terms ?? "—"]] as [string, React.ReactNode][] : []),
      ...(doc.doc_type === "proposal" ? [["Valid Until", fmtD(doc.valid_until)]] as [string, React.ReactNode][] : []),
      ...(doc.client_po ? [["Client PO", doc.client_po]] as [string, React.ReactNode][] : []),
    ];
    return (
      <div className="dedit dview" ref={rootRef}>
        <div className="dbar">
          <div className="grow">
            <button className="backlink" onClick={() => router.push(backHref)}>← Back To {doc_.plural}</button>
            <h1><span className={`typepill ${info.pill}`}>{info.label}</span>{doc.number}<span className={`pill ${STATUS_PILL[status] ?? "p-mute"}`}>{status}</span></h1>
            {(doc.title || company) && <div className="dview-sub ell" title={[company?.name, doc.title].filter(Boolean).join(" · ")}>{[company?.name, doc.title].filter(Boolean).join(" · ")}</div>}
          </div>
          <div className="acts">
            {billed?.full && <span className="pill p-done acts-pill">Fully Invoiced</span>}
            {mainAction}
            <button className="btn" onClick={print}><Icon name="download" />Print / PDF</button>
            <button className="btn" onClick={() => setSending("email")}><Icon name="mail" />Email</button>
            {canSign && <button className="btn" onClick={() => setSending("sign")}><Icon name="edit" />Send For Signature</button>}
            <button className={`btn ${mainAction ? "" : "primary"}`} onClick={() => setMode("edit")}><Icon name="edit" />Edit</button>
            <ActionMenu label={`More ${doc_.singular} Actions`} items={[
              { label: "Duplicate", icon: <Icon name="copy" />, onSelect: goDuplicate },
              { label: "Link To…", icon: <Icon name="pin" />, onSelect: () => setLinking(true), title: "Choose the document this one was made from" },
              ...(doc.source_doc_id || doc.extras.source_number ? [{ label: "Remove Link", icon: <Icon name="close" />, onSelect: () => setLink(null) }] : []),
              { label: `Delete ${info.label}`, icon: <Icon name="trash" />, danger: true, onSelect: del },
            ]} />
            <ThemeToggle />
          </div>
        </div>
        <div className="dview-grid">
          <div className="dview-paper"><DocPreview {...previewProps} /></div>
          <aside className="dview-side">
            <section className="card">
              <div className="c-h"><span className="dot" /><h3>Summary</h3></div>
              {!gen && <div className="statrow">
                <div className="stat"><div className="k">Total</div><div className="v">{m2(t.total)}</div></div>
                {doc.doc_type === "invoice" && <>
                  <div className="stat"><div className="k">Paid</div><div className="v" style={{ color: "var(--sl-lime)" }}>{m2(t.amountPaid)}</div></div>
                  <div className="stat"><div className="k">Balance Due</div><div className="v" style={t.balanceDue > 0 && status === "Overdue" ? { color: "var(--sl-red)" } : undefined}>{m2(t.balanceDue)}</div></div>
                </>}
              </div>}
              <dl className="dview-facts">{facts.map(([k, v]) => <div key={k}><dt>{k}</dt><dd className="ell" title={typeof v === "string" ? v : undefined}>{v}</dd></div>)}</dl>
            </section>
            <RelatedDocs items={related} />
            {billed && billed.count > 0 && <InvoicedCard invoiced={billed.invoiced} total={t.total} full={billed.full} />}
            {doc.doc_type === "invoice" && (
              <section className="card" style={{ "--c": "var(--sl-lime)" } as React.CSSProperties}>
                <div className="c-h"><span className="dot" /><h3>Payments</h3><span className="meta">{doc.payments.length}</span></div>
                {doc.payments.length > 0
                  ? <div className="list">{doc.payments.map((p) => <div key={p.id} className="li"><span className="grow"><span className="t">{m2(p.amount)}</span> <span className="s">{fmtD(p.paid_on)} · {p.method ?? "Payment"}{p.reference ? ` · ${p.reference}` : ""}</span></span></div>)}</div>
                  : <p className="note" style={{ margin: 0 }}>No payments recorded yet.</p>}
                <div style={{ marginTop: 10 }}>
                  {payOpen ? <PaymentForm methods={lookups.methods} balance={t.balanceDue} onCancel={() => setPayOpen(false)}
                    onSave={async (p) => { const r = await save(undefined, { ...doc, payments: [...doc.payments, { id: newId(), ...p }] }); if (r) setPayOpen(false); }} />
                    : t.balanceDue > 0 && <button className="btn sm" onClick={() => setPayOpen(true)}><Icon name="plus" />Record Payment</button>}
                </div>
              </section>
            )}
            {gen && doc.settings.show_signatures && (
              <section className="card" style={{ "--c": "var(--sl-lime)" } as React.CSSProperties}>
                <div className="c-h"><span className="dot" /><h3>Signatures</h3><span className="meta">{isSigned ? "Signed" : "Not Signed Yet"}</span></div>
                <dl className="dview-facts" style={{ marginTop: 0 }}>
                  <div><dt>{org.company_name}</dt><dd className="ell">{sg.selah_name || org.signer_name || "—"}</dd></div>
                  <div><dt>{company?.name ?? "Client"}</dt><dd className="ell">{sg.client_name || "—"}</dd></div>
                  {isSigned && sg.signed_on && <div><dt>Signed On</dt><dd>{fmtD(sg.signed_on)}</dd></div>}
                </dl>
                {!isSigned && <div><button className="btn sm" disabled={!!busy} onClick={() => save("Signed", { ...doc, extras: { ...doc.extras, signatures: { ...sg, signed_on: sg.signed_on || today } } })}><Icon name="check" />Mark Signed</button></div>}
                <p className="note" style={{ margin: 0 }}>Print, sign, then mark it signed here. E-signature comes in a later phase.</p>
              </section>
            )}
            {esign && !esign.sendReady && <section className="card" style={{ "--c": "var(--sl-amber)" } as React.CSSProperties}>
              <div className="c-h"><span className="dot" /><h3>Email &amp; E-Sign Setup</h3></div>
              <p className="note" style={{ margin: 0 }}>To email documents and signing links from your address, allow the portal to send email as you (one time).</p>
              <div><a className="btn sm" href="/api/microsoft/connect"><Icon name="mail" />Allow Sending</a></div>
            </section>}
            {esign && <SigningPanel requests={esign.requests} />}
            {(gen || can.contract || can.invoice) && <section className="card">
              <div className="c-h"><span className="dot" /><h3>More</h3></div>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                {convertButtons(!!mainAction)}
                {gen && <button className="btn sm" onClick={() => setTplName(doc.title ?? "")}><Icon name="layers" />Save As Template</button>}
              </div>
              {tplName !== null && <TemplateNameForm initial={tplName} onCancel={() => setTplName(null)} onSave={saveAsTemplate} />}
            </section>}
          </aside>
        </div>
        {linkModal}{deleteModal}
        <PrintCopy {...previewProps} />
        {sending && <SendDialog kind={sending} doc={doc} totals={t} lookups={lookups} saved={esign?.saved ?? null} canSign={canSign} onClose={() => setSending(null)} />}
      </div>
    );
  }

  return (
    <div className={`dedit ${narrow ? "narrow" : ""}`} ref={rootRef}>
      <div className="dbar">
        <div className="grow">
          <button className="backlink" onClick={() => draft.requestClose(() => router.push(backHref))}>← Back To {doc_.plural}</button>
          <h1><span className={`typepill ${info.pill}`}>{info.label}</span>{doc.number ?? `New ${info.label}`}<span className={`pill ${STATUS_PILL[status] ?? "p-mute"}`}>{status}</span>{dirty && <span className="pill p-att">Unsaved</span>}</h1>
        </div>
        <div className="acts">
          {doc.id && <button className="btn ghost" onClick={cancelEditing} disabled={!!busy}>Cancel</button>}
          <button className="btn" onClick={print}><Icon name="download" />Print / PDF</button>
          <button className="btn" onClick={() => save()} disabled={!!busy}>{busy || "Save"}</button>
          {doc.id && <button className="btn" onClick={finishEditing} disabled={!!busy}><Icon name="eye" />{dirty ? "Save & View" : "Done Editing"}</button>}
          <button className="btn primary shimmer" onClick={() => save(info.primary.status)} disabled={!!busy}>{info.primary.label}</button>
          <ThemeToggle />
        </div>
      </div>
      {banner && <div className="banner"><Icon name="copy" /><span>{banner}</span></div>}

      <div className="ptabs tabs"><button className={`tab ${pane === 0 ? "on" : ""}`} onClick={() => setPane(0)}>Edit</button><button className={`tab ${pane === 1 ? "on" : ""}`} onClick={() => setPane(1)}>Preview</button></div>
      <div className="split" ref={splitRef} style={{ "--left": `${leftW}px` } as React.CSSProperties}>
        <div className={`pane form ${pane === 0 ? "show" : ""}`}>
          {/* ---------- Details ---------- */}
          <Card title="Details">
            <div className="form-grid">
              <F id="d-company" label={co.singular}><Picker id="d-company" value={doc.company_id} options={coOptions} allowEmpty={gen} emptyLabel={`— No ${co.singular} —`} placeholder={`Search ${co.plural}…`} onChange={(v) => setDoc((d) => applyCompany(d, v, lookups))} /></F>
              <F id="d-eng" label={eng.singular}><Picker id="d-eng" value={doc.engagement_id} options={engOptions} emptyLabel={`— ${co.singular} Account (No ${eng.singular}) —`} placeholder={`${co.singular} Account`} onChange={(v) => setDoc((d) => applyEngagement({ ...d, engagement_id: v }, v, lookups, library))} /></F>
              <F id="d-contact" label={doc.doc_type === "invoice" ? "Bill To / Attention" : `Client ${ct.singular}`}><Picker id="d-contact" value={doc.contact_id} options={ctOptions} placeholder={doc.company_id ? `Search ${ct.plural}…` : `Pick A ${co.singular} First`} onChange={(v) => set({ contact_id: v })} /></F>
              <F id="d-status" label="Status"><select id="d-status" className="sel" value={doc.status} onChange={(e) => set({ status: e.target.value })}>{statuses.map((s) => <option key={s}>{s}</option>)}</select></F>
              <F id="d-title" label="Title" full><input id="d-title" className="inp" value={val(doc.title)} placeholder="e.g. Dispatch & Operations Audit" onChange={(e) => set({ title: nul(e.target.value) })} /></F>
              <F id="d-issue" label={gen ? "Date" : doc.doc_type === "invoice" ? `${inv.singular} Date` : doc.doc_type === "contract" ? "Effective Date" : doc.doc_type === "proposal" ? `${term("proposal").singular} Date` : "Issued"}>
                <input id="d-issue" type="date" className="inp" value={doc.issue_date} onChange={(e) => { const v = e.target.value; setDoc((d) => ({ ...d, issue_date: v, due_date: d.doc_type === "invoice" ? dueDateFromTerms(v, d.terms) ?? d.due_date : d.due_date })); }} /></F>
              {doc.doc_type === "invoice" && <>
                <F id="d-terms" label="Terms"><select id="d-terms" className="sel" value={val(doc.terms)} onChange={(e) => { const v = e.target.value; setDoc((d) => ({ ...d, terms: v, due_date: dueDateFromTerms(d.issue_date, v) ?? d.due_date })); }}>{[...new Set([...lookups.terms, ...(doc.terms ? [doc.terms] : [])])].map((x) => <option key={x}>{x}</option>)}</select></F>
                <F id="d-due" label="Due Date"><input id="d-due" type="date" className="inp" value={val(doc.due_date)} onChange={(e) => set({ due_date: nul(e.target.value) })} /></F>
                <F id="d-po" label="Client PO"><input id="d-po" className="inp" value={val(doc.client_po)} onChange={(e) => set({ client_po: nul(e.target.value) })} /></F>
                <F id="d-period" label="Billing Period"><input id="d-period" className="inp" value={val(doc.extras.billing_period)} placeholder="e.g. November 2026" onChange={(e) => setX({ billing_period: e.target.value })} /></F>
              </>}
              {doc.doc_type === "proposal" && <>
                <F id="d-valid" label="Valid Until"><input id="d-valid" type="date" className="inp" value={val(doc.valid_until)} onChange={(e) => set({ valid_until: nul(e.target.value) })} /></F>
                <F id="d-dur" label="Estimated Duration"><input id="d-dur" className="inp" value={val(doc.extras.duration)} onChange={(e) => setX({ duration: e.target.value })} /></F>
              </>}
              {doc.doc_type === "contract" && <>
                <F id="d-term" label="Term"><input id="d-term" className="inp" value={val(doc.extras.term)} onChange={(e) => setX({ term: e.target.value })} /></F>
                <F id="d-fee" label="Fee Type"><select id="d-fee" className="sel" value={val(doc.extras.fee_type)} onChange={(e) => setX({ fee_type: e.target.value })}>{[...new Set([...FEE_TYPES, ...(doc.extras.fee_type ? [doc.extras.fee_type] : [])])].map((x) => <option key={x}>{x}</option>)}</select></F>
              </>}
              {doc.doc_type === "change_order" && <>
                <F id="d-respond" label="Respond By"><input id="d-respond" type="date" className="inp" value={val(doc.extras.respond_by)} onChange={(e) => setX({ respond_by: e.target.value })} /></F>
                <F id="d-po" label="Client PO"><input id="d-po" className="inp" value={val(doc.client_po)} onChange={(e) => set({ client_po: nul(e.target.value) })} /></F>
              </>}
              <F id="d-addr" label={gen ? "Recipient Address (Optional)" : "Billing Address"} full><textarea id="d-addr" className="inp" style={{ minHeight: 70 }} value={val(doc.bill_to_address)} onChange={(e) => set({ bill_to_address: nul(e.target.value) })} /></F>
            </div>
          </Card>

          {/* ---------- Summary ---------- */}
          <Card title={SUMMARY_LABEL[doc.doc_type]}>
            <div className="field-row"><label className="fl" id="d-summary-label" htmlFor="d-summary">{SUMMARY_LABEL[doc.doc_type]}</label>
              <RichText id="d-summary" value={doc.summary} onChange={(v) => set({ summary: v || null })} placeholder={gen ? "Write your document…" : "Describe the work in plain language…"} minHeight={gen ? 260 : undefined} /></div>
            {gen && <FieldChips target="d-summary" />}
            {doc.doc_type === "proposal" && scopeOptions.length > 0 && (
              <div className="field-row"><label className="fl" htmlFor="d-scope">Insert Scope From {svc.singular}</label>
                <Picker id="d-scope" value={null} options={scopeOptions} allowEmpty={false} placeholder={`Pick a ${svc.inSentence} to add its phases, deliverables and timeline…`} onChange={insertScope} />
                <span className="note" style={{ marginTop: 4 }}>Adds the phases and timeline to the Overview and fills Included / Not Included. Everything stays editable.</span></div>
            )}
            {doc.doc_type === "invoice" && (
              // TODO(AI Polish): call polishSummary() (Claude) to tidy the Services Provided text. Not built yet.
              <div><button className="btn sm ghost" onClick={() => toast("AI Polish Is Coming In A Later Phase")}>✨ Polish With AI <span className="mono" style={{ fontSize: 11, color: "var(--sl-faint)" }}>Later</span></button></div>
            )}
          </Card>

          {/* ---------- Line items ---------- */}
          {!gen && <>
          <Card title={doc.doc_type === "contract" ? "Fee Schedule" : "Line Items"} meta={m2(t.subtotal)}>
            {doc.sections.map((s, si) => {
              const lines = doc.lines.filter((l) => l.section_id === s.id);
              return (
                <div key={s.id} className="secblock">
                  <div className="sechead">
                    <div className="grow field-row"><label className="fl" htmlFor={`s-${s.id}`}>Section Title</label><input id={`s-${s.id}`} className="inp" value={s.title} onChange={(e) => setDoc((d) => ({ ...d, sections: d.sections.map((x) => (x.id === s.id ? { ...x, title: e.target.value } : x)) }))} /></div>
                    <button className="btn icon sm ghost" title="Move Section Up" aria-label="Move Section Up" disabled={si === 0} onClick={() => setDoc((d) => ({ ...d, sections: move(d.sections, si, -1) }))}>↑</button>
                    <button className="btn icon sm ghost" title="Move Section Down" aria-label="Move Section Down" disabled={si === doc.sections.length - 1} onClick={() => setDoc((d) => ({ ...d, sections: move(d.sections, si, 1) }))}>↓</button>
                    <button className="btn icon sm ghost danger" title="Delete Section And Its Items" aria-label="Delete Section" disabled={doc.sections.length === 1}
                      onClick={() => setDoc((d) => ({ ...d, sections: d.sections.filter((x) => x.id !== s.id), lines: d.lines.filter((l) => l.section_id !== s.id), discounts: d.discounts.map((x) => (x.scope === s.id ? { ...x, scope: "document" } : x)) }))}><Icon name="trash" /></button>
                  </div>
                  {lines.map((l) => {
                    const a = lineAmount(l); const idx = doc.lines.findIndex((x) => x.id === l.id);
                    return (
                      <div key={l.id} className="lrow">
                        <div className="c-desc field-row"><label className="fl" htmlFor={`l-d-${l.id}`}>Description</label><input id={`l-d-${l.id}`} className="inp" value={l.description} onChange={(e) => setLine(l.id, { description: e.target.value })} /></div>
                        <div className="c-detail field-row"><label className="fl" htmlFor={`l-x-${l.id}`}>Detail</label><input id={`l-x-${l.id}`} className="inp" value={val(l.detail)} placeholder="Optional gray line under the description" onChange={(e) => setLine(l.id, { detail: nul(e.target.value) })} /></div>
                        <div className="c-qty field-row"><label className="fl" htmlFor={`l-q-${l.id}`}>Qty</label><input id={`l-q-${l.id}`} className="inp" type="number" step="any" value={l.qty} onChange={(e) => setLine(l.id, { qty: e.target.value === "" ? 0 : Number(e.target.value) })} /></div>
                        <div className="c-unit field-row"><label className="fl" htmlFor={`l-u-${l.id}`}>Unit</label><select id={`l-u-${l.id}`} className="sel" value={val(l.unit)} onChange={(e) => setLine(l.id, { unit: e.target.value })}>{[...new Set([...lookups.units, ...(l.unit ? [l.unit] : [])])].map((u) => <option key={u}>{u}</option>)}</select></div>
                        <div className="c-rate field-row"><label className="fl" htmlFor={`l-r-${l.id}`}>Rate</label><NumberField id={`l-r-${l.id}`} value={l.rate} onChange={(raw) => setLine(l.id, { rate: raw === "" ? 0 : Number(raw) })} prefix="$" size="money" /></div>
                        <div className={`c-amt ${a < 0 ? "neg" : ""}`} title={a < 0 ? "Credit" : "Amount"}>{a < 0 ? `Credit ${m2(a)}` : m2(a)}</div>
                        <div className="c-tools">
                          <label className="check" style={{ minHeight: 32 }}><input type="checkbox" checked={l.is_reimbursable} onChange={(e) => setLine(l.id, { is_reimbursable: e.target.checked })} />Reimbursable {term("expense").singular}</label>
                          <span style={{ display: "flex", gap: 4 }}>
                            <button className="btn icon sm ghost" title="Move Up" aria-label="Move Item Up" onClick={() => setDoc((d) => ({ ...d, lines: move(d.lines, idx, -1) }))}>↑</button>
                            <button className="btn icon sm ghost" title="Move Down" aria-label="Move Item Down" onClick={() => setDoc((d) => ({ ...d, lines: move(d.lines, idx, 1) }))}>↓</button>
                            <button className="btn icon sm ghost danger" title="Remove Item" aria-label="Remove Item" onClick={() => setDoc((d) => ({ ...d, lines: d.lines.filter((x) => x.id !== l.id) }))}><Icon name="trash" /></button>
                          </span>
                        </div>
                      </div>
                    );
                  })}
                  <AddItem sectionId={s.id} options={svcOptions} onAdd={(v) => addItem(s.id, v === "__blank__" ? null : v)} />
                  <div className="sectot">Section Subtotal: {m2(t.sectionTotals[s.id] ?? 0)}</div>
                </div>
              );
            })}
            <div><button className="btn sm" onClick={() => setDoc((d) => ({ ...d, sections: [...d.sections, { id: newId(), title: "New Section", sort: d.sections.length }] }))}><Icon name="plus" />Section</button></div>
            <p className="note">Use a negative quantity or rate for a credit; it shows as a green Credit row.</p>
          </Card>

          </>}
          {/* ---------- Payment Options (savings share) ---------- */}
          {doc.extras.savings_share && (
            <Card title="Payment Options" meta={`${doc.extras.savings_share.recipe.share_pct}% × ${doc.extras.savings_share.recipe.share_months} Mo`} color="var(--sl-lime)">
              <PayOptionsEditor doc={doc} onChange={(b) => setX({ savings_share: b })} />
            </Card>
          )}
          {/* ---------- Options ---------- */}
          {doc.doc_type === "proposal" && (
            <Card title="Optional Add-Ons" meta={`${m2(t.optionsTotal)} Selected`} color="var(--sl-blue-soft)">
              {doc.options.map((o) => (
                <div key={o.id} className="trow" style={{ alignItems: "flex-end" }}>
                  <div className="swrow"><Switch on={o.included} label="Include This Add-On" onClick={() => setDoc((d) => ({ ...d, options: d.options.map((x) => (x.id === o.id ? { ...x, included: !x.included } : x)) }))} /></div>
                  <div className="grow field-row"><label className="fl" htmlFor={`o-d-${o.id}`}>Add-On</label><input id={`o-d-${o.id}`} className="inp" value={o.description} onChange={(e) => setDoc((d) => ({ ...d, options: d.options.map((x) => (x.id === o.id ? { ...x, description: e.target.value } : x)) }))} /></div>
                  <div className="field-row" style={{ width: 120 }}><label className="fl" htmlFor={`o-a-${o.id}`}>Amount</label><NumberField id={`o-a-${o.id}`} value={o.amount} onChange={(raw) => setDoc((d) => ({ ...d, options: d.options.map((x) => (x.id === o.id ? { ...x, amount: Number(raw) || 0 } : x)) }))} prefix="$" size="money" /></div>
                  <div className="field-row" style={{ flex: "1 1 100%" }}><label className="fl" htmlFor={`o-x-${o.id}`}>Detail</label><input id={`o-x-${o.id}`} className="inp" value={val(o.detail)} onChange={(e) => setDoc((d) => ({ ...d, options: d.options.map((x) => (x.id === o.id ? { ...x, detail: nul(e.target.value) } : x)) }))} /></div>
                  <button className="btn icon sm ghost danger" aria-label="Remove Add-On" title="Remove Add-On" onClick={() => setDoc((d) => ({ ...d, options: d.options.filter((x) => x.id !== o.id) }))}><Icon name="trash" /></button>
                </div>
              ))}
              <div><button className="btn sm" onClick={() => setDoc((d) => ({ ...d, options: [...d.options, { id: newId(), description: "", detail: null, amount: 0, included: false, sort: d.options.length }] }))}><Icon name="plus" />Add-On</button></div>
              <p className="note">Tip: click an add-on in the preview to switch it on or off.</p>
            </Card>
          )}

          {/* ---------- Discounts ---------- */}
          {!gen && <>
          <Card title="Discounts & Credits" meta={t.discountTotal ? `−${m2(t.discountTotal)}` : undefined} color="var(--sl-lime)">
            {doc.discounts.length === 0 && <p className="note">No discounts yet.</p>}
            {doc.discounts.map((x) => {
              const line = t.discountLines.find((dl) => dl.id === x.id);
              const up = (p: Partial<typeof x>) => setDoc((d) => ({ ...d, discounts: d.discounts.map((y) => (y.id === x.id ? { ...y, ...p } : y)) }));
              return (
                <div key={x.id} className="trow" style={{ alignItems: "flex-end" }}>
                  <div className="swrow"><Switch on={x.enabled} label="Apply This Discount" onClick={() => up({ enabled: !x.enabled })} /></div>
                  <div className="grow field-row"><label className="fl" htmlFor={`x-l-${x.id}`}>Label</label><input id={`x-l-${x.id}`} className="inp" value={x.label} onChange={(e) => up({ label: e.target.value })} /></div>
                  <div className="field-row" style={{ width: 130 }}><label className="fl" htmlFor={`x-k-${x.id}`}>Type</label><select id={`x-k-${x.id}`} className="sel" value={x.kind} onChange={(e) => up({ kind: e.target.value as "percent" | "amount" })}><option value="percent">Percent</option><option value="amount">Flat Amount</option></select></div>
                  <div className="field-row" style={{ width: 110 }}><label className="fl" htmlFor={`x-v-${x.id}`}>{x.kind === "percent" ? "Percent" : "Amount"}</label><NumberField id={`x-v-${x.id}`} min={0} value={x.value} onChange={(raw) => up({ value: Number(raw) || 0 })} prefix={x.kind === "percent" ? undefined : "$"} suffix={x.kind === "percent" ? "%" : undefined} size={x.kind === "percent" ? "pct" : "money"} /></div>
                  <div className="field-row" style={{ flex: "1 1 200px" }}><label className="fl" htmlFor={`x-s-${x.id}`}>Applies To</label><select id={`x-s-${x.id}`} className="sel" value={x.scope} onChange={(e) => up({ scope: e.target.value })}>{sectionOptions.map((o) => <option key={o.v} value={o.v}>{o.l}</option>)}</select></div>
                  <span className={`amt ${line?.amount ? "good" : ""}`} style={{ minHeight: 40, display: "flex", alignItems: "center" }}>{x.enabled ? `−${m2(line?.amount ?? 0)}` : "Off"}</span>
                  <button className="btn icon sm ghost danger" aria-label="Remove Discount" title="Remove Discount" onClick={() => setDoc((d) => ({ ...d, discounts: d.discounts.filter((y) => y.id !== x.id) }))}><Icon name="trash" /></button>
                </div>
              );
            })}
            <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
              <button className="btn sm" onClick={() => setDoc((d) => ({ ...d, discounts: [...d.discounts, { id: newId(), label: "Discount", kind: "percent", value: 10, scope: "document", enabled: true, sort: d.discounts.length }] }))}><Icon name="plus" />Add Discount</button>
              {t.savings > 0 && <span className="pill p-done">You Saved {m2(t.savings)}</span>}
            </div>
          </Card>

          </>}
          {/* ---------- Proposal inclusions + schedule ---------- */}
          {doc.doc_type === "proposal" && (
            <Card title="Included / Not Included" color="var(--sl-blue-soft)">
              <div className="form-grid">
                <F id="d-inc" label="Included (One Per Line)"><textarea id="d-inc" className="inp" value={(doc.extras.inclusions ?? []).join("\n")} onChange={(e) => setX({ inclusions: e.target.value.split("\n") })} /></F>
                <F id="d-exc" label="Not Included (One Per Line)"><textarea id="d-exc" className="inp" value={(doc.extras.exclusions ?? []).join("\n")} onChange={(e) => setX({ exclusions: e.target.value.split("\n") })} /></F>
              </div>
            </Card>
          )}
          {(doc.doc_type === "proposal" || doc.doc_type === "contract") && (
            <Card title="Payment Schedule" meta={<span className={`pcttot ${mil.complete ? "ok" : sch.length ? "bad" : ""}`}>{pctFmt(mil.pct)} Of Total</span>}>
              {sch.map((m, i) => (
                <div key={m.id} className="trow" style={{ alignItems: "flex-end" }}>
                  <div className="grow field-row"><label className="fl" htmlFor={`m-l-${m.id}`}>Milestone</label><input id={`m-l-${m.id}`} className="inp" value={m.label} onChange={(e) => setX({ schedule: sch.map((y) => (y.id === m.id ? { ...y, label: e.target.value } : y)) })} /></div>
                  <div className="field-row" style={{ width: 90 }}><label className="fl" htmlFor={`m-p-${m.id}`}>Percent</label><NumberField id={`m-p-${m.id}`} value={m.pct} onChange={(raw) => setX({ schedule: sch.map((y) => (y.id === m.id ? { ...y, pct: Number(raw) || 0 } : y)) })} suffix="%" size="pct" /></div>
                  <div className="field-row" style={{ width: 150 }}><label className="fl" htmlFor={`m-d-${m.id}`}>When</label><input id={`m-d-${m.id}`} className="inp" value={val(m.due)} placeholder="e.g. Week 2" onChange={(e) => setX({ schedule: sch.map((y) => (y.id === m.id ? { ...y, due: e.target.value } : y)) })} /></div>
                  <span className="amt" style={{ minHeight: 40, display: "flex", alignItems: "center" }}>{m2(mil.rows[i]?.amount)}</span>
                  <button className="btn icon sm ghost danger" aria-label="Remove Milestone" title="Remove Milestone" onClick={() => setX({ schedule: sch.filter((y) => y.id !== m.id) })}><Icon name="trash" /></button>
                </div>
              ))}
              <div><button className="btn sm" onClick={() => setX({ schedule: [...sch, { id: newId(), label: "Milestone", pct: Math.max(0, round2(100 - mil.pct)) }] })}><Icon name="plus" />Milestone</button></div>
            </Card>
          )}

          {/* ---------- Contract clauses ---------- */}
          {doc.doc_type === "proposal" && <Card title="Also The Agreement">
            <div className="swrow"><Switch on={!!doc.settings.as_agreement} label="Use As The Agreement" onClick={() => { const on = !doc.settings.as_agreement; setDoc((d) => ({ ...d, settings: { ...d.settings, as_agreement: on }, clauses: on && !d.clauses.length ? defaultClauses(library) : d.clauses })); }} /><span>Use As The Agreement (Adds {ctr.singular} Terms, One Signature)</span></div>
          </Card>}
          {(doc.doc_type === "contract" || gen || (doc.doc_type === "proposal" && doc.settings.as_agreement)) && <ClausesCard clauses={doc.clauses} library={library} onChange={(clauses) => set({ clauses })} Switch={Switch} general={gen} />}

          {/* ---------- Change order impact ---------- */}
          {doc.doc_type === "change_order" && (
            <Card title={`Reason, ${ctr.singular} & Schedule Impact`} color="var(--sl-blue-soft)">
              <div><div className="fl">Reason Tags</div><div className="chips">{CO_REASONS.map((r) => {
                const on = (doc.extras.reasons ?? []).includes(r);
                return <button key={r} type="button" className={`chip ${on ? "on" : ""}`} aria-pressed={on} onClick={() => setX({ reasons: on ? (doc.extras.reasons ?? []).filter((y) => y !== r) : [...(doc.extras.reasons ?? []), r] })}>{r}</button>;
              })}</div></div>
              <F id="d-reason" label="Reason For Change"><textarea id="d-reason" className="inp" value={val(doc.extras.reason_text)} onChange={(e) => setX({ reason_text: e.target.value })} /></F>
              <div className="form-grid">
                <F id="d-orig" label={`Original ${ctr.singular}`}><NumberField id="d-orig" value={doc.extras.contract?.original ?? 0} onChange={(raw) => setX({ contract: { ...(doc.extras.contract ?? { original: 0, prior_cos: 0, previously_billed: 0 }), original: Number(raw) || 0 } })} prefix="$" size="money" /></F>
                <F id="d-prior" label={`Prior ${cos.plural}`}><NumberField id="d-prior" value={doc.extras.contract?.prior_cos ?? 0} onChange={(raw) => setX({ contract: { ...(doc.extras.contract ?? { original: 0, prior_cos: 0, previously_billed: 0 }), prior_cos: Number(raw) || 0 } })} prefix="$" size="money" /></F>
                <F id="d-days" label="Schedule Impact (Days)"><input id="d-days" className="inp" type="number" value={doc.extras.schedule_days ?? 0} onChange={(e) => setX({ schedule_days: Number(e.target.value) || 0 })} /></F>
                <F id="d-schtext" label="Schedule Notes"><input id="d-schtext" className="inp" value={val(doc.extras.schedule_text)} onChange={(e) => setX({ schedule_text: e.target.value })} /></F>
                <F id="d-bill" label="Billing Impact" full><input id="d-bill" className="inp" value={val(doc.extras.billing_impact)} placeholder={`e.g. Added to the final ${inv.inSentence}`} onChange={(e) => setX({ billing_impact: e.target.value })} /></F>
              </div>
              <div className="statrow">
                <div className="stat"><div className="k">Net Change</div><div className="v">{m2(t.total)}</div></div>
                <div className="stat"><div className="k">New {ctr.singular} Total</div><div className="v">{m2((doc.extras.contract?.original ?? 0) + (doc.extras.contract?.prior_cos ?? 0) + t.total)}</div></div>
              </div>
              <div><button className="btn sm" onClick={fillFromEngagement}>Fill From {eng.singular}</button></div>
            </Card>
          )}

          {/* ---------- Invoice progress billing ---------- */}
          {doc.doc_type === "invoice" && (
            <Card title="Progress Billing" color="var(--sl-blue-soft)" meta={doc.settings.show_contract_summary ? `${pctFmt(cs.pctBilled)} Billed` : "Off"}>
              <div className="swrow"><Switch on={!!doc.settings.show_contract_summary} label={`Show ${ctr.singular} Summary`} onClick={() => setS({ show_contract_summary: !doc.settings.show_contract_summary })} /><span>Show {ctr.singular} Summary On {inv.singular}</span></div>
              {doc.settings.show_contract_summary && <>
                <div className="form-grid">
                  {(["original", "prior_cos", "previously_billed"] as const).map((k) => (
                    <F key={k} id={`cs-${k}`} label={k === "original" ? `Original ${ctr.singular}` : k === "prior_cos" ? `Approved ${cos.plural}` : "Previously Billed"}>
                      <NumberField id={`cs-${k}`} value={doc.extras.contract?.[k] ?? 0} onChange={(raw) => setX({ contract: { ...(doc.extras.contract ?? { original: 0, prior_cos: 0, previously_billed: 0 }), [k]: Number(raw) || 0 } })} prefix="$" size="money" />
                    </F>
                  ))}
                </div>
                <div className="mbar"><div className="progress"><i style={{ width: `${cs.pctBilled}%` }} /></div><span>{pctFmt(cs.pctBilled)} Billed · {m2(cs.remaining)} Left</span></div>
                <div><button className="btn sm" onClick={fillFromEngagement}>Fill From {eng.singular}</button></div>
              </>}
            </Card>
          )}

          {/* ---------- Signatures ---------- */}
          {doc.doc_type !== "invoice" && (
            <Card title="Signatures">
              {gen && <div className="swrow"><Switch on={!!doc.settings.show_signatures} label="Show Signature Block" onClick={() => setS({ show_signatures: !doc.settings.show_signatures })} /><span>Show Signature Block</span></div>}
              {(!gen || doc.settings.show_signatures) && <div className="form-grid">
                <F id="sg-cn" label="Client Signer"><input id="sg-cn" className="inp" value={val(doc.extras.signatures?.client_name)} onChange={(e) => setX({ signatures: { ...doc.extras.signatures, client_name: e.target.value } })} /></F>
                <F id="sg-ct" label="Client Signer Title"><input id="sg-ct" className="inp" value={val(doc.extras.signatures?.client_title)} onChange={(e) => setX({ signatures: { ...doc.extras.signatures, client_title: e.target.value } })} /></F>
                <F id="sg-sn" label="Selah Signer"><input id="sg-sn" className="inp" value={val(doc.extras.signatures?.selah_name)} onChange={(e) => setX({ signatures: { ...doc.extras.signatures, selah_name: e.target.value } })} /></F>
                <F id="sg-st" label="Selah Signer Title"><input id="sg-st" className="inp" value={val(doc.extras.signatures?.selah_title)} onChange={(e) => setX({ signatures: { ...doc.extras.signatures, selah_title: e.target.value } })} /></F>
                <F id="sg-on" label="Signed On"><input id="sg-on" type="date" className="inp" value={val(doc.extras.signatures?.signed_on)} onChange={(e) => setX({ signatures: { ...doc.extras.signatures, signed_on: e.target.value || undefined } })} /></F>
              </div>}
              {/* TODO(E-Sign): send for electronic signature. Not built yet. */}
            </Card>
          )}

          {/* ---------- Settings ---------- */}
          {!gen && <>
          <Card title="Settings" color="var(--sl-faint)">
            <div className="form-grid">
              <F id="st-tax" label="Tax Rate"><NumberField id="st-tax" min={0} value={doc.tax_rate} onChange={(raw) => set({ tax_rate: Number(raw) || 0 })} suffix="%" size="pct" /></F>
              {doc.doc_type === "invoice" && <F id="st-ret" label="Retainage"><NumberField id="st-ret" min={0} max={100} value={doc.retainage_pct} onChange={(raw) => set({ retainage_pct: Number(raw) || 0 })} suffix="%" size="pct" /></F>}
            </div>
            <div className="swrow"><Switch on={doc.settings.show_qur !== false} label="Show Qty, Unit And Rate" onClick={() => setS({ show_qur: doc.settings.show_qur === false })} /><span>Show Qty, Unit And Rate Columns</span></div>
            {doc.doc_type === "invoice" && <div className="swrow"><Switch on={doc.settings.show_pay_box !== false} label="Show Pay Online Box" onClick={() => setS({ show_pay_box: doc.settings.show_pay_box === false })} /><span>Show Pay Online Box</span></div>}
            {doc.doc_type === "invoice" && t.retainageAmount > 0 && <p className="note">Retainage held on this {inv.inSentence}: <b>{m2(t.retainageAmount)}</b></p>}
          </Card>

          {/* ---------- Notes ---------- */}
          <Card title={doc.doc_type === "change_order" ? "Terms" : "Notes"}>
            <div className="field-row"><label className="fl" id="d-notes-label" htmlFor="d-notes">{doc.doc_type === "change_order" ? "Terms" : "Notes"}</label>
              <RichText id="d-notes" value={doc.notes} onChange={(v) => set({ notes: v || null })} placeholder={`Shown on the ${doc_.inSentence}`} /></div>
          </Card>

          </>}
          {/* ---------- Letterhead ---------- */}
          <Card title="Letterhead" color="var(--sl-yellow)" meta={doc.settings.letterhead ? "This Document" : "Company Default"}>
            <F id="d-lh" label="Header Style">
              <select id="d-lh" className="sel" value={doc.settings.letterhead ?? ""} onChange={(e) => setS({ letterhead: (e.target.value || undefined) as Letterhead | undefined })}>
                <option value="">Company Default ({LETTERHEADS.find((l) => l.key === letterheadOf({ settings: {} }, org))?.label})</option>
                {LETTERHEADS.map((l) => <option key={l.key} value={l.key}>{l.label}</option>)}
              </select>
            </F>
            <p className="note">Change the default in Settings → Document Defaults.</p>
          </Card>

          {/* ---------- Related (where it came from, what was made from it) ---------- */}
          <RelatedDocs items={related} />
          {billed && billed.count > 0 && <InvoicedCard invoiced={billed.invoiced} total={t.total} full={billed.full} />}

          {/* ---------- Actions ---------- */}
          <Card title="Actions" color="var(--sl-yellow)">
            {doc.doc_type === "invoice" && <>
              <div className="statrow">
                <div className="stat"><div className="k">{inv.singular} Total</div><div className="v">{m2(t.total)}</div></div>
                <div className="stat"><div className="k">Paid</div><div className="v">{m2(t.amountPaid)}</div></div>
                <div className="stat"><div className="k">Balance Due</div><div className="v">{m2(t.balanceDue)}</div></div>
              </div>
              {doc.payments.length > 0 && <div className="list">{doc.payments.map((p) => (
                <div key={p.id} className="li"><span className="grow"><span className="t">{m2(p.amount)}</span> <span className="s">{p.paid_on} · {p.method ?? "Payment"}{p.reference ? ` · ${p.reference}` : ""}</span></span>
                  <button className="btn icon sm ghost danger" aria-label="Remove Payment" title="Remove Payment" onClick={() => save(undefined, { ...doc, payments: doc.payments.filter((x) => x.id !== p.id) })}><Icon name="trash" /></button></div>
              ))}</div>}
              {payOpen ? <PaymentForm methods={lookups.methods} balance={t.balanceDue} onCancel={() => setPayOpen(false)}
                onSave={async (p) => { const r = await save(undefined, { ...doc, payments: [...doc.payments, { id: newId(), ...p }] }); if (r) setPayOpen(false); }} />
                : <div><button className="btn sm" onClick={() => setPayOpen(true)}><Icon name="plus" />Record Payment</button></div>}
            </>}
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              {convertButtons(false)}
              <button className="btn sm" onClick={goDuplicate}><Icon name="copy" />Duplicate</button>
              {doc.id && <button className="btn sm" onClick={() => setLinking(true)} title="Choose the document this one was made from"><Icon name="pin" />Link To…</button>}
              {doc.id && (doc.source_doc_id || doc.extras.source_number) && <button className="btn sm ghost" onClick={() => setLink(null)}><Icon name="close" />Remove Link</button>}
              {gen && <button className="btn sm" onClick={() => setTplName(doc.title ?? "")}><Icon name="layers" />Save As Template</button>}
              {tplName !== null && <TemplateNameForm initial={tplName} onCancel={() => setTplName(null)} onSave={saveAsTemplate} />}
              <button className="btn sm" onClick={print}><Icon name="download" />Print / PDF</button>
              {/* TODO(Email Send / Stripe / QuickBooks): later phases. */}
              <button className="btn sm" onClick={() => openSend("email")}><Icon name="mail" />Email To Client</button>
              {canSign && <button className="btn sm" onClick={() => openSend("sign")}><Icon name="edit" />Send For Signature</button>}
              {doc.doc_type === "invoice" && <button className="btn sm ghost" onClick={() => toast("Online Pay Links Are Coming In A Later Phase")}>Pay Link <span className="mono" style={{ fontSize: 11, color: "var(--sl-faint)" }}>Later</span></button>}
            </div>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
              <button className="btn sm danger" onClick={del} disabled={!!busy}><Icon name="trash" />Delete {info.label}</button>
              {deleteModal}{linkModal}
            </div>
          </Card>
        </div>
        <div className="dragbar" onPointerDown={startDrag} title="Drag To Resize" role="separator" aria-orientation="vertical" />
        <div className={`pane prev ${pane === 1 ? "show" : ""}`}>
          <div className="prevtools"><span className="eyebrow">Live Preview</span><span className="note">{doc.doc_type === "proposal" && doc.options.length ? "Click an add-on to toggle it" : "Fits the pane width"}</span></div>
          <DocPreview {...previewProps} onToggleOption={(id) => setDoc((d) => ({ ...d, options: d.options.map((o) => (o.id === id ? { ...o, included: !o.included } : o)) }))} />
        </div>
      </div>
      <PrintCopy {...previewProps} />
      {sending && <SendDialog kind={sending} doc={doc} totals={t} lookups={lookups} saved={esign?.saved ?? null} canSign={canSign} onClose={() => setSending(null)} />}
    </div>
  );
}

const Card = ({ title, color, meta, children, id }: { title: string; color?: string; meta?: React.ReactNode; children: React.ReactNode; id?: string }) => (
  <section className="card" id={id} style={color ? ({ "--c": color } as React.CSSProperties) : undefined}>
    <div className="c-h"><span className="dot" /><h3 title={title}>{title}</h3>{meta != null && <span className="meta">{meta}</span>}</div>
    <div className="c-b" style={{ display: "flex", flexDirection: "column", gap: 12 }}>{children}</div>
  </section>
);
const F = ({ id, label, children, full }: { id: string; label: string; children: React.ReactNode; full?: boolean }) => (
  <div className={`field-row ${full ? "full" : ""}`}><label className="fl" htmlFor={id} id={`${id}-label`}>{label}</label>{children}</div>
);
const Switch = ({ on, onClick, label }: { on: boolean; onClick: () => void; label: string }) => (
  <button type="button" className={`switch ${on ? "on" : ""}`} role="switch" aria-checked={on} aria-label={label} title={label} onClick={onClick} />
);

function AddItem({ sectionId, options, onAdd }: { sectionId: string; options: { value: string; label: string; sub?: string; search?: string }[]; onAdd: (v: string) => void }) {
  const [open, setOpen] = useState(false);
  if (!open) return <div><button className="btn sm" onClick={() => setOpen(true)}><Icon name="plus" />Item</button></div>;
  return (
    <div className="field-row">
      <label className="fl" htmlFor={`add-${sectionId}`}>Add Item From {term("catalogService").plural} (Or Blank)</label>
      <div style={{ display: "flex", gap: 8 }}>
        <div style={{ flex: 1, minWidth: 0 }}><Picker id={`add-${sectionId}`} value={null} options={options} allowEmpty={false} placeholder={`Search ${term("catalogService").plural}…`} onChange={(v) => { if (v) onAdd(v); setOpen(false); }} /></div>
        <button className="btn sm ghost" onClick={() => setOpen(false)}>Cancel</button>
      </div>
    </div>
  );
}

function PaymentForm({ methods, balance, onSave, onCancel }: { methods: string[]; balance: number; onCancel: () => void; onSave: (p: { paid_on: string; amount: number; method: string | null; reference: string | null }) => void }) {
  const [p, setP] = useState({ paid_on: todayIso(), amount: Math.max(0, balance), method: methods[0] ?? "Check", reference: "" });
  return (
    <div className="trow" style={{ alignItems: "flex-end" }}>
      <div className="field-row" style={{ width: 150 }}><label className="fl" htmlFor="pay-date">Date</label><input id="pay-date" type="date" className="inp" value={p.paid_on} onChange={(e) => setP({ ...p, paid_on: e.target.value })} /></div>
      <div className="field-row" style={{ width: 130 }}><label className="fl" htmlFor="pay-amt">Amount</label><NumberField id="pay-amt" value={p.amount} onChange={(raw) => setP({ ...p, amount: Number(raw) || 0 })} prefix="$" size="money" /></div>
      <div className="field-row" style={{ width: 120 }}><label className="fl" htmlFor="pay-m">Method</label><select id="pay-m" className="sel" value={p.method} onChange={(e) => setP({ ...p, method: e.target.value })}>{methods.map((m) => <option key={m}>{m}</option>)}</select></div>
      <div className="grow field-row"><label className="fl" htmlFor="pay-ref">Reference</label><input id="pay-ref" className="inp" value={p.reference} placeholder="Check # or note" onChange={(e) => setP({ ...p, reference: e.target.value })} /></div>
      <button className="btn sm primary" disabled={p.amount <= 0} onClick={() => onSave({ ...p, reference: p.reference || null })}>Save Payment</button>
      <button className="btn sm ghost" onClick={onCancel}>Cancel</button>
    </div>
  );
}

function ClausesCard({ clauses, library, onChange, Switch, general = false }: { clauses: DocClause[]; library: LibraryClause[]; onChange: (c: DocClause[]) => void; Switch: (p: { on: boolean; onClick: () => void; label: string }) => React.ReactElement; general?: boolean }) {
  const [open, setOpen] = useState<string | null>(null);
  const [pick, setPick] = useState("");
  const unused = library.filter((l) => l.active && !clauses.some((c) => c.clause_id === l.id));
  const up = (id: string, p: Partial<DocClause>) => onChange(clauses.map((c) => (c.id === id ? { ...c, ...p } : c)));
  const mv = (i: number, dir: number) => { const j = i + dir; if (j < 0 || j >= clauses.length) return; const a = [...clauses]; [a[i], a[j]] = [a[j], a[i]]; onChange(a); };
  return (
    <section className="card" style={{ "--c": "var(--sl-blue-soft)" } as React.CSSProperties}>
      <div className="c-h"><span className="dot" /><h3>{general ? "Sections" : `${term("contract").singular} Clauses`}</h3><span className="meta">{clauses.filter((c) => c.included).length} On</span></div>
      <div className="c-b" style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        <p className="note">{general ? <>Numbered sections printed after the body. Turn them on or off, reorder, or reword them for just this document. Edits here don&apos;t change the template.</> : <>Each {term("contract").inSentence} gets its own copy, so edits here don&apos;t change the library. <span className="mono">{"{{client}}"}</span> and <span className="mono">{"{{selah}}"}</span> fill in automatically.</>}</p>
        {clauses.map((c, i) => (
          <div key={c.id} className="trow" style={{ flexDirection: "column", alignItems: "stretch", flexWrap: "nowrap" }}>
            <div style={{ display: "flex", gap: 8, alignItems: "center", minWidth: 0 }}>
              <Switch on={c.included} label="Include This Clause" onClick={() => up(c.id, { included: !c.included })} />
              <span className="mono" style={{ color: "var(--sl-faint)" }}>{c.included ? clauses.slice(0, i + 1).filter((x) => x.included).length : "–"}</span>
              <button className="ell" style={{ flex: 1, minWidth: 0, textAlign: "left", background: "none", border: 0, fontWeight: 600, padding: 0, color: c.included ? "var(--sl-text)" : "var(--sl-muted)", textDecoration: c.included ? "none" : "line-through" }} onClick={() => setOpen(open === c.id ? null : c.id)} title="Click To Edit">{c.title || "Untitled Clause"}</button>
              <button className="btn icon sm ghost" aria-label="Move Clause Up" title="Move Up" onClick={() => mv(i, -1)}>↑</button>
              <button className="btn icon sm ghost" aria-label="Move Clause Down" title="Move Down" onClick={() => mv(i, 1)}>↓</button>
              <button className="btn icon sm ghost" aria-label="Edit Clause" title="Edit" onClick={() => setOpen(open === c.id ? null : c.id)}><Icon name="edit" /></button>
            </div>
            {open === c.id && <div style={{ display: "flex", flexDirection: "column", gap: 8, marginTop: 8 }}>
              <div className="field-row"><label className="fl" htmlFor={`cl-t-${c.id}`}>Clause Title</label><input id={`cl-t-${c.id}`} className="inp" value={c.title} onChange={(e) => up(c.id, { title: e.target.value })} /></div>
              <div className="field-row"><label className="fl" id={`cl-b-${c.id}-label`} htmlFor={`cl-b-${c.id}`}>Clause Text</label><RichText id={`cl-b-${c.id}`} value={c.body} onChange={(v) => up(c.id, { body: v })} />{general && <FieldChips target={`cl-b-${c.id}`} />}</div>
              <div><button className="btn sm danger" onClick={() => onChange(clauses.filter((x) => x.id !== c.id))}><Icon name="trash" />Remove Clause</button></div>
            </div>}
          </div>
        ))}
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "flex-end" }}>
          {unused.length > 0 && <div className="field-row" style={{ flex: "1 1 220px" }}><label className="fl" htmlFor="cl-add">Add From Clause Library</label>
            <select id="cl-add" className="sel" value={pick} onChange={(e) => { const l = library.find((x) => x.id === e.target.value); if (l) onChange([...clauses, { id: newId(), clause_id: l.id, title: l.title, body: l.body, included: true, sort: clauses.length }]); setPick(""); }}>
              <option value="">Choose A Clause…</option>{unused.map((l) => <option key={l.id} value={l.id}>{l.title}</option>)}</select></div>}
          <button className="btn sm" onClick={() => { const id = newId(); onChange([...clauses, { id, clause_id: null, title: general ? "New Section" : "New Clause", body: "", included: true, sort: clauses.length }]); setOpen(id); }}><Icon name="plus" />Blank Clause</button>
        </div>
      </div>
    </section>
  );
}

/** Buttons that type a fill-in field (like {{client}}) into a rich text box at the cursor. */
export function FieldChips({ target }: { target: string }) {
  const insert = (token: string) => {
    const el = document.getElementById(target);
    if (!el) return;
    if (!el.contains(document.activeElement) && document.activeElement !== el) {
      el.focus();
      const sel = window.getSelection(); const r = document.createRange(); r.selectNodeContents(el); r.collapse(false); sel?.removeAllRanges(); sel?.addRange(r);
    }
    document.execCommand("insertText", false, token);
  };
  return (
    <div className="fieldchips" role="group" aria-label="Insert A Fill-In Field">
      <span className="note">Insert:</span>
      {FILL_FIELDS.map((f) => <button key={f.token} type="button" className="fchip" title={`Inserts ${f.token}`} onMouseDown={(e) => e.preventDefault()} onClick={() => insert(f.token)}>{f.label}</button>)}
    </div>
  );
}

function TemplateNameForm({ initial, onSave, onCancel }: { initial: string; onSave: (name: string) => void; onCancel: () => void }) {
  const [name, setName] = useState(initial);
  return (
    <form className="toolbar" style={{ margin: "8px 0 0", width: "100%" }} onSubmit={(e) => { e.preventDefault(); onSave(name); }}>
      <div className="grow field-row"><label className="fl" htmlFor="tpl-name">Template Name</label><input id="tpl-name" className="inp" autoFocus value={name} onChange={(e) => setName(e.target.value)} /></div>
      <button className="btn sm primary" type="submit">Save Template</button>
      <button className="btn sm ghost" type="button" onClick={onCancel}>Cancel</button>
    </form>
  );
}
