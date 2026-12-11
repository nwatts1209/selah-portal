"use client";
/**
 * Report Builder (iPad Phase 3, design/mockups/ipad/Report.dc.html). Every layout.
 * Sections (move, hide) · a live page preview · Show As Client · Ready Check · what stays hidden · the Release Plan · Publish.
 * The sections come from the engagement's findings (src/lib/report.ts); only the Summary and Next Steps are typed here.
 * Publishing shows the Summary and Next Steps in the client's portal; findings follow their own sharing and the Release Gate.
 */
import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { SplitList, useWide } from "@/components/ui/SplitList";
import { Icon } from "@/components/ui/Icon";
import { useToast } from "@/components/ui/Toast";
import { saveRecord } from "@/lib/actions";
import { company } from "@/lib/company";
import { ALL_OPEN, clampPayments, releaseLevel } from "@/lib/release";
import { buildSections, hiddenCounts, moveSection, readyChecks, sectionOpen, sharedWithClient, type ReportSection } from "@/lib/report";
import type { MbDoc } from "@/lib/moneyBoard";
import { fmtDate, money, type Engagement, type EngagementReport, type Finding } from "@/lib/types";
import { term } from "@/lib/terms";
import "./report.css";

export function ReportBuilder({ engagement: e, findings, companyName, invoice, start }: {
  engagement: Engagement; findings: Finding[]; companyName: string; invoice: MbDoc | null; start: string | null;
}) {
  const router = useRouter(); const toast = useToast(); const wide = useWide();
  const fnd = term("finding"), eng = term("engagement");
  const live = e.report !== undefined; // the Report Builder fields exist (migration applied)
  const [report, setReport] = useState<EngagementReport>(e.report ?? {});
  const [asClient, setAsClient] = useState(false);
  const [busy, setBusy] = useState(false);
  const rule = e.release_rule ?? "now", payments = clampPayments(e.release_payments);
  const level = releaseLevel({ rule, payments, releasedAt: e.released_at, invoice });
  const sections = useMemo(() => buildSections(findings, report, { asClient, rule, payments }), [findings, report, asClient, rule, payments]);
  const all = useMemo(() => buildSections(findings, report, { asClient: false, rule, payments }), [findings, report, rule, payments]);
  const [sel, setSel] = useState<string>(start && all.some((s) => s.key === start) ? start : "summary");
  const cur = sections.find((s) => s.key === sel) ?? sections[0];
  const checks = readyChecks(findings, report);
  const okCount = checks.filter((c) => c.ok).length;
  const hid = hiddenCounts(findings);
  const published = e.report_published_at ?? null;

  async function saveReport(next: EngagementReport, done?: string) {
    setReport(next);
    if (!live) return;
    setBusy(true); const r = await saveRecord("engagements", e.id, { report: next }); setBusy(false);
    if (!r.ok) return toast(r.error, true);
    if (done) toast(done);
    router.refresh();
  }
  async function publish(on: boolean) {
    if (on && okCount < checks.length && !window.confirm(`${checks.length - okCount} Ready Check ${checks.length - okCount === 1 ? "item isn't" : "items aren't"} done. Publish anyway?`)) return;
    setBusy(true); const r = await saveRecord("engagements", e.id, { report_published_at: on ? new Date().toISOString() : null }); setBusy(false);
    if (!r.ok) return toast(r.error, true);
    toast(on ? "Published To Client" : "Taken Back From Client"); router.refresh();
  }
  const keys = all.map((s) => s.key);
  const move = (k: string, d: -1 | 1) => saveReport({ ...report, order: moveSection(keys, k, d) });
  const toggleHidden = (k: string) => { const h = new Set(report.hidden ?? []); if (h.has(k)) h.delete(k); else h.add(k); saveReport({ ...report, hidden: [...h] }, h.has(k) ? "Hidden From Client" : "Shown To Client"); };

  const stepText = (s: ReportSection) => s.step === 0 ? "Open" : rule === "plan" ? `Payment ${s.step}` : "When Paid";
  const list = (
    <section className="card rb-secs" aria-label="Sections">
      <div className="st-eb">Sections</div>
      <ol>
        {(asClient ? sections : all).map((s, i) => { const open = sectionOpen(s, level);
          return <li key={s.key} className={`${cur?.key === s.key ? "on" : ""} ${s.hidden ? "hid" : ""}`}>
            <button type="button" className="pick" aria-current={cur?.key === s.key || undefined} onClick={() => { setSel(s.key); if (!wide) requestAnimationFrame(() => document.getElementById("rb-page")?.scrollIntoView({ behavior: "smooth", block: "start" })); }}>
              <span className="n">{i + 1}</span><span className="t">{s.name}</span>
              <span className={`lk ${open ? "on" : ""}`} title={open ? "Open To Client" : `Opens With ${stepText(s)}`} aria-label={open ? "Open" : "Locked"}>{s.hidden ? "—" : open ? "●" : "🔒"}</span>
            </button>
            {!asClient && <span className="tools">
              <button type="button" className="btn icon sm" aria-label={`Move ${s.name} Up`} disabled={busy || i === 0} onClick={() => move(s.key, -1)}>↑</button>
              <button type="button" className="btn icon sm" aria-label={`Move ${s.name} Down`} disabled={busy || i === all.length - 1} onClick={() => move(s.key, 1)}>↓</button>
              <button type="button" className="btn icon sm" aria-label={s.hidden ? `Show ${s.name} To Client` : `Hide ${s.name} From Client`} title={s.hidden ? "Hidden From Client" : "Shown To Client"} disabled={busy} onClick={() => toggleHidden(s.key)}><Icon name={s.hidden ? "hide" : "eye"} size={15} /></button>
            </span>}
          </li>; })}
      </ol>
    </section>
  );

  const textBox = (k: "summary" | "next_steps", label: string, hint: string) => asClient
    ? (report[k]?.trim() ? <div className="rb-prose">{report[k]}</div> : <p className="rb-empty">Nothing written yet.</p>)
    : <textarea className="inp rb-edit" aria-label={label} rows={9} defaultValue={report[k] ?? ""} key={`${k}-${asClient}`} placeholder={hint} disabled={!live}
        onBlur={(ev) => { const v = ev.target.value.trim(); if (v !== (report[k] ?? "").trim()) saveReport({ ...report, [k]: v || null }, "Saved"); }} />;

  const findingRow = (f: Finding) => {
    const locked = asClient && !sectionOpen({ step: rule === "now" ? 0 : rule === "paid" ? 1 : Math.min(Math.max(1, f.release_step ?? 1), payments) }, level);
    if (locked) return <div key={f.id} className="rb-f locked"><b>🔒 {f.category?.trim() || fnd.singular}</b><i /><i /><small>Opens After {rule === "plan" ? `Payment ${Math.min(f.release_step ?? 1, payments)}` : "Payment"}</small></div>;
    return <div key={f.id} className="rb-f">
      <div className="h"><b>{f.title}</b>{Number(f.annual_impact) > 0 && <span className="amt">{money(Number(f.annual_impact))}/Yr</span>}</div>
      {!asClient && f.description?.trim() && <p className="int"><small>What We Found · Internal</small>{f.description}</p>}
      {f.recommendation?.trim() ? <p>{f.recommendation}</p> : !asClient && <p className="rb-empty">No recommendation written yet.</p>}
      {!asClient && <div className="tags">{!sharedWithClient(f) && <span className="pill p-att">Only You See This</span>}<Link href={`/engagements/${e.id}/findings/${f.id}`} className="note">Open {fnd.singular} ›</Link></div>}
    </div>;
  };

  const maxAmt = Math.max(1, ...(cur?.findings ?? []).map((f) => Number(f.annual_impact ?? 0)));
  const body = !cur ? null : cur.kind === "summary" ? textBox("summary", "Summary", `What you looked at, what you found, and the one thing ${companyName || "they"} should do first.`)
    : cur.kind === "next" ? textBox("next_steps", "Next Steps", "Who does what, and by when.")
    : cur.kind === "scorecard" ? <>
        <div className="rb-total"><div><small>Each Year</small><b>{money(cur.total)}</b></div><span>{cur.findings.length} {cur.findings.length === 1 ? fnd.singular : fnd.plural}{asClient ? " · As Client Sees It" : hid.findings ? ` · Includes ${hid.findings} Internal` : ""}</span></div>
        <div className="rb-bars">{cur.findings.slice(0, 12).map((f) => <div key={f.id} className={sharedWithClient(f) ? "" : "int"}>
          <span className="t">{f.title}</span><span className="bar"><i style={{ width: `${Math.round((Number(f.annual_impact ?? 0) / maxAmt) * 100)}%` }} /></span><b>{money(Number(f.annual_impact ?? 0))}</b></div>)}</div>
        {!cur.findings.length && <p className="rb-empty">No {fnd.inSentencePlural} {asClient ? "shared yet" : "yet"}.</p>}
      </>
    : <div className="rb-fs">{cur.findings.map(findingRow)}</div>;

  const pageNo = cur ? sections.findIndex((s) => s.key === cur.key) + 1 : 0;
  const preview = (
    <section className="rb-paper" id="rb-page" aria-label="Page Preview">
      <div className="ph"><span className="brand">{company().name}</span><span>{cur ? `Section ${pageNo} · ${cur.name}` : ""}</span></div>
      <h2>{cur?.kind === "scorecard" ? "Where You Can Save" : cur?.name}</h2>
      <div className="sub">{companyName} · {e.name}</div>
      {cur?.hidden && !asClient && <p className="pill p-att" style={{ justifySelf: "start" }}>Hidden From Client</p>}
      <div className="pb">{body}</div>
      <div className="pf"><span>{company().tagline ?? company().name}</span><span>Page {pageNo}</span></div>
    </section>
  );

  // Release Plan: which sections open when.
  const steps = [...new Set(sections.filter((s) => !s.hidden).map((s) => s.step))].sort((a, b) => a - b);
  const side = (
    <div className="rb-side">
      <section className="card">
        <div className="rb-h"><span className="st-eb">Ready Check</span><b>{okCount} Of {checks.length}</b></div>
        <ul className="rb-checks">{checks.map((c) => <li key={c.key} className={c.ok ? "ok" : ""}><span className="m" aria-hidden>{c.ok ? "✓" : "!"}</span><span>{c.label}{c.detail ? ` · ${c.detail}` : ""}</span></li>)}</ul>
      </section>
      <section className="card">
        <div className="st-eb">Hidden From Client</div>
        <div className="rb-pills"><span className="pill p-att">{hid.findings} {hid.findings === 1 ? fnd.singular : fnd.plural}</span><span className="pill p-att">{hid.notes} Private {hid.notes === 1 ? "Note" : "Notes"}</span></div>
        <p className="note">Internal items and &quot;What We Found&quot; notes never reach the client, even after a payment opens a section.</p>
      </section>
      <section className="card">
        <div className="st-eb">Release Plan</div>
        <ul className="rb-plan">{steps.map((st) => { const ss = sections.filter((s) => !s.hidden && s.step === st); const open = st === 0 || level >= ALL_OPEN || st <= level;
          return <li key={st}><span className={`d ${open ? "on" : ""}`} aria-hidden /><span className="t">{ss.map((s) => s.name).join(", ")}</span><span className="w">{st === 0 ? "Open" : open ? "Open · Paid" : rule === "plan" ? `Payment ${st}` : "When Paid"}</span></li>; })}</ul>
        <div className="rb-links"><Link className="btn" href="/money">See Payment Plan</Link><Link className="btn" href={`/engagements/${e.id}?tab=findings`}>Release Gate</Link></div>
      </section>
    </div>
  );

  return (
    <div className="rb">
      <header className="rb-top">
        <Link className="btn icon" href={`/engagements/${e.id}?tab=findings`} aria-label={`Back To ${eng.singular}`}><span aria-hidden>‹</span></Link>
        <div className="who"><div className="st-eb">Report · {companyName} · {published ? `Published ${fmtDate(published)}` : "Draft"}</div><h1>Report Builder</h1></div>
        <button type="button" className={`rb-cv ${asClient ? "on" : ""}`} role="switch" aria-checked={asClient} onClick={() => setAsClient(!asClient)}>
          <span>Show As Client</span><span className={`switch ${asClient ? "on" : ""}`} aria-hidden /></button>
        {published
          ? <button type="button" className="btn" disabled={busy || !live} onClick={() => publish(false)}>Take Back</button>
          : <button type="button" className="btn primary" disabled={busy || !live} onClick={() => publish(true)}>Publish To Client</button>}
      </header>
      {!live && <p className="note rb-warn">The Report Builder needs a database update before it can save. You can look around; nothing is saved yet.</p>}
      {published && <p className="note">The client sees your Summary and Next Steps in their portal. Edits show up right away. {fnd.plural} follow their own Show To Client switch and the Release Gate.</p>}
      <SplitList id="report" list={<div className="rb-main">{list}{preview}</div>} preview={wide ? side : null} />
      {!wide && <div className="rb-narrow">{side}</div>}
    </div>
  );
}
