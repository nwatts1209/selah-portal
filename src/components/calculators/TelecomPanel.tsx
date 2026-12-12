"use client";
import "./TelecomPanel.css";
import type { ReactNode } from "react";
import { NumberField } from "@/components/ui/NumberField";
import { carryTelecom, featureCost, money, telList, telecomTotals, type TelCost, type TelFeature, type Vals } from "@/lib/calculators";

const newId = () => `t${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

/**
 * Telecom Line Audit inputs (approved mockup: design/mockups/telecom-line-audit.html).
 * Current Plan → New Rate → After The Audit. One list per section, labels once, one "+" button.
 * `raw` holds the calculator's values as text; `set` writes one or more of them.
 */
export function TelecomPanel({ raw, set, chips }: {
  raw: Record<string, string>; set: (patch: Record<string, string>) => void; chips?: Record<string, ReactNode>;
}) {
  const curF = telList<TelFeature>(raw.curF), curO = telList<TelCost>(raw.curO);
  const newF = carryTelecom(curF, telList<TelFeature>(raw.newF)), newO = telList<TelCost>(raw.newO);
  const t = telecomTotals(raw as unknown as Vals);

  // Writing today's features also refreshes what carries to the New Rate.
  const setCurF = (list: TelFeature[]) => set({ curF: JSON.stringify(list), newF: JSON.stringify(carryTelecom(list, newF)) });
  const setNewF = (list: TelFeature[]) => set({ newF: JSON.stringify(list) });
  const setO = (key: "curO" | "newO", list: TelCost[]) => set({ [key]: JSON.stringify(list) });
  const edit = <T extends { id: string }>(list: T[], id: string, patch: Partial<T>) => list.map((x) => (x.id === id ? { ...x, ...patch } : x));

  const base = (side: "cur" | "new") => {
    const [lk, ck] = side === "cur" ? ["paid", "cost"] : ["newLines", "newCost"];
    return (
      <div className="tel-base">
        <div className="field-row"><label className="fl" htmlFor={`tel-${lk}`}>Lines</label>
          <NumberField id={`tel-${lk}`} value={raw[lk]} size="count" step="1" min={0} onChange={(x) => set({ [lk]: x })} />{chips?.[lk]}</div>
        <div className="field-row"><label className="fl" htmlFor={`tel-${ck}`}>Cost Per Line / Mo</label>
          <NumberField id={`tel-${ck}`} value={raw[ck]} prefix="$" size="money" min={0} onChange={(x) => set({ [ck]: x })} />{chips?.[ck]}</div>
      </div>
    );
  };

  const features = (side: "cur" | "new") => {
    const cur = side === "cur", list = cur ? curF : newF, lines = cur ? t.cur.lines : t.nw.lines;
    const put = (l: TelFeature[]) => (cur ? setCurF(l) : setNewF(l));
    return (
      <div className={`tel-tbl ${cur ? "" : "nouse"}`}>
        <div className="tel-tr th">{cur && <span title="Used">✓</span>}<span>Feature</span><span>Per Line</span><span>Per Company</span><span>/ Mo</span><span /></div>
        {list.map((f) => (
          <div key={f.id} className={`tel-tr ${cur && !f.used ? "off" : ""}`}>
            {cur && <input type="checkbox" checked={!!f.used} aria-label={`Used: ${f.title || "feature"}`} onChange={(e) => put(edit(list, f.id, { used: e.target.checked }))} />}
            <div className="tel-name">
              <input className="tel-bare t" value={f.title} placeholder="Feature name" aria-label="Feature" onChange={(e) => put(edit(list, f.id, { title: e.target.value }))} />
              <input className="tel-bare ds" value={f.desc ?? ""} placeholder="Description (optional)" aria-label="Description" onChange={(e) => put(edit(list, f.id, { desc: e.target.value }))} />
            </div>
            <div className="tel-pf p1"><span className="tel-pl">Per Line</span>
              <NumberField id={`tel-${f.id}-pl`} value={f.perLine || ""} prefix="$" size="count" min={0} aria-label="Price per line" onChange={(x) => put(edit(list, f.id, { perLine: Number(x) || 0, ...(cur ? {} : { priced: true }) }))} /></div>
            <div className="tel-pf p2"><span className="tel-pl">Per Company</span>
              <NumberField id={`tel-${f.id}-pc`} value={f.perCo || ""} prefix="$" size="count" min={0} aria-label="Price per company" onChange={(x) => put(edit(list, f.id, { perCo: Number(x) || 0, ...(cur ? {} : { priced: true }) }))} /></div>
            <span className="tel-tot">{money(featureCost(f, lines))}</span>
            {!cur && f.from
              ? <span className="tel-x" aria-hidden />
              : <button type="button" className="tel-x" aria-label={`Remove ${f.title || "feature"}`} title="Remove" onClick={() => put(list.filter((x) => x.id !== f.id))}>✕</button>}
          </div>
        ))}
        <button type="button" className="tel-add" onClick={() => put([...list, { id: newId(), title: "", desc: "", perLine: 0, perCo: 0, ...(cur ? { used: true } : {}) }])}>+ Feature</button>
      </div>
    );
  };

  const costs = (key: "curO" | "newO") => {
    const list = key === "curO" ? curO : newO;
    return (
      <div className="tel-tbl ot">
        {list.map((o) => (
          <div key={o.id} className="tel-tr">
            <input className="tel-bare t" value={o.title} placeholder="e.g. Activation, deposit, repair" aria-label="Cost" onChange={(e) => setO(key, edit(list, o.id, { title: e.target.value }))} />
            <NumberField id={`tel-${o.id}`} value={o.amt || ""} prefix="$" size="money" min={0} aria-label="Amount" onChange={(x) => setO(key, edit(list, o.id, { amt: Number(x) || 0 }))} />
            <button type="button" className="tel-x" aria-label={`Remove ${o.title || "cost"}`} title="Remove" onClick={() => setO(key, list.filter((x) => x.id !== o.id))}>✕</button>
          </div>
        ))}
        <button type="button" className="tel-add" onClick={() => setO(key, [...list, { id: newId(), title: "", amt: 0 }])}>+ One-Time Cost</button>
      </div>
    );
  };

  return (
    <div className="tel">
      <section className="tel-grp" style={{ "--g": "var(--sl-blue-soft)" } as React.CSSProperties} aria-labelledby="tel-h-cur">
        <div className="tel-gh"><span className="gdot" /><h4 id="tel-h-cur">Current Plan</h4><span className="tel-gtot">{money(t.cur.mo)}/mo</span></div>
        {base("cur")}
        <div className="tel-sech"><b>Paid Features</b><span>Checked = used, carries to New Rate</span></div>
        {features("cur")}
        <div className="tel-sech"><b>One-Time Costs</b><span>Last 12 months</span></div>
        {costs("curO")}
      </section>

      <section className="tel-grp" style={{ "--g": "var(--sl-yellow)" } as React.CSSProperties} aria-labelledby="tel-h-new">
        <div className="tel-gh"><span className="gdot" /><h4 id="tel-h-new">New Rate</h4><span className="tel-gtot">{money(t.nw.mo)}/mo</span></div>
        {base("new")}
        <div className="tel-sech"><b>Paid Features</b></div>
        {features("new")}
        <div className="tel-sech"><b>One-Time Costs</b><span>Activation, deposits, buyouts, phones</span></div>
        {costs("newO")}
      </section>

      <section className="tel-grp" style={{ "--g": "var(--sl-lime)" } as React.CSSProperties} aria-labelledby="tel-h-after">
        <div className="tel-gh"><span className="gdot" /><h4 id="tel-h-after">After The Audit</h4></div>
        <div className="tel-cmp">
          <div><span /><span>Today</span><span>After</span></div>
          <div><span>Lines</span><span>{t.cur.lines}</span><span>{t.nw.lines}</span></div>
          <div><span>Cost Per Line</span><span>{money(t.cur.cost)}</span><span>{money(t.nw.cost)}</span></div>
          <div><span>Features</span><span>{t.cur.features.length} · {money(t.cur.feats)}</span><span>{t.nw.features.length} · {money(t.nw.feats)}</span></div>
          <div><span>One-Time Costs</span><span>{money(t.cur.oneTime)}</span><span>{money(t.nw.oneTime)}</span></div>
          <div className="big"><span>Monthly Total</span><span>{money(t.cur.mo)}</span><span>{money(t.nw.mo)}</span></div>
        </div>
      </section>
    </div>
  );
}
