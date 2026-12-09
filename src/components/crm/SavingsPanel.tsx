"use client";
import { NumberField } from "@/components/ui/NumberField";
import Link from "next/link";
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { KpiTile } from "@/components/ui/KpiTile";
import { KpiGroup } from "@/components/ui/DetailsPanel";
import { DataTable } from "@/components/ui/DataTable";
import { Drawer } from "@/components/ui/Drawer";
import { Icon } from "@/components/ui/Icon";
import { useToast } from "@/components/ui/Toast";
import { DeleteConfirm } from "@/components/ui/DeleteConfirm";
import { term } from "@/lib/terms";
import {
  PLANS, VENDOR_CATEGORIES, billedSoFar, buildSchedule, maxPayments, paymentsOf, money, moneyWhole, monthLabel, monthlySaved, monthsText, pctText, planSentence, savingsTotals,
  type SavingsInvoice, type SavingsTerms, type SavingsVendor,
} from "@/lib/savings";
import { createSavingsInvoice, deleteSavingsVendor, saveSavingsTerms, saveSavingsVendor } from "@/lib/savingsActions";

type VendorDraft = Partial<SavingsVendor> & { vendor: string };

/** Engagement → Savings tab: editable terms, vendor-by-vendor savings, and the billing schedule that becomes invoices. */
export function SavingsPanel({ engagementId, saved, defaults, vendors, invoices }: {
  engagementId: string; saved: SavingsTerms | null; defaults: SavingsTerms; vendors: SavingsVendor[]; invoices: SavingsInvoice[];
}) {
  const start = saved ?? defaults;
  const [t, setT] = useState<SavingsTerms>(start);
  const [busy, setBusy] = useState("");
  const [edit, setEdit] = useState<VendorDraft | null>(null);
  const [confirmDel, setConfirmDel] = useState(false);
  const router = useRouter(); const toast = useToast();
  const inv = term("invoice");
  const dirty = !saved || JSON.stringify(t) !== JSON.stringify(saved);
  const set = (p: Partial<SavingsTerms>) => setT((x) => ({ ...x, ...p }));

  const tot = useMemo(() => savingsTotals(vendors, t), [vendors, t]);
  const done = useMemo(() => [...invoices].filter((i) => i.document_id).sort((x, y) => x.period_index - y.period_index), [invoices]);
  const prior = useMemo(() => billedSoFar(invoices), [invoices]);
  const future = useMemo(() => buildSchedule(t, vendors, prior), [vendors, t, prior]);
  const nextRow = future[0];
  const billed = done.reduce((a, r) => a + Number(r.amount), 0);
  const total = billed + future.reduce((a, r) => a + r.amount, 0);
  const count = done.length + future.length;

  async function saveTerms() {
    setBusy("terms"); const r = await saveSavingsTerms(t); setBusy("");
    if (!r.ok) return toast(r.error, true);
    toast("Savings Terms Saved"); router.refresh();
  }
  async function makeInvoice() {
    if (dirty) return toast("Save the savings terms first.", true);
    setBusy("inv"); const r = await createSavingsInvoice(engagementId); setBusy("");
    if (!r.ok) return toast(r.error, true);
    toast(`${r.number ?? inv.singular} Created As A Draft`); router.push(`/documents/${r.id}`);
  }
  async function saveV() {
    if (!edit) return;
    const r = await saveSavingsVendor({ ...edit, engagement_id: engagementId, sort: edit.sort ?? vendors.length * 10 });
    if (!r.ok) return toast(r.error, true);
    toast("Vendor Saved"); setEdit(null); router.refresh();
  }
  function removedV() { toast("Vendor Removed"); setEdit(null); setConfirmDel(false); router.refresh(); }
  // Money shows "$500.00", percents "30%", others "36 Months" (DESIGN.md: currency & percent fields).
  const numIn = (id: string, label: string, value: number, onChange: (n: number) => void, unit: string, step = "any") => {
    const money = unit.startsWith("$"), pct = unit.startsWith("%");
    return (
      <div className="field-row"><label className="fl" htmlFor={id}>{label}</label>
        <NumberField id={id} value={Number.isFinite(value) ? value : 0} onChange={(x) => onChange(Number(x) || 0)} min={0} step={step}
          prefix={money ? "$" : undefined} suffix={money ? undefined : pct ? "%" : unit.replace(/\b\w/g, (c) => c.toUpperCase())} size={money ? "money" : pct ? "pct" : "count"} /></div>
    );
  };

  return (
    <>
      <KpiGroup>
        <KpiTile title="Verified Savings / Mo" value={moneyWhole(tot.monthly)} color="var(--sl-lime)" sub={tot.projected ? `+ ${moneyWhole(tot.projected)} projected` : "Confirmed on actual bills"}
          back="Monthly savings confirmed on actual bills. Projected is the estimated vendors that haven't shown up on a bill yet."
          details={() => { const vs = [...vendors].map((v) => ({ v, mo: Math.max(0, v.was_monthly - v.now_monthly) })).sort((a, b) => b.mo - a.mo); const max = Math.max(1, ...vs.map((x) => x.mo));
            return { rows: vs.map(({ v, mo }) => ({ id: v.id, title: v.vendor, sub: [v.category, `${money(v.was_monthly)} → ${money(v.now_monthly)}`].filter(Boolean).join(" · "), value: `${moneyWhole(mo)}/Mo`, valueColor: v.status === "Verified" ? "var(--sl-lime)" : undefined, pill: { text: v.status, tone: v.status === "Verified" ? "lime" as const : "muted" as const }, progress: (mo / max) * 100, group: v.status, onClick: () => setEdit(v) })), groups: ["Verified", "Estimated"], empty: "No vendors added yet." }; }} />
        <KpiTile title={`Client Saves (${t.share_months} Mo)`} value={moneyWhole(tot.clientPeriod)} color="var(--sl-lime)" sub={tot.credits ? `Incl. ${moneyWhole(tot.credits)} one-time credits` : undefined}
          back={`Verified monthly savings × ${monthsText(t.share_months)}, plus one-time refunds and credits recovered.`} />
        <KpiTile title="Your Share" value={moneyWhole(total)} sub={`${pctText(t.share_pct)} · ${monthsText(t.share_months)}${t.plan === "upfront" ? ` · −${pctText(t.upfront_discount_pct)}` : ""}`}
          back={`What the billing schedule will invoice, after any up-front discount or review fee credit. The ${money(t.review_fee)} review fee is billed separately.`}
          details={() => ({ description: "Every savings share invoice in the schedule: the ones already made and the ones still to come.", rows: [...done.map((r) => ({ id: r.id, title: r.label ?? `${inv.singular} ${r.period_index + 1}`, sub: [r.number, monthLabel(r.start_month, 0)].filter(Boolean).join(" · "), value: moneyWhole(Number(r.amount)), pill: { text: r.status ?? "Made", tone: "lime" as const }, group: "Made", href: r.document_id ? `/documents?doc=${r.document_id}` : undefined })),
            ...future.map((r) => ({ id: `f${r.index}`, title: r.label, sub: `${r.month} · ${monthsText(r.months)}`, value: moneyWhole(r.amount), pill: { text: "Upcoming", tone: "muted" as const }, group: "Upcoming" }))], groups: ["Made", "Upcoming"] })} />
        <KpiTile title="Billed So Far" value={moneyWhole(billed)} color="var(--sl-blue-soft)" sub={`Of ${moneyWhole(total)} · ${moneyWhole(Math.max(0, total - billed))} To Go`}
          back="Savings share invoices created so far, compared with the full schedule."
          details={() => ({ rows: done.map((r) => ({ id: r.id, title: r.label ?? `${inv.singular} ${r.period_index + 1}`, sub: [r.number, monthLabel(r.start_month, 0)].filter(Boolean).join(" · "), value: moneyWhole(Number(r.amount)), pill: r.status ? { text: r.status } : undefined, href: r.document_id ? `/documents?doc=${r.document_id}` : undefined })), empty: `No savings ${inv.inSentencePlural} made yet.` })} />
      </KpiGroup>

      <div className="sv-grid">
        <section className="card">
          <div className="c-h"><span className="dot" /><h3>Savings Terms</h3><span className="meta">{saved ? "This Engagement" : "Not Saved Yet · Using Defaults"}</span></div>
          <div className="form-grid sv-form">
            {numIn("sv-bills", "Bills Reviewed", t.bills_reviewed, (v) => set({ bills_reviewed: Math.max(0, Math.round(v)), review_fee: Math.max(0, Math.round(v)) * t.fee_per_bill }), "bills", "1")}
            {numIn("sv-fee", "Review Fee Per Bill", t.fee_per_bill, (v) => set({ fee_per_bill: v, review_fee: t.bills_reviewed * v }), "$")}
            {numIn("sv-share", "Savings Share", t.share_pct, (v) => set({ share_pct: v }), "%", "0.5")}
            {numIn("sv-months", "Share Period", t.share_months, (v) => set({ share_months: Math.max(1, Math.round(v)), payments: null }), "months", "1")}
            <div className="field-row"><label className="fl" htmlFor="sv-start">Savings Start</label>
              <input id="sv-start" className="inp" type="month" value={(t.start_month ?? "").slice(0, 7)} onChange={(e) => set({ start_month: e.target.value ? `${e.target.value}-01` : null })} /></div>
            <div className="field-row full"><span className="fl" id="sv-plan-l">How They Pay Your Share</span>
              <div className="segbtns" role="radiogroup" aria-labelledby="sv-plan-l">
                {PLANS.map((p) => <button key={p.key} type="button" role="radio" aria-checked={t.plan === p.key} className={t.plan === p.key ? "on" : ""} onClick={() => set({ plan: p.key, payments: null })}>
                  {p.key === "periodic" ? `Every ${t.cadence_months} Months` : p.label}</button>)}
              </div></div>
            {t.plan === "periodic" && numIn("sv-cad", "Bill Every", t.cadence_months, (v) => set({ cadence_months: Math.max(1, Math.round(v)), payments: null }), "months", "1")}
            {t.plan === "as_you_save" && numIn("sv-save", "As You Save", t.save_months ?? t.share_months, (v) => set({ save_months: Math.min(120, Math.max(1, Math.round(v))) }), "months", "1")}
            {(t.plan === "monthly" || t.plan === "periodic") && numIn("sv-pays", "Number Of Payments", paymentsOf(t), (v) => set({ payments: Math.min(maxPayments(t), Math.max(1, Math.round(v))) }), `of ${maxPayments(t)}`, "1")}
            {t.plan === "upfront" && numIn("sv-disc", "Up-Front Discount", t.upfront_discount_pct, (v) => set({ upfront_discount_pct: v }), "%", "0.5")}
            <label className="check full"><input type="checkbox" checked={t.share_on_credits} onChange={(e) => set({ share_on_credits: e.target.checked })} />Charge the share on one-time refunds and credits we recover</label>
            <label className="check full"><input type="checkbox" checked={t.credit_review_fee} onChange={(e) => set({ credit_review_fee: e.target.checked })} />Credit the review fee off the share balance (spread over every payment)</label>
          </div>
          <div className="sv-terms">On documents: <b>{money(t.fee_per_bill)} per bill × {t.bills_reviewed} = {money(t.review_fee)} review fee</b>, plus <b>{pctText(t.share_pct)} of verified savings for {monthsText(t.share_months)}</b>, paid {planSentence(t)}.</div>
          <p className="note" style={{ margin: "8px 0 0" }}>Starting values come from Settings → Document Defaults. Agreements use these terms through fill-in fields like <span className="mono">{"{{savings_share}}"}</span>; invoices use them when created.</p>
          <div className="set-acts" style={{ marginTop: 12 }}>
            <button className="btn" disabled={!saved || !dirty || !!busy} onClick={() => setT(saved ?? defaults)}>Cancel</button>
            <button className="btn primary" disabled={!dirty || !!busy} onClick={saveTerms}>{busy === "terms" ? "Saving…" : "Save Terms"}</button>
          </div>
        </section>

        <section className="card" style={{ "--c": "var(--sl-blue-soft)" } as React.CSSProperties}>
          <div className="c-h"><span className="dot" /><h3>Billing Schedule</h3><span className="meta">{count} {count === 1 ? inv.singular : inv.plural} · {moneyWhole(total)}</span>
            {nextRow && <button className="btn sm primary" disabled={!!busy || dirty} onClick={makeInvoice}>{busy === "inv" ? "Creating…" : `Create Next ${inv.singular}`}</button>}</div>
          {dirty && <p className="note sv-warn">Save the terms to invoice with them.</p>}
          <ul className="sv-sched">
            {done.map((r) => (
              <li key={r.id} className="done">
                <span className="g"><b>{r.label ?? `${inv.singular} ${r.period_index + 1}`}</b><small>{r.start_month ? monthLabel(r.start_month, 0) : ""}{Number(r.credit_share) ? " · + share of one-time credits" : ""}{Number(r.fee_credit) ? ` · − ${money(Number(r.fee_credit))} review fee credit` : ""}</small></span>
                <span className="amt">{money(Number(r.amount))}</span>
                <Link href={`/documents/${r.document_id}`} className="pill p-done">{r.number ?? inv.singular}</Link>
              </li>
            ))}
            {future.map((r, i) => (
              <li key={`f${r.index}`} className={i === 0 ? "next" : ""}>
                <span className="g"><b>{r.label}</b><small>{monthLabel(r.month, 0)}{r.creditShare ? " · + share of one-time credits" : ""}{r.discount ? ` · ${money(r.discount)} up-front discount` : ""}{r.feeCredit ? ` · − ${money(r.feeCredit)} review fee credit` : ""}</small></span>
                <span className="amt">{money(r.amount)}</span>
                {i === 0 ? <button className="btn sm" disabled={!!busy || dirty} onClick={makeInvoice}>Create</button> : <span className="pill p-mute">Planned</span>}
              </li>
            ))}
            {count === 0 && <li><span className="g note">Nothing left to bill.</span></li>}
          </ul>
          {done.length > 0 && <p className="note" style={{ margin: "8px 0 0" }}>{monthsText(prior.months)} already billed. Change the plan anytime; the rest of the schedule picks up from month {prior.months + 1}.</p>}
          <p className="note" style={{ margin: "10px 0 0" }}>Each row becomes a draft {inv.inSentence} in {term("document").plural}. Amounts follow the Verified savings; if a vendor changes, planned rows update and {inv.inSentencePlural} already created stay as they are.</p>
        </section>
      </div>

      <section className="card" style={{ "--c": "var(--sl-lime)" } as React.CSSProperties}>
        <div className="c-h"><span className="dot" /><h3 className="fit">Vendor Savings</h3><span className="meta sv-vcount">{vendors.length} {vendors.length === 1 ? "Vendor" : "Vendors"}</span>
          <button className="btn sm" onClick={() => setEdit({ vendor: "", status: "Estimated", category: VENDOR_CATEGORIES[0], was_monthly: 0, now_monthly: 0, one_time_credit: 0 })}><Icon name="plus" />Add Vendor</button></div>
        <DataTable tableKey="savings-vendors" rows={vendors} bulk={{ table: "savings_vendors", noun: "vendor", nameOf: (v) => v.vendor }} onRowClick={(v) => setEdit({ ...v })}
          empty="No vendors yet. Add each bill you review with what it cost before and after."
          columns={[
            { key: "vendor", label: "Vendor", width: 2.2, text: (v) => v.vendor, render: (v) => <b className="ell">{v.vendor}</b> },
            { key: "category", label: "Category", width: 1.6, text: (v) => v.category ?? "" },
            { key: "was", label: "Was / Mo", width: 1.2, numeric: true, text: (v) => money(v.was_monthly), sortValue: (v) => v.was_monthly },
            { key: "now", label: "Now / Mo", width: 1.2, numeric: true, text: (v) => money(v.now_monthly), sortValue: (v) => v.now_monthly },
            { key: "saved", label: "Saved / Mo", width: 1.2, numeric: true, text: (v) => money(monthlySaved(v)), sortValue: (v) => monthlySaved(v), render: (v) => <span className="mono" style={{ color: "var(--sl-lime)" }}>{money(monthlySaved(v))}</span> },
            { key: "credit", label: "One-Time Credit", width: 1.3, numeric: true, text: (v) => (v.one_time_credit ? money(v.one_time_credit) : "—"), sortValue: (v) => v.one_time_credit },
            { key: "status", label: "Status", width: 1.2, text: (v) => v.status, render: (v) => <span className={`pill ${v.status === "Verified" ? "p-done" : "p-att"}`}>{v.status}</span> },
          ]} />
        {vendors.length > 0 && <div className="sv-tot">
          <span>Verified Total</span><span>Was <b className="mono">{money(tot.wasTotal)}</b></span><span>Now <b className="mono">{money(tot.nowTotal)}</b></span>
          <span>Saved <b className="mono" style={{ color: "var(--sl-lime)" }}>{money(tot.monthly)}</b> / Mo</span><span>Credits <b className="mono">{money(tot.credits)}</b></span></div>}
        <p className="note" style={{ margin: "8px 0 0" }}>Only <b>Verified</b> vendors (confirmed on an actual bill) count toward {inv.inSentencePlural}. Estimated ones show as projected.</p>
      </section>

      {edit && (
        <Drawer title={edit.id ? "Edit Vendor" : "Add Vendor"} onClose={() => { setEdit(null); setConfirmDel(false); }}
          footer={<>
            {edit.id && <button className="btn danger" onClick={() => setConfirmDel(true)}><Icon name="trash" />Remove</button>}
            <button className="btn ghost" onClick={() => setEdit(null)}>Cancel</button>
            <button className="btn primary" onClick={saveV}>Save Vendor</button></>}>
          <div className="form-grid">
            <div className="field-row full"><label className="fl" htmlFor="sv-v">Vendor</label><input id="sv-v" className="inp" value={edit.vendor} onChange={(e) => setEdit({ ...edit, vendor: e.target.value })} placeholder="e.g. AT&T Business" /></div>
            <div className="field-row"><label className="fl" htmlFor="sv-c">Category</label>
              <select id="sv-c" className="sel" value={edit.category ?? ""} onChange={(e) => setEdit({ ...edit, category: e.target.value })}>{VENDOR_CATEGORIES.map((c) => <option key={c}>{c}</option>)}</select></div>
            <div className="field-row"><label className="fl" htmlFor="sv-s">Status</label>
              <select id="sv-s" className="sel" value={edit.status ?? "Estimated"} onChange={(e) => setEdit({ ...edit, status: e.target.value as SavingsVendor["status"] })}><option>Estimated</option><option>Verified</option></select></div>
            {numIn("sv-was", "Was (Per Month)", Number(edit.was_monthly ?? 0), (v) => setEdit({ ...edit, was_monthly: v }), "$")}
            {numIn("sv-now", "Now (Per Month)", Number(edit.now_monthly ?? 0), (v) => setEdit({ ...edit, now_monthly: v }), "$")}
            {numIn("sv-cr", "One-Time Refund Or Credit", Number(edit.one_time_credit ?? 0), (v) => setEdit({ ...edit, one_time_credit: v }), "$")}
            {edit.status === "Verified" && <div className="field-row"><label className="fl" htmlFor="sv-vo">Verified On</label>
              <input id="sv-vo" className="inp" type="date" value={edit.verified_on ?? ""} onChange={(e) => setEdit({ ...edit, verified_on: e.target.value || null })} /></div>}
            <div className="field-row full"><label className="fl" htmlFor="sv-n">Internal Notes</label>
              <textarea id="sv-n" className="inp" value={edit.notes ?? ""} onChange={(e) => setEdit({ ...edit, notes: e.target.value })} placeholder="Never shown to the client" /></div>
          </div>
          {confirmDel && edit.id && <DeleteConfirm table="savings_vendors" id={edit.id} name={edit.vendor || "Vendor"} verb="Remove"
            onConfirm={() => deleteSavingsVendor(edit.id!, engagementId)} onClose={() => setConfirmDel(false)} onDeleted={removedV} />}
          <p className="note" style={{ marginTop: 10 }}>Saves {money(Number(edit.was_monthly ?? 0) - Number(edit.now_monthly ?? 0))} per month. Mark it Verified once you see the new rate on an actual bill.</p>
        </Drawer>
      )}
    </>
  );
}
