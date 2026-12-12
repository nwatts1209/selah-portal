"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Icon } from "@/components/ui/Icon";
import { Modal } from "@/components/ui/Modal";
import { Picker } from "@/components/ui/Picker";
import { DetailsButton } from "@/components/ui/DetailsPanel";
import { useToast } from "@/components/ui/Toast";
import { InkLayer, InkTools, type InkTool } from "@/components/ink/InkPad";
import { BillPages, type BillPage } from "@/components/research/BillPages";
import { saveRecord } from "@/lib/actions";
import { saveMarkup, type Markup } from "@/lib/researchActions";
import { BILL_TYPES, billType, guessBillType, nextCheck } from "@/lib/billChecks";
import { CALC_FOR } from "@/components/research/BillReview";
import { WriteBox } from "@/components/ink/WriteBox";
import { lassoLines, lastAmount, type Pt } from "@/lib/lasso";
import { addFound, asReview, readLines, totals, DECISIONS, type Found, type MarkNote, type Review } from "@/lib/billReview";
import { ReviewPanel, SeeModal, PageMarks, NotesPanel, NoteModal } from "@/components/research/BillReview";
import type { ReviewStatus } from "@/lib/researchActions";
import type { InkStroke } from "@/lib/ink";
import { money } from "@/lib/types";
import { term } from "@/lib/terms";
import "@/components/ink/ink.css";
import "@/components/studio/studio.css";
import "./research.css";

export type BenchBill = { id: string; name: string; mime: string | null; engagementId: string; engagement: string; company: string; marked: boolean; found: boolean; status: ReviewStatus };
export type BenchFinding = { id: string; title: string; annual: number | null; files: string[]; engagementId: string };
type Start = { title: string; amount: number | null; note: string; page: number | null };

const DOT = { found: "var(--sl-red)", marked: "var(--sl-amber)", none: "var(--sl-faint)" };
const PHONE = /\(?\d{3}\)?[\s.-]\d{3}[\s.-]\d{4}/;
let seq = 0;
const newId = () => `${Date.now().toString(36)}${(seq++).toString(36)}`;

/**
 * Research Bench (design/mockups/research-bench-v2.html): the client's bills on the left, the bill on paper in the middle,
 * and the Bill Review on the right. Lasso lines with the Pencil, confirm them in "Here's What I See", then Keep / Recommend
 * Removing / Not Used each one. Mark Up Only mode puts numbered notes on any document.
 */
