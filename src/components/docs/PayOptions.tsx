/** Payment Options for a savings share (Pricing Recipe item): the editor card and the numbered rows on the document. */
import { NumberField } from "@/components/ui/NumberField";
import { Icon } from "@/components/ui/Icon";
import { shareQuote } from "@/lib/docs/convert";
import { payOptionRows, type PayOptionKey } from "@/lib/recipe";
import type { DocFull, SavingsShareBlock } from "@/lib/docs/types";

const m2 = (n: number) => `$${n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

/** Editor: estimate to show amounts with, and which option the client picked (or leave it open for them to choose). */
export function PayOptionsEditor({ doc, onChange }: { doc: DocFull; onChange: (b: SavingsShareBlock | undefined) => void }) {
  const q = shareQuote(doc);
  if (!q) return null;
  const { block: b, bills, quote } = q;
  const opts = payOptionRows(b.recipe, quote);
  const up = (p: Partial<SavingsShareBlock>) => onChange({ ...b, ...p });
  return (
    <div className="po-ed">
      <div className="po-ed-top">
        <div className="field-row"><label className="fl" htmlFor="po-est">Est. Savings / Mo</label>
          <NumberField id="po-est" value={b.est_monthly} onChange={(raw) => up({ est_monthly: Math.max(0, Number(raw) || 0) })} prefix="$" size="money" min={0} /></div>
        <div className="po-facts">
          <span><small>Bills</small><b>{bills}</b></span>
          <span><small>Share</small><b>{m2(quote.share)}</b></span>
          <span><small>Credit</small><b className="po-good">−{m2(quote.credit)}</b></span>
          <span><small>Balance</small><b>{m2(quote.after)}</b></span>
        </div>
      </div>
      <div className="po-choose" role="radiogroup" aria-label="Client Chooses">
        {opts.map((o, i) => (
          <button key={o.key} type="button" role="radio" aria-checked={b.chosen === o.key} className={`po-opt ${b.chosen === o.key ? "on" : ""}`}
            onClick={() => up({ chosen: b.chosen === o.key ? null : (o.key as PayOptionKey) })}>
            <span className="po-n">{i + 1}</span>
            <span className="po-g"><b>{o.title}</b><small>{o.detail} · {o.terms}</small></span>
            <span className="po-a">{m2(o.amount ?? 0)}{o.monthly ? "/Mo" : ""}</span>
          </button>
        ))}
      </div>
      <div className="po-ed-foot">
        <span className="note">{b.chosen ? "Picked. Tap Again To Let The Client Choose." : "Client Chooses"}</span>
        <button className="btn sm ghost danger" onClick={() => onChange(undefined)}><Icon name="trash" />Remove</button>
      </div>
    </div>
  );
}

/** On the document: review fee terms, then each payment option as its own numbered row. */
export function PayOptionsSection({ doc }: { doc: DocFull }) {
  const q = shareQuote(doc);
  if (!q) return null;
  const { block: b, quote } = q;
  const r = b.recipe;
  const opts = payOptionRows(r, b.est_monthly > 0 ? quote : undefined);
  return (
    <section className="dp-sec"><h3>Payment Options</h3>
      <div className="dp-kv">
        <span>Review Fee</span><b>{m2(r.fee_per_bill)} / Bill</b>
        {r.credit_fee && <><span>If We Save You Money</span><b>Fees Credited</b></>}
        <span>Savings Share</span><b>{+r.share_pct.toFixed(2)}% × {r.share_months} Mo</b>
        {b.est_monthly > 0 && <><span>Example Savings</span><b>{m2(b.est_monthly)} / Mo</b></>}
      </div>
      <div className="dp-popts">
        {opts.map((o, i) => (
          <div key={o.key} className={`dp-popt ${b.chosen === o.key ? "on" : b.chosen ? "off" : ""}`}>
            <span className="pn">{b.chosen === o.key ? "✓" : i + 1}</span>
            <span className="g"><b>{o.title}</b><small>{o.detail}</small></span>
            <em>{o.terms}</em>
            {o.amount != null && <span className="a">{m2(o.amount)}{o.monthly ? "/Mo" : ""}</span>}
          </div>
        ))}
      </div>
    </section>
  );
}
