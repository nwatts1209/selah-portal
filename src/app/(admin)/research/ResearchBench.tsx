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
import { WriteBox } from "@/components/ink/WriteBox";
import { lassoText, lastAmount, type Pt } from "@/lib/lasso";
import type { InkStroke } from "@/lib/ink";
import { money } from "@/lib/types";
import { term } from "@/lib/terms";
import "@/components/ink/ink.css";
import "@/components/studio/studio.css";
import "./research.css";

export type BenchBill = { id: string; name: string; mime: string | null; engagementId: string; engagement: string; company: string; marked: boolean; found: boolean };
export type BenchFinding = { id: string; title: string; annual: number | null; files: string[]; engagementId: string };
type Lassoed = { page: number; text: string; amount: number | null };

const DOT = { found: "var(--sl-red)", marked: "var(--sl-amber)", none: "var(--sl-faint)" };

/** Research Bench: the client's bills on the left, the bill on paper in the middle (mark it up with the Pencil), and what you found on the right. */
export function ResearchBench({ bills, current, url, findings, categories, saved, missing, engagementId }: {
  bills: BenchBill[]; current: BenchBill | null; url: string | null; findings: BenchFinding[]; categories: string[];
  saved: Markup; missing: boolean; engagementId: string | null;
}) {
  const router = useRouter(); const toast = useToast();
  const fnd = term("finding"), eng = term("engagement");
  const [tool, setTool] = useState<InkTool>("pen");
  const [pages, setPages] = useState<Record<string, InkStroke[]>>(saved.pages);
  const [order, setOrder] = useState<string[]>([]); // which page each new mark went on, for Undo
  const [checks, setChecks] = useState(saved.checks);
  const [type, setType] = useState(saved.bill_type ?? guessBillType(current?.name, current?.engagement));
  const [text, setText] = useState<BillPage[]>([]);
  const [lasso, setLasso] = useState<Lassoed | null>(null);
  const [make, setMake] = useState(false);
  const [state, setState] = useState<"saved" | "saving" | "off">(missing ? "off" : "saved");

  // Autosave a moment after the last change.
  const first = useRef(true);
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    if (!current || missing) return;
    setState("saving");
    const t = setTimeout(async () => {
      const r = await saveMarkup(current.id, { pages, checks, bill_type: type });
      if (!r.ok) { setState(r.missing ? "off" : "saved"); if (!r.missing) toast(r.error); return; }
      setState("saved");
    }, 1200);
    return () => clearTimeout(t);
  }, [pages, checks, type, current, missing, toast]);

  const setPage = (n: number) => (s: InkStroke[]) => {
    const k = String(n), before = pages[k]?.length ?? 0;
    setPages((p) => ({ ...p, [k]: s }));
    if (s.length > before) setOrder((o) => [...o, k]);
  };
  const allStrokes = useMemo(() => Object.values(pages).flat(), [pages]);
  const undo = () => {
    const k = order[order.length - 1] ?? Object.keys(pages).reverse().find((x) => pages[x]?.length);
    if (!k) return;
    setOrder((o) => o.slice(0, -1));
    setPages((p) => ({ ...p, [k]: (p[k] ?? []).slice(0, -1) }));
  };
  const onLasso = (n: number) => (pts: Pt[]) => {
    const pg = text.find((p) => p.n === n);
    const t = pg ? lassoText(pts, pg.text) : "";
    setLasso({ page: n, text: t, amount: lastAmount(t) });
  };

  const bt = billType(type);
  const mine = findings.filter((f) => current && f.files.includes(current.id));
  const savings = mine.reduce((s, f) => s + (f.annual ?? 0), 0);
  const list = engagementId ? bills.filter((b) => b.engagementId === engagementId) : bills;
  const href = (id: string) => `/research?${engagementId ? `engagement=${engagementId}&` : ""}file=${id}`;
  const problems = bt.checks.filter((c) => checks[c.key] === "problem").length, done = bt.checks.filter((c) => checks[c.key]).length;

  return (
    <div className="rb">
      <header className="rb-top">
        <Link href={current ? `/engagements/${current.engagementId}` : "/engagements"} className="btn icon rb-back" aria-label="Back">‹</Link>
        <div className="rb-title">
          <div className="st-eb" title={current ? `${current.company} · ${current.engagement}` : ""}>Research{current ? ` · ${current.company} · ${bt.label}` : ""}</div>
          <h1>Research Bench</h1>
        </div>
        <span className={`rb-save ${state}`} role="status">{state === "off" ? "Marks Not Saved Yet" : state === "saving" ? "Saving…" : "Pencil Ready · Saved"}</span>
        {current && <Link className="btn" href={`/engagements/${current.engagementId}?tab=files`}><Icon name="upload" />Add Bill</Link>}
      </header>
      {missing && <p className="note rb-warn">Pencil marks and the checklist save once the Research Bench database update is in. You can still read bills and make {fnd.inSentencePlural}.</p>}

      <div className="rb-grid">
        <section className="card rb-bills" aria-label="Bills To Read">
          <div className="st-eb">Bills To Read · {list.length}</div>
          {list.length ? (
            <ul>
              {list.map((b) => (
                <li key={b.id}>
                  <Link href={href(b.id)} prefetch className={b.id === current?.id ? "on" : ""} aria-current={b.id === current?.id ? "page" : undefined}>
                    <span className="dot" style={{ background: b.found ? DOT.found : b.marked ? DOT.marked : DOT.none }} title={b.found ? `Has A ${fnd.singular}` : b.marked ? "Marked Up" : "Not Read Yet"} />
                    <span className="t"><b title={b.name}>{b.name}</b><small title={`${b.company} · ${b.engagement}`}>{b.company} · {b.engagement}</small></span>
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
              <InkTools tool={tool} setTool={setTool} tools={["pen", "hi", "lasso", "eraser", "hand"]} strokes={allStrokes} onUndo={undo}
                onClear={() => { if (confirm("Clear every mark on this bill?")) { setPages({}); setOrder([]); setLasso(null); } }} />
              <p className="note rb-hint">Circle anything with the Pencil. Lasso it to make a {fnd.singular}. Fingers scroll.</p>
              <div className="rb-pages">
                <BillPages url={url} mime={current.mime} onPages={setText} overlay={(p) => (
                  <InkLayer strokes={pages[String(p.n)] ?? []} onChange={setPage(p.n)} tool={tool} onLasso={onLasso(p.n)} fingerScroll
                    label={`Marks On Page ${p.n}`} className="rb-ink" />
                )} />
              </div>
            </>
          ) : <div className="card rb-empty"><h2>Pick A Bill</h2><p className="note">{current ? "This file could not be opened." : "Bills you upload to an engagement show up on the left."}</p></div>}
        </section>

        <aside className="rb-side">
          <section className="card rb-lasso" aria-live="polite">
            <div className="rb-h"><span className="st-eb">Lassoed</span>{lasso && <span className="st-pill" style={{ "--c": "var(--sl-amber)" } as React.CSSProperties}>Not Yet A {fnd.singular}</span>}</div>
            {lasso ? (
              <>
                <p className="rb-quote">{lasso.text || `An area on page ${lasso.page}`}</p>
                {lasso.amount != null && <div className="rb-amt">${lasso.amount.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</div>}
                <button type="button" className="btn primary" disabled={!current} onClick={() => setMake(true)}><Icon name="plus" />Make {fnd.singular}</button>
              </>
            ) : <p className="note">Pick Lasso and draw a loop around a charge.</p>}
          </section>

          <section className="card rb-checks" aria-label="Bill Checklist">
            <div className="rb-h"><span className="st-eb">Bill Checklist</span><span className="rb-n">{done}/{bt.checks.length}{problems ? ` · ${problems} Problem${problems === 1 ? "" : "s"}` : ""}</span></div>
            <label className="sr-only" htmlFor="rb-type">Kind Of Bill</label>
            <select id="rb-type" className="sel" value={type} onChange={(e) => setType(e.target.value)}>
              {BILL_TYPES.map((t) => <option key={t.key} value={t.key}>{t.label}</option>)}
            </select>
            <ul>
              {bt.checks.map((c) => { const s = checks[c.key];
                return (
                  <li key={c.key}><button type="button" className={`rb-check ${s ?? ""}`} onClick={() => setChecks((x) => { const n = nextCheck(x[c.key]); const o = { ...x }; if (n) o[c.key] = n; else delete o[c.key]; return o; })}
                    aria-label={`${c.label}: ${s === "ok" ? "OK" : s === "problem" ? "Problem" : "Not Checked"}. Tap to change.`}>
                    <i aria-hidden /><span>{c.label}</span><em>{s === "ok" ? "OK" : s === "problem" ? "Problem" : "—"}</em></button></li>
                ); })}
            </ul>
          </section>

          <section className="card rb-total">
            <div className="rb-h"><span className="st-eb">Possible Savings</span>
              {mine.length > 0 && <DetailsButton title={`${fnd.plural} From This Bill`} color="var(--sl-lime)" details={() => ({ number: money(savings) + "/Yr",
                rows: mine.map((f) => ({ id: f.id, title: f.title, value: f.annual ? money(f.annual) + "/Yr" : "—", href: `/engagements/${f.engagementId}/findings/${f.id}` })) })} />}
            </div>
            <div className="rb-big"><b>{money(savings)}</b><span>/ Yr</span></div>
            <p className="note">From this one bill · {mine.length} {mine.length === 1 ? fnd.inSentence : fnd.inSentencePlural}</p>
          </section>
        </aside>
      </div>

      {make && current && lasso && <MakeFinding bill={current} lasso={lasso} categories={categories} guess={bt.label} onClose={() => setMake(false)}
        onSaved={() => { setMake(false); setLasso(null); setPages((p) => Object.fromEntries(Object.entries(p).map(([k, v]) => [k, v.filter((s) => s.t !== "lasso")]))); router.refresh(); }} />}
    </div>
  );
}

/** Turns the lassoed charge into a finding (hidden from the client, with this bill as proof). */
function MakeFinding({ bill, lasso, categories, guess, onClose, onSaved }: {
  bill: BenchBill; lasso: Lassoed; categories: string[]; guess: string; onClose: () => void; onSaved: () => void;
}) {
  const toast = useToast(); const fnd = term("finding");
  const line = lasso.text.split("\n")[0]?.replace(/\$\s?[\d,]+(\.\d{1,2})?/g, "").replace(/[·\s]+$/, "").trim();
  const [title, setTitle] = useState(line ? line.slice(0, 120) : "");
  const [cat, setCat] = useState<string | null>(categories.find((c) => c.toLowerCase().includes(guess.split(" ")[0].toLowerCase())) ?? null);
  const [amt, setAmt] = useState(lasso.amount != null ? String(lasso.amount) : "");
  const [per, setPer] = useState<"Month" | "Year">("Month");
  const [note, setNote] = useState(lasso.text);
  const [busy, setBusy] = useState(false);
  const yearly = amt ? Math.round(Number(amt.replace(/[$,]/g, "")) * (per === "Month" ? 12 : 1)) : null;
  async function save() {
    setBusy(true);
    const r = await saveRecord("findings", null, { engagement_id: bill.engagementId, title: title.trim(), category: cat, annual_impact: yearly && !isNaN(yearly) ? yearly : null,
      status: "Identified", priority: "Medium", client_visible: false, proof_file_ids: [bill.id],
      internal_note: [`From ${bill.name}, page ${lasso.page}.`, note.trim()].filter(Boolean).join("\n") });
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
