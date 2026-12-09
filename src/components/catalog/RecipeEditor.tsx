"use client";
/** Pricing Recipe editor: review fee, savings share, payment options, and a live Try It example (DESIGN.md few-words rule). */
import { useState } from "react";
import { useRouter } from "next/navigation";
import { NumberField } from "@/components/ui/NumberField";
import { Icon } from "@/components/ui/Icon";
import { useToast } from "@/components/ui/Toast";
import { saveRecipe } from "@/lib/catalogActions";
import { PAY_OPTIONS, defaultRecipe, payOptionRows, quoteRecipe, type PayOptionKey, type PricingRecipe } from "@/lib/recipe";
import "./catalog.css";

const m2 = (n: number) => `${n < -0.004 ? "−" : ""}$${Math.abs(n).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const n0 = (raw: string) => Math.max(0, Number(raw) || 0);
const whole = (raw: string) => Math.min(120, Math.max(1, Math.round(Number(raw) || 1)));

export function RecipeEditor({ serviceId, recipe, migrated }: { serviceId: string; recipe: PricingRecipe | null | undefined; migrated: boolean }) {
  const start = recipe ?? defaultRecipe();
  const [r, setR] = useState<PricingRecipe>(start);
  const [bills, setBills] = useState(6);
  const [sav, setSav] = useState(1000);
  const [busy, setBusy] = useState(false);
  const router = useRouter(); const toast = useToast();
  const dirty = JSON.stringify(r) !== JSON.stringify(start) || !recipe;
  const set = (p: Partial<PricingRecipe>) => setR((x) => ({ ...x, ...p }));
  const setOpt = <K extends PayOptionKey>(k: K, p: Partial<PricingRecipe["options"][K]>) => setR((x) => ({ ...x, options: { ...x.options, [k]: { ...x.options[k], ...p } } }));
  const q = quoteRecipe(r, bills, sav);
  const opts = payOptionRows(r, q);

  async function save(next: PricingRecipe | null) {
    setBusy(true);
    const res = await saveRecipe(serviceId, next);
    setBusy(false);
    if (!res.ok) return toast(res.error, true);
    toast(next ? "Recipe Saved" : "Recipe Removed"); router.refresh();
  }

  return (
    <div className="ci-recipe">
      <div className="ci-col">
        <div className="ci-part"><div className="ci-pt"><span className="ci-pno">1</span><h4>Review Fee</h4></div>
          <div className="ci-g2">
            <div className="field-row"><label className="fl" htmlFor="rc-fee">Per Bill</label>
              <NumberField id="rc-fee" value={r.fee_per_bill} onChange={(v) => set({ fee_per_bill: n0(v) })} prefix="$" size="money" min={0} /></div>
            <div className="field-row"><span className="fl" id="rc-credit-l">If Successful</span>
              <button type="button" className={`switch ${r.credit_fee ? "on" : ""}`} role="switch" aria-checked={r.credit_fee} aria-labelledby="rc-credit-l" title="Credit Toward Share" onClick={() => set({ credit_fee: !r.credit_fee })} />
              <small className="note">{r.credit_fee ? "Credited Off Balance" : "Not Credited"}</small></div>
          </div>
        </div>
        <div className="ci-part"><div className="ci-pt"><span className="ci-pno">2</span><h4>Savings Share</h4></div>
          <div className="ci-g2">
            <div className="field-row"><label className="fl" htmlFor="rc-pct">Share</label>
              <NumberField id="rc-pct" value={r.share_pct} onChange={(v) => set({ share_pct: Math.min(100, n0(v)) })} suffix="%" size="pct" min={0} max={100} /></div>
            <div className="field-row"><label className="fl" htmlFor="rc-months">Months</label>
              <NumberField id="rc-months" value={r.share_months} onChange={(v) => set({ share_months: whole(v) })} suffix="Mo" size="count" min={1} step="1" /></div>
          </div>
        </div>
        <div className="ci-part"><div className="ci-pt"><span className="ci-pno">3</span><h4>Payment Options</h4></div>
          <div className="ci-g3">
            {PAY_OPTIONS.map((o) => {
              const on = r.options[o.key].on;
              return (
                <div key={o.key} className="field-row">
                  <span className="ci-optl"><button type="button" className={`switch ${on ? "on" : ""}`} role="switch" aria-checked={on} aria-label={`Offer ${o.label}`} title={`Offer ${o.label}`}
                    onClick={() => setOpt(o.key, { on: !on })} /><label className="fl" htmlFor={`rc-${o.key}`}>{o.key === "full" ? "In Full · Discount" : o.key === "monthly" ? "Monthly · Payments" : "As You Save"}</label></span>
                  {o.key === "full" && <NumberField id="rc-full" value={r.options.full.discount_pct} onChange={(v) => setOpt("full", { discount_pct: Math.min(100, n0(v)) })} suffix="%" size="pct" min={0} max={100} />}
                  {o.key === "monthly" && <NumberField id="rc-monthly" value={r.options.monthly.payments} onChange={(v) => setOpt("monthly", { payments: whole(v) })} size="count" min={1} step="1" />}
                  {o.key === "as_you_save" && <NumberField id="rc-as_you_save" value={r.options.as_you_save.months} onChange={(v) => setOpt("as_you_save", { months: whole(v) })} suffix="Mo" size="count" min={1} step="1" />}
                </div>
              );
            })}
          </div>
        </div>
        <div className="set-acts">
          {recipe && <button className="btn ghost danger" disabled={busy} onClick={() => save(null)}><Icon name="trash" />Remove</button>}
          <button className="btn" disabled={busy || !dirty} onClick={() => setR(start)}>Cancel</button>
          <button className="btn primary" disabled={busy || !dirty || !migrated} title={migrated ? undefined : "Needs The Catalog Update"} onClick={() => save(r)}>{busy ? "Saving…" : "Save Recipe"}</button>
        </div>
      </div>

      <div className="ci-col">
        <div className="ci-part"><div className="ci-pt"><h4>Try It</h4><span className="pill p-mute">Example</span></div>
          <div className="ci-g2">
            <div className="field-row"><label className="fl" htmlFor="rc-bills">Bills</label>
              <NumberField id="rc-bills" value={bills} onChange={(v) => setBills(Math.max(0, Math.round(Number(v) || 0)))} size="count" min={0} step="1" /></div>
            <div className="field-row"><label className="fl" htmlFor="rc-sav">Savings / Mo</label>
              <NumberField id="rc-sav" value={sav} onChange={(v) => setSav(n0(v))} prefix="$" size="money" min={0} /></div>
          </div>
          <div className="ci-stats">
            <div><small>Review Fees</small><b>{m2(q.review)}</b></div>
            <div><small>Share</small><b>{m2(q.share)}</b></div>
            <div><small>Credit</small><b className="ci-good">{m2(-q.credit)}</b></div>
            <div><small>Share Owed</small><b>{m2(q.after)}</b></div>
          </div>
        </div>
        <div className="ci-part"><div className="ci-pt"><h4>Client Pays</h4></div>
          <div className="ci-pays">
            {opts.map((o) => (
              <div key={o.key} className={`ci-pay ${o.key === "full" ? "best" : ""}`}>
                <div className="ci-pay-t"><b>{o.title === "Monthly" ? `${r.options.monthly.payments} Payments` : o.title}</b><small>You: {m2(q.review + (o.key === "full" ? q.full : q.after))}</small></div>
                <div className="ci-big">{m2(o.amount ?? 0)}{o.monthly ? "/Mo" : ""}</div>
                <small>{o.key === "full" ? `${o.terms} · One Payment` : `${o.detail} · ${o.terms}`}</small>
              </div>
            ))}
            {!opts.length && <p className="note">Turn On A Payment Option</p>}
          </div>
        </div>
        <div className="ci-part"><div className="ci-pt"><h4>Client Sees</h4></div>
          <div className="ci-kv">
            <span>Review Fee</span><b>{m2(r.fee_per_bill)} / Bill</b>
            {r.credit_fee && <><span>If We Save You Money</span><b>Fees Credited</b></>}
            <span>Savings Share</span><b>{+r.share_pct.toFixed(2)}% × {r.share_months} Mo</b>
          </div>
          <div className="ci-eb">Payment Options</div>
          <div className="ci-popts">
            {opts.map((o, i) => <div key={o.key} className="ci-popt"><span className="ci-pno">{i + 1}</span><span className="g"><b>{o.title}</b><small>{o.detail}</small></span><em>{o.terms}</em></div>)}
          </div>
        </div>
      </div>
    </div>
  );
}
