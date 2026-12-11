"use client";
/**
 * Release Gate card (iPad Phase 3, design/mockups/ipad/Engagement.dc.html).
 * Decides when the client can open the details of the findings you share: when the invoice is paid, payment by payment, or right away.
 * Locked findings show in the Client Portal by category only. The database (release_level / client_portal) enforces it; this card only sets the rule.
 * Hidden until the release-gate migration is applied (the engagement row has no release_rule yet).
 */
import { useState } from "react";
import { useRouter } from "next/navigation";
import { useToast } from "@/components/ui/Toast";
import { saveRecord } from "@/lib/actions";
import { supabaseBrowser } from "@/lib/supabase/client";
import { ALL_OPEN, RELEASE_RULES, clampPayments, isOpen, planSteps, releaseLevel, type ReleaseRule } from "@/lib/release";
import { term } from "@/lib/terms";
import { fmtDate, money, type Engagement, type Finding } from "@/lib/types";
import type { DocRow } from "@/lib/docs/types";

export function ReleaseGate({ e, findings, docs }: { e: Engagement; findings: Finding[]; docs: DocRow[] }) {
  const router = useRouter(); const toast = useToast();
  const [busy, setBusy] = useState(false);
  if (e.release_rule === undefined) return null;
  const inv = term("invoice"), fnd = term("finding");
  const rule: ReleaseRule = e.release_rule ?? "paid";
  const payments = clampPayments(e.release_payments);
  const invoices = docs.filter((d) => d.doc_type === "invoice" && d.status !== "Draft" && d.status !== "Void");
  // Same pick as public.release_invoice(): the chosen one, else the newest sent invoice.
  const invoice = invoices.find((d) => d.id === e.release_invoice_id) ?? [...invoices].sort((a, b) => (b.issue_date ?? "").localeCompare(a.issue_date ?? ""))[0] ?? null;
  const level = releaseLevel({ rule, payments, releasedAt: e.released_at, invoice });
  const steps = planSteps(rule, payments, invoice, level);
  const shared = findings.filter((f) => f.client_visible);
  const open = shared.filter((f) => isOpen(rule === "plan" ? f.release_step ?? 1 : 1, level)).length;

  async function save(v: Record<string, unknown>, done?: string) {
    setBusy(true); const r = await saveRecord("engagements", e.id, v); setBusy(false);
    if (!r.ok) return toast(r.error, true);
    if (done) toast(done); router.refresh();
  }
  async function setStep(f: Finding, n: number) {
    const r = await saveRecord("findings", f.id, { release_step: n });
    if (!r.ok) return toast(r.error, true);
    router.refresh();
  }
  async function release(on: boolean) {
    setBusy(true);
    const { error } = await supabaseBrowser().rpc("set_engagement_released", { p_engagement: e.id, p_released: on });
    setBusy(false);
    if (error) return toast(error.message, true);
    toast(on ? "Released To Client" : "Locked Again"); router.refresh();
  }

  return (
    <section className="card rg" style={{ "--c": "var(--sl-yellow)" } as React.CSSProperties} aria-label="Release Gate">
      <div className="c-h"><span className="dot" /><h3>Release Gate</h3>
        <span className="meta">{shared.length ? `${open} Of ${shared.length} Open To Client` : `No ${fnd.plural} Shared Yet`}</span></div>
      <p className="note rg-help">{RELEASE_RULES.find((r) => r.key === rule)?.help} Locked {fnd.inSentencePlural} show to the client by category only.</p>
      <div className="rg-form">
        <div className="field-row full"><span className="fl" id="rg-rule">When Can They Open The Details?</span>
          <div className="segbtns" role="radiogroup" aria-labelledby="rg-rule">
            {RELEASE_RULES.map((r) => <button key={r.key} type="button" role="radio" aria-checked={rule === r.key} className={rule === r.key ? "on" : ""} disabled={busy}
              onClick={() => rule !== r.key && save({ release_rule: r.key })}>{r.label}</button>)}
          </div></div>
        {rule !== "now" && <div className="field-row"><label className="fl" htmlFor="rg-inv">{inv.singular}</label>
          <select id="rg-inv" className="inp" value={e.release_invoice_id ?? ""} disabled={busy} onChange={(ev) => save({ release_invoice_id: ev.target.value || null })}>
            <option value="">Newest Sent {inv.singular}{!e.release_invoice_id && invoice ? ` (${invoice.number})` : ""}</option>
            {invoices.map((d) => <option key={d.id} value={d.id}>{d.number} · {money(d.total)} · {d.status}</option>)}
          </select></div>}
        {rule === "plan" && <div className="field-row"><label className="fl" htmlFor="rg-pays">Number Of Payments</label>
          <input id="rg-pays" className="inp" type="number" min={1} max={12} step={1} defaultValue={payments} key={payments} disabled={busy}
            onBlur={(ev) => { const n = clampPayments(Number(ev.target.value)); if (n !== payments) save({ release_payments: n }); }} /></div>}
      </div>

      {rule !== "now" && (invoice ? <div className="rg-steps">
        {steps.map((st) => <div key={st.n} className={`rg-step ${st.paid ? "done" : ""}`}>
          <span className="n" aria-hidden>{st.paid ? "✓" : st.n}</span>
          <span className="t"><b>{steps.length > 1 ? `Payment ${st.n}` : `${inv.singular} ${invoice.number}`} · {money(st.amount)}</b>
            <small>{st.paid ? "Paid" : "Not Paid Yet"} · Opens {shared.filter((f) => (rule === "plan" ? Math.min(Math.max(1, f.release_step ?? 1), steps.length) : 1) === st.n).length}</small></span>
        </div>)}
      </div> : <p className="note">No sent {inv.inSentence} yet, so shared {fnd.inSentencePlural} stay locked until you send one or release them.</p>)}

      {shared.length > 0 && <div className="rg-list" role="list" aria-label="What The Client Sees">
        <div className="st-eb">What The Client Sees</div>
        {shared.map((f) => { const step = rule === "plan" ? Math.min(Math.max(1, f.release_step ?? 1), payments) : 1; const on = isOpen(step, level);
          return <div key={f.id} className="rg-row" role="listitem">
            <span className={`lk ${on ? "on" : ""}`} aria-hidden>{on ? "●" : "🔒"}</span>
            <span className="t"><b title={f.title}>{f.title}</b>
              <small>{on ? `Open · Full Details${f.annual_impact ? ` · ${money(f.annual_impact)}/Yr` : ""}` : `Locked · They See "${f.category ?? fnd.singular}" Only`}</small></span>
            {rule === "plan" && <select className="inp" aria-label={`Payment That Opens ${f.title}`} value={step} onChange={(ev) => setStep(f, Number(ev.target.value))}>
              {Array.from({ length: payments }, (_, i) => <option key={i} value={i + 1}>Payment {i + 1}</option>)}
            </select>}
          </div>; })}
      </div>}

      {rule !== "now" && <div className="rg-foot">
        {e.released_at
          ? <><span className="note grow">Released {fmtDate(e.released_at)}{e.released_by ? ` By ${e.released_by}` : ""}. Everything shared is open.</span>
            <button className="btn" disabled={busy} onClick={() => release(false)}>Lock Again</button></>
          : <><span className="note grow">{level >= ALL_OPEN ? "Paid In Full. Everything shared is open." : "Need to open it early? Release it by hand."}</span>
            {level < ALL_OPEN && <button className="btn primary" disabled={busy} onClick={() => release(true)}>Release Now</button>}</>}
      </div>}
    </section>
  );
}