export function ResearchBench({ bills, current, url, findings, categories, saved, missing, engagementId }: {
  bills: BenchBill[]; current: BenchBill | null; url: string | null; findings: BenchFinding[]; categories: string[];
  saved: Markup; missing: boolean; engagementId: string | null;
}) {
  const router = useRouter(); const toast = useToast();
  const fnd = term("finding"), eng = term("engagement");
  const [mode, setMode] = useState<"review" | "mark">("review");
  const [tool, setTool] = useState<InkTool>("lasso");
  const [pages, setPages] = useState<Record<string, InkStroke[]>>(saved.pages);
  const [order, setOrder] = useState<string[]>([]); // which page each new mark went on, for Undo
  const [checks, setChecks] = useState(saved.checks);
  const [type, setType] = useState(saved.bill_type ?? guessBillType(current?.name, current?.engagement));
  const [review, setReviewRaw] = useState<Review>(() => asReview(saved.review));
  const [status, setStatus] = useState<ReviewStatus>(saved.status ?? "not_started");
  const [text, setText] = useState<BillPage[]>([]);
  const [found, setFound] = useState<Found[] | null>(null);
  const [noteOpen, setNoteOpen] = useState<number | null>(null);
  const [make, setMake] = useState<Start | null>(null);
  const [state, setState] = useState<"saved" | "saving" | "off">(missing ? "off" : "saved");

  /** Every change to the review; with `undoText` the message offers Undo. */
  const setReview = (r: Review, undoText?: string) => {
    const before = review;
    setReviewRaw(r);
    if (status === "not_started" && r.items.length) setStatus("in_progress");
    if (undoText) toast(undoText, false, { label: "Undo", run: () => setReviewRaw(before) });
  };

  // Autosave a moment after the last change.
  const first = useRef(true);
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    if (!current || missing) return;
    setState("saving");
    const t = setTimeout(async () => {
      const r = await saveMarkup(current.id, { pages, checks, bill_type: type, review, status });
      if (!r.ok) { setState(r.missing ? "off" : "saved"); if (!r.missing) toast(r.error); return; }
      setState("saved");
    }, 1200);
    return () => clearTimeout(t);
  }, [pages, checks, type, review, status, current, missing, toast]);

  const setPage = (n: number) => (s: InkStroke[]) => {
    const k = String(n), before = pages[k]?.length ?? 0;
    setPages((p) => ({ ...p, [k]: s }));
    if (s.length > before) setOrder((o) => [...o, k]);
  };
  const dropLasso = () => setPages((p) => Object.fromEntries(Object.entries(p).map(([k, v]) => [k, v.filter((x) => x.t !== "lasso")])));
  const allStrokes = useMemo(() => Object.values(pages).flat().filter((x) => x.t !== "lasso"), [pages]);
  const undo = () => {
    const k = order[order.length - 1] ?? Object.keys(pages).reverse().find((x) => pages[x]?.length);
    if (!k) return;
    setOrder((o) => o.slice(0, -1));
    setPages((p) => ({ ...p, [k]: (p[k] ?? []).slice(0, -1) }));
  };

  const onLasso = (n: number) => (pts: Pt[]) => {
    const xs = pts.map((q) => q[0]), ys = pts.map((q) => q[1]);
    if (mode === "mark") {
      // A numbered note about the spot you circled.
      const m: MarkNote = { n: review.notes.reduce((a, x) => Math.max(a, x.n), 0) + 1, page: n, x: Math.min(985, Math.max(...xs) + 6), y: Math.min(...ys), text: "",
        loop: pts.filter((_, i) => i % 2 === 0 || i === pts.length - 1).map((q) => [Math.round(q[0]), Math.round(q[1])] as [number, number]) };
      setReview({ ...review, notes: [...review.notes, m] });
      setNoteOpen(m.n); dropLasso(); return;
    }
    const pg = text.find((p) => p.n === n);
    const lines = pg ? lassoLines(pts, pg.text) : [];
    const top = Math.min(...ys);
    // The phone-line heading just above the loop names the line, when the loop starts below it.
    const above = pg ? lassoLines([[0, 0], [1000, 0], [1000, top], [0, top]], pg.text) : [];
    const heading = [...above].reverse().find((l) => PHONE.test(l.text) && lastAmount(l.text) == null)?.text.replace(/\s+/g, " ") ?? "";
    let f = readLines(lines, n, newId, heading);
    if (!f.length) {
      // A photo, or nothing readable: one blank line to fill in by hand.
      f = [{ id: newId(), name: "", amount: null, qty: 1, kind: "feature", per: "line", details: [], line: "", src: `${n}:${Math.round(top)}`, page: n,
        x: Math.min(...xs), y: top, h: Math.max(...ys) - top, decision: null, on: true }];
    }
    setFound(f);
  };
  const addConfirmed = () => {
    if (!found) return;
    const r = addFound(review, found, newId);
    const added = r.items.reduce((s, i) => s + i.units.length, 0) - review.items.reduce((s, i) => s + i.units.length, 0);
    setReview(r, added ? `Added ${added} ${added === 1 ? "Line" : "Lines"}` : undefined);
    if (!added) toast("Those lines were already added.");
    setFound(null); dropLasso();
  };

  const bt = billType(type);
  const mine = findings.filter((f) => current && f.files.includes(current.id));
  const savings = mine.reduce((s, f) => s + (f.annual ?? 0), 0);
  const list = engagementId ? bills.filter((b) => b.engagementId === engagementId) : bills;
  const href = (id: string) => `/research?${engagementId ? `engagement=${engagementId}&` : ""}file=${id}`;
  const problems = bt.checks.filter((c) => checks[c.key] === "problem").length, done = bt.checks.filter((c) => checks[c.key]).length;
  const others = current ? bills.filter((b) => b.engagementId === current.engagementId).map((b) => ({ id: b.id, name: b.name, href: href(b.id), current: b.id === current.id,
    status: b.id === current.id ? status : b.status })) : [];
  const note = review.notes.find((m) => m.n === noteOpen) ?? null;
  const setNote = (n: number, p: Partial<MarkNote> | null) => setReview({ ...review, notes: p ? review.notes.map((m) => (m.n === n ? { ...m, ...p } : m)) : review.notes.filter((m) => m.n !== n) });

  const startFinding = () => {
    const t = totals(review);
    const out = review.items.flatMap((i) => i.units.filter((u) => u.decision === "remove" || u.decision === "unused")
      .map((u) => `${i.name}${u.line ? ` (${u.line})` : ""}: ${i.amount != null ? `$${i.amount.toFixed(2)}` : "—"} · ${DECISIONS[u.decision!].label}`));
    setMake({ title: `Cut Unneeded Charges On ${current?.name.replace(/\.[a-z0-9]+$/i, "") ?? "This Bill"}`, amount: t.removeMo || null, page: null,
      note: [`Today ${t.todayMo.toFixed(2)}/mo → After Changes ${t.newMo.toFixed(2)}/mo.`, ...out].join("\n") });
  };

  return (
    <div className="rb">
      <header className="rb-top">
        <Link href={current ? `/engagements/${current.engagementId}` : "/engagements"} className="btn icon rb-back" aria-label="Back">‹</Link>
        <div className="rb-title">
          <div className="st-eb" title={current ? `${current.company} · ${current.engagement}` : ""}>Research{current ? ` · ${current.company} · ${bt.label}` : ""}</div>
          <h1>Research Bench</h1>
        </div>
        <div className="segbtns" role="group" aria-label="Mode">
          <button type="button" className={mode === "review" ? "on" : ""} aria-pressed={mode === "review"} onClick={() => { setMode("review"); setTool("lasso"); }}>Bill Review</button>
          <button type="button" className={mode === "mark" ? "on" : ""} aria-pressed={mode === "mark"} onClick={() => { setMode("mark"); setTool("lasso"); }}>Mark Up Only</button>
        </div>
        <span className={`rb-save ${state}`} role="status">{state === "off" ? "Not Saved Yet" : state === "saving" ? "Saving…" : "Saved"}</span>
        {current && <Link className="btn" href={`/engagements/${current.engagementId}?tab=files`}><Icon name="upload" />Add Bill</Link>}
      </header>
      {missing && <p className="note rb-warn">Your review saves once the Research Bench database update is in. You can still read bills and make {fnd.inSentencePlural}.</p>}

      <div className={`rb-grid ${mode}`}>
        <section className="card rb-bills" aria-label="Bills To Read">
          <div className="st-eb">Bills To Read · {list.length}</div>
          {list.length ? (
            <ul>
              {list.map((b) => (
                <li key={b.id}>
                  <Link href={href(b.id)} prefetch className={b.id === current?.id ? "on" : ""} aria-current={b.id === current?.id ? "page" : undefined}>
                    <span className="dot" style={{ background: b.found ? DOT.found : b.marked ? DOT.marked : DOT.none }} title={b.found ? `Has A ${fnd.singular}` : b.marked ? "Marked Up" : "Not Read Yet"} />
                    <span className="t"><b title={b.name}>{b.name}</b><small title={`${b.company} · ${b.engagement}`}>{b.status === "done" ? "Review Done · " : b.status === "in_progress" ? "In Progress · " : ""}{b.company} · {b.engagement}</small></span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : <p className="note">No bills yet. Upload PDFs or photos of bills to an {eng.inSentence}&apos;s Files and they show up here.</p>}
          <div className="rb-key" aria-hidden><span><i style={{ background: DOT.found }} />{fnd.singular}</span><span><i style={{ background: DOT.marked }} />Marked</span><span><i style={{ background: DOT.none }} />Not Read</span></div>
        </section>

        <section className="rb-paper" aria-label="Bill">
          {current && url ? (
            <>
              <div className="rb-kind">
                <label className="fl" htmlFor="rb-type">Kind Of Bill</label>
                <select id="rb-type" className="sel" value={type} onChange={(e) => setType(e.target.value)}>
                  {BILL_TYPES.map((t) => <option key={t.key} value={t.key}>{t.label}{CALC_FOR[t.key] ? ` → ${CALC_FOR[t.key]}` : " → Bill Review"}</option>)}
                </select>
              </div>
              <InkTools tool={tool} setTool={setTool} tools={mode === "mark" ? ["lasso", "pen", "hi", "eraser", "hand"] : ["pen", "hi", "lasso", "eraser", "hand"]}
                labels={mode === "mark" ? { lasso: "Note" } : undefined} strokes={allStrokes} onUndo={undo}
                onClear={() => { if (confirm("Clear every Pencil mark on this bill? Your review and notes stay.")) { setPages({}); setOrder([]); } }} />
              <p className="note rb-hint">{mode === "mark" ? "Pick Note and circle a spot to write about it, or use Pen and Highlighter. Fingers scroll." : "Pick Lasso, then circle one line or many. Fingers scroll; the Pencil draws."}</p>
              <div className="rb-pages">
                <BillPages url={url} mime={current.mime} onPages={setText} overlay={(p) => (
                  <>
                    <InkLayer strokes={pages[String(p.n)] ?? []} onChange={setPage(p.n)} tool={tool} onLasso={onLasso(p.n)} fingerScroll
                      label={`Marks On Page ${p.n}`} className="rb-ink" />
                    <PageMarks page={p.n} ratio={p.ratio} review={review} onPin={setNoteOpen} />
                  </>
                )} />
              </div>
            </>
          ) : <div className="card rb-empty"><h2>Pick A Bill</h2><p className="note">{current ? "This file could not be opened." : "Bills you upload to an engagement show up on the left."}</p></div>}
        </section>

        <aside className="rb-side">
          {mode === "mark" ? <NotesPanel review={review} setReview={setReview} onOpen={setNoteOpen} /> : (
            <ReviewPanel review={review} setReview={setReview} billType={type} status={status} setStatus={setStatus} others={others} onMakeFinding={startFinding} toast={toast} />
          )}

          {mode === "review" && (
            <details className="card rb-checks">
              <summary className="rb-h"><span className="st-eb">Bill Checklist</span><span className="rb-n">{done}/{bt.checks.length}{problems ? ` · ${problems} Problem${problems === 1 ? "" : "s"}` : ""}</span></summary>
              <ul>
                {bt.checks.map((c) => { const s = checks[c.key];
                  return (
                    <li key={c.key}><button type="button" className={`rb-check ${s ?? ""}`} onClick={() => setChecks((x) => { const n = nextCheck(x[c.key]); const o = { ...x }; if (n) o[c.key] = n; else delete o[c.key]; return o; })}
                      aria-label={`${c.label}: ${s === "ok" ? "OK" : s === "problem" ? "Problem" : "Not Checked"}. Tap to change.`}>
                      <i aria-hidden /><span>{c.label}</span><em>{s === "ok" ? "OK" : s === "problem" ? "Problem" : "—"}</em></button></li>
                  ); })}
              </ul>
            </details>
          )}

          {mine.length > 0 && (
            <section className="card rb-total">
              <div className="rb-h"><span className="st-eb">{fnd.plural} From This Bill</span>
                <DetailsButton title={`${fnd.plural} From This Bill`} color="var(--sl-lime)" details={() => ({ number: money(savings) + "/Yr",
                  rows: mine.map((f) => ({ id: f.id, title: f.title, value: f.annual ? money(f.annual) + "/Yr" : "—", href: `/engagements/${f.engagementId}/findings/${f.id}` })) })} />
              </div>
              <div className="rb-big"><b>{money(savings)}</b><span>/ Yr</span></div>
              <p className="note">{mine.length} {mine.length === 1 ? fnd.inSentence : fnd.inSentencePlural}</p>
            </section>
          )}
        </aside>
      </div>

      {found && <SeeModal found={found} setFound={setFound} billType={type} setBillType={setType} onAdd={addConfirmed} onClose={() => { setFound(null); dropLasso(); }} />}
      {note && <NoteModal note={note} onChange={(t) => setNote(note.n, { text: t })} onClose={() => setNoteOpen(null)}
        onDelete={() => { const n = note.n; setNoteOpen(null); setNote(n, null); }} />}
      {make && current && <MakeFinding bill={current} start={make} categories={categories} guess={bt.label} onClose={() => setMake(null)}
        onSaved={() => { setMake(null); router.refresh(); }} />}
    </div>
  );
}

/** Turns the lassoed charge into a finding (hidden from the client, with this bill as proof). */
function MakeFinding({ bill, start, categories, guess, onClose, onSaved }: {
  bill: BenchBill; start: Start; categories: string[]; guess: string; onClose: () => void; onSaved: () => void;
}) {
  const toast = useToast(); const fnd = term("finding");
  const [title, setTitle] = useState(start.title.slice(0, 120));
  const [cat, setCat] = useState<string | null>(categories.find((c) => c.toLowerCase().includes(guess.split(" ")[0].toLowerCase())) ?? null);
  const [amt, setAmt] = useState(start.amount != null ? start.amount.toFixed(2) : "");
  const [per, setPer] = useState<"Month" | "Year">("Month");
  const [note, setNote] = useState(start.note);
  const [busy, setBusy] = useState(false);
  const yearly = amt ? Math.round(Number(amt.replace(/[$,]/g, "")) * (per === "Month" ? 12 : 1)) : null;
  async function save() {
    setBusy(true);
    const r = await saveRecord("findings", null, { engagement_id: bill.engagementId, title: title.trim(), category: cat, annual_impact: yearly && !isNaN(yearly) ? yearly : null,
      status: "Identified", priority: "Medium", client_visible: false, proof_file_ids: [bill.id],
      internal_note: [`From ${bill.name}${start.page ? `, page ${start.page}` : ""}.`, note.trim()].filter(Boolean).join("\n") });
    setBusy(false);
    if (!r.ok) { toast(r.error); return; }
    toast(`${fnd.singular} Made · Hidden From Client`);
    onSaved();
  }
  return (
    <Modal title={`Make ${fnd.singular}`} onClose={onClose} initialFocus="#mf-title" autoDraft={false}
      footer={<><span className="spacer" /><button type="button" className="btn" onClick={onClose}>Cancel</button>
        <button type="button" className="btn primary" disabled={busy || !title.trim()} onClick={save}><Icon name="check" />{busy ? "Saving…" : `Save ${fnd.singular}`}</button></>}>
      <div className="rb-make">
        <div className="field-row"><label className="fl" htmlFor="mf-title">{fnd.singular}</label><input id="mf-title" className="inp" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="What is wrong, in a few words" /></div>
        <div className="field-row"><label className="fl" htmlFor="mf-cat">Category</label><Picker id="mf-cat" value={cat} options={categories.map((c) => ({ value: c, label: c }))} onChange={setCat} /></div>
        <div className="rb-amtrow">
          <div className="field-row"><label className="fl" htmlFor="mf-amt">Could Save</label><input id="mf-amt" className="inp" inputMode="decimal" value={amt} onChange={(e) => setAmt(e.target.value)} placeholder="0.00" /></div>
          <div className="segbtns" role="group" aria-label="Per">{(["Month", "Year"] as const).map((p) => <button key={p} type="button" className={per === p ? "on" : ""} aria-pressed={per === p} onClick={() => setPer(p)}>Per {p}</button>)}</div>
        </div>
        {yearly ? <p className="note">{money(yearly)} a year. Change it if only part of this charge is extra.</p> : null}
        <div className="field-row"><label className="fl" htmlFor="mf-note">Internal Note</label><WriteBox id="mf-note" label="Internal Note" value={note} onChange={setNote} placeholder="" /></div>
        <p className="note">Saved hidden from the client, with this bill attached as proof. Share it from the {fnd.singular} page when it is ready.</p>
      </div>
    </Modal>
  );
}
