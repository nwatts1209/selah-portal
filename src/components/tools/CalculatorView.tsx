"use client";
import "./tools.css";
import Link from "next/link";
import { useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { PageHeader } from "@/components/ui/PageHeader";
import { KpiTile } from "@/components/ui/KpiTile";
import { InfoTip } from "@/components/ui/InfoTip";
import { Drawer } from "@/components/ui/Drawer";
import { Picker } from "@/components/ui/Picker";
import { Icon } from "@/components/ui/Icon";
import { useToast } from "@/components/ui/Toast";
import { useLayoutStore } from "@/lib/useLayout";
import { term } from "@/lib/terms";
import { NumberField } from "@/components/ui/NumberField";
import { TelecomPanel } from "@/components/calculators/TelecomPanel";
import { GROUPS, allInputs, calcById, inputBox, isTextInput, startValues, type CalcDefaults, type CalcInput, type Vals } from "@/lib/calculators";
import { saveCalculation } from "@/lib/tools/actions";

export type EngLite = { id: string; company_id: string; name: string; type_name: string | null; stage: string | null };
type Saved = { id: string; company_id: string; engagement_id: string | null; title: string; inputs: Vals; company_name?: string };

/** One calculator: color-coded inputs | drag bar | results (flip tiles, comparison, breakdown). Save To A Company. */
export function CalculatorView({ calcId, defaults, companies, engagements, saved, presetCompany }: {
  calcId: string; defaults: CalcDefaults; companies: { id: string; name: string }[]; engagements: EngLite[];
  saved?: Saved | null; presetCompany?: string | null;
}) {
  const calc = calcById(calcId)!;
  const inputs = allInputs(calc);
  const toRaw = (v: Vals) => Object.fromEntries(Object.entries(v).map(([k, x]) => [k, String(x)]));
  const [raw, setRaw] = useState<Record<string, string>>(() => toRaw(startValues(calc, defaults, saved?.inputs)));
  const [saving, setSaving] = useState<{ title: string; companyId: string | null; engagementId: string | null; asNew: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const router = useRouter(); const toast = useToast();
  const co = term("company"), eng = term("engagement");

  // Parsed values (numbers where the input is numeric).
  const vals = useMemo(() => {
    const v: Vals = {};
    for (const i of inputs) v[i.key] = isTextInput(i) ? raw[i.key] : Number(raw[i.key]) || 0;
    return v;
  }, [raw, inputs]);
  const r = useMemo(() => calc.run(vals, defaults), [calc, vals, defaults]);

  function setVal(k: string, value: string, select: boolean) {
    setRaw((cur) => {
      let next = { ...cur, [k]: value };
      if (calc.fix && select) next = toRaw(calc.fix({ ...vals, [k]: value }, k));
      return next;
    });
  }
  function commit(k: string) { // after leaving a number field: let the calculator tidy dependent values
    if (!calc.fix) return;
    setRaw((cur) => { const v: Vals = {}; for (const i of inputs) v[i.key] = isTextInput(i) ? cur[i.key] : Number(cur[i.key]) || 0; return toRaw(calc.fix!(v, k)); });
  }
  function pick(p: Vals) {
    let v = { ...vals, ...p };
    for (const k of Object.keys(p)) if (calc.fix) v = calc.fix(v, k);
    setRaw(toRaw(v));
  }

  // Drag bar between the inputs and the results (saved per user).
  const [split, saveSplit] = useLayoutStore<number>("split:tools", 440);
  const [live, setLive] = useState<number | null>(null);
  const box = useRef<HTMLDivElement>(null);
  function startDrag(e: React.PointerEvent<HTMLDivElement>) {
    e.preventDefault(); const bar = e.currentTarget; bar.setPointerCapture(e.pointerId); bar.classList.add("on");
    const x0 = box.current!.getBoundingClientRect().left, max = box.current!.clientWidth - 360; let w = split;
    const mv = (ev: PointerEvent) => { w = Math.min(Math.max(ev.clientX - x0, 300), max); setLive(w); };
    const up = () => { bar.classList.remove("on"); bar.removeEventListener("pointermove", mv); bar.removeEventListener("pointerup", up); saveSplit(w); setLive(null); };
    bar.addEventListener("pointermove", mv); bar.addEventListener("pointerup", up);
  }

  async function copy() {
    const text = [calc.name, "", ...r.kpis.map((k) => `${k.title}: ${k.value}${k.sub ? ` (${k.sub})` : ""}`), "", ...r.rows.map(([a, b]) => `${a}: ${b}`), "", r.how].join("\n");
    try { await navigator.clipboard.writeText(text); toast("Results Copied"); } catch { toast("Couldn't copy. Your browser blocked it.", true); }
  }

  // Save drawer: engagements of the picked company, the matching kind first.
  const matches = (e: EngLite) => !!calc.suggests && (e.type_name ?? "").toLowerCase() === calc.suggests.toLowerCase();
  const openSave = () => {
    const companyId = saved?.company_id ?? presetCompany ?? null;
    const m = engagements.find((e) => e.company_id === companyId && matches(e) && e.stage !== "Closed");
    setSaving({ title: saved?.title ?? calc.name, companyId, engagementId: saved ? saved.engagement_id : m?.id ?? null, asNew: !saved });
  };
  const companyEngs = saving?.companyId ? engagements.filter((e) => e.company_id === saving.companyId).sort((a, b) => Number(matches(b)) - Number(matches(a))) : [];
  async function doSave() {
    if (!saving?.companyId) return toast(`Pick ${co.singular === "Company" ? "a company" : `a ${co.inSentence}`} first.`, true);
    setBusy(true);
    const res = await saveCalculation({
      id: saving.asNew ? null : saved?.id ?? null, companyId: saving.companyId, engagementId: saving.engagementId, calcKey: calc.id, title: saving.title,
      inputs: vals, results: r.kpis.map((k) => ({ title: k.title, value: k.value })), summary: r.summary, annualValue: r.annualValue,
    });
    setBusy(false);
    if (!res.ok) return toast(res.error, true);
    const name = companies.find((c) => c.id === saving.companyId)?.name ?? co.singular;
    toast(res.status === "Recommended" ? `Added To ${name} As A Recommended Solution` : res.status === "Attached" ? `Saved To The ${eng.singular}` : `Saved To ${name}`);
    setSaving(null);
    router.replace(`/tools/${calc.id}?saved=${res.id}`);
    router.refresh();
  }

  const field = (i: CalcInput) => {
    if (i.show && !i.show(vals)) return null;
    const id = `c-${i.key}`;
    const label = <span className="tlab"><label className="fl" htmlFor={id}>{i.label}</label><InfoTip text={i.help} label={`What to enter: ${i.label}`} /></span>;
    if (i.unit === "select") return (
      <div className="field-row" key={i.key}>{label}
        <select id={id} className="sel" value={raw[i.key]} onChange={(e) => setVal(i.key, e.target.value, true)}>{i.options!.map((o) => <option key={o}>{o}</option>)}</select></div>
    );
    const max = i.key === "pays" ? Number(calc.fix?.({ ...vals, pays: 1e9 }, "probe").pays ?? 0) : null;
    const box = inputBox(i, max);
    return (
      <div className="field-row" key={i.key}>{label}
        <NumberField id={id} value={raw[i.key]} prefix={box.prefix} suffix={box.suffix} size={box.size} step={i.step} min={0}
          onChange={(x) => setVal(i.key, x, false)} onBlur={() => commit(i.key)} />
      </div>
    );
  };

  const barTotal = (r.bar ?? []).reduce((a, [x]) => a + Math.max(0, x), 0);
  const left = Math.round(live ?? split);

  return (
    <>
      <PageHeader crumb={<div className="crumb"><Link href="/tools">Tools</Link><span>/</span><span className="ell">{calc.name}</span></div>}
        title={calc.name} sub={calc.blurb}
        actions={<>
          <button className="btn" onClick={() => setRaw(toRaw(startValues(calc, defaults, saved?.inputs)))}>Reset</button>
          <button className="btn" onClick={copy}><Icon name="copy" />Copy Results</button>
          <button className="btn primary" onClick={openSave}><Icon name="building" />{saved ? "Save Changes" : `Save To A ${co.singular}`}</button>
        </>} />
      {saved && <p className="note" style={{ margin: "-6px 0 12px" }}>Saved calculation for <b>{saved.company_name ?? co.singular}</b>. Change the numbers and click Save Changes, or save it as a new one.</p>}

      <div className="split tsplit" ref={box} style={{ "--left": `${left}px` } as React.CSSProperties}>
        <div className="pane">
          <section className="card tabout" style={{ "--c": "var(--sl-yellow)" } as React.CSSProperties}>
            <details><summary><span className="ic-i">i</span>How This Calculator Works</summary>
              <dl><dt>What it answers</dt><dd>{calc.info.what}</dd><dt>Where to get the numbers</dt><dd>{calc.info.where}</dd><dt>How to read the results</dt><dd>{calc.info.read}</dd></dl>
              <p className="note">Tip: tap any result tile to flip it and see how that number is calculated. Point at the ⓘ next to a field to see what to enter.</p>
            </details>
          </section>
          <section className="card" style={{ "--c": "var(--sl-blue-soft)" } as React.CSSProperties}>
            <div className="c-h"><span className="dot" /><h3>Numbers</h3><span className="meta">Updates As You Type</span></div>
            {calc.custom === "telecom" ? <TelecomPanel raw={raw} set={(p) => setRaw((cur) => ({ ...cur, ...p }))} /> : <div className="tgrps">
              {calc.groups.map((g) => { const G = GROUPS[g.kind]; return (
                <fieldset className="tgrp" key={g.kind} style={{ "--g": G.color } as React.CSSProperties}>
                  <legend><span className="gdot" />{G.label}</legend>
                  <p className="gnote">{G.note}</p>
                  <div className="form-grid">{g.inputs.map(field)}</div>
                </fieldset>
              ); })}
            </div>}
          </section>
        </div>
        <div className="dragbar" onPointerDown={startDrag} title="Drag To Resize" role="separator" aria-orientation="vertical" />
        <div className="pane">
          <div className="tkpis">
            {r.kpis.map((k) => <KpiTile key={k.title} title={k.title} value={k.value} color={k.color} sub={k.sub} back={k.back} edge={k.group ? GROUPS[k.group].color : undefined} />)}
          </div>
          {r.compare && (
            <section className="card" style={{ "--c": "var(--sl-yellow)" } as React.CSSProperties}>
              <div className="c-h"><span className="dot" /><h3>{r.compare.title}</h3></div>
              {r.compare.note && <p className="note" style={{ margin: "-4px 0 10px" }}>{r.compare.note}</p>}
              <div className="cmpgrid">
                {r.compare.cols.map((c) => {
                  const inner = <>
                    <span className="cslot">{c.best && <span className="cbadge">Best Price</span>}</span>
                    <span className="cname">{c.name}</span><span className="chead">{c.head}</span><span className="csub">{c.sub ?? ""}</span>
                    <span className="crows">{c.rows.map(([a, b]) => <span key={a}><i>{a}</i><b>{b}</b></span>)}</span>
                    <span className="cfoot">{c.pick ? (c.sel ? "✓ Selected" : "Use This") : ""}</span>
                  </>;
                  const cls = `cmpcol ${c.sel ? "sel" : ""} ${c.best ? "best" : ""}`;
                  return c.pick ? <button key={c.name} type="button" className={cls} aria-pressed={!!c.sel} onClick={() => pick(c.pick!)}>{inner}</button> : <div key={c.name} className={cls}>{inner}</div>;
                })}
              </div>
            </section>
          )}
          <section className="card" style={{ "--c": "var(--sl-lime)" } as React.CSSProperties}>
            <div className="c-h"><span className="dot" /><h3>Breakdown</h3></div>
            {r.bar && barTotal > 0 && <>
              <div className="calc-bar">{r.bar.map(([x, c, l]) => <i key={l} style={{ width: `${(Math.max(0, x) / barTotal) * 100}%`, background: c }} />)}</div>
              <div className="tlegend">{r.bar.map(([x, c, l]) => <span key={l} style={{ "--lc": c } as React.CSSProperties}>{l} ${Math.round(x).toLocaleString("en-US")}</span>)}</div>
            </>}
            <div className="trows">{r.rows.map(([a, b, tot]) => <div key={a} className={tot ? "tot" : ""}><span>{a}</span><span>{b}</span></div>)}</div>
            <p className="note" style={{ marginTop: 10 }}>{r.how}</p>
          </section>
        </div>
      </div>

      {saving && (
        <Drawer title={saved && !saving.asNew ? "Save Changes" : `Save To A ${co.singular}`} onClose={() => setSaving(null)}
          footer={<>
            <button className="btn ghost" onClick={() => setSaving(null)}>Cancel</button>
            <button className="btn primary" disabled={busy || !saving.companyId} onClick={doSave}>{busy ? "Saving…" : "Save"}</button></>}>
          <div className="form-grid">
            <div className="field-row full"><label className="fl" htmlFor="sv-title">Name</label>
              <input id="sv-title" className="inp" value={saving.title} onChange={(e) => setSaving({ ...saving, title: e.target.value })} /></div>
            <div className="field-row full"><label className="fl" htmlFor="sv-co">{co.singular}</label>
              <Picker id="sv-co" value={saving.companyId} allowEmpty={false} placeholder={`Search ${co.plural}`} options={companies.map((c) => ({ value: c.id, label: c.name }))}
                onChange={(v) => { const m = engagements.find((e) => e.company_id === v && matches(e) && e.stage !== "Closed"); setSaving({ ...saving, companyId: v, engagementId: m?.id ?? null }); }} /></div>
            {saving.companyId && <div className="field-row full"><label className="fl" htmlFor="sv-eng">{eng.singular}</label>
              <select id="sv-eng" className="sel" value={saving.engagementId ?? ""} onChange={(e) => setSaving({ ...saving, engagementId: e.target.value || null })}>
                <option value="">{calc.suggests ? "None: add as a Recommended Solution" : `None: just save to the ${co.inSentence}`}</option>
                {companyEngs.map((e) => <option key={e.id} value={e.id}>{e.name}{e.type_name ? ` (${e.type_name})` : ""}</option>)}
              </select></div>}
            {saved && <label className="check full"><input type="checkbox" checked={saving.asNew} onChange={(e) => setSaving({ ...saving, asNew: e.target.checked })} />Save As A New Calculation (Keep The Old One)</label>}
          </div>
          <div className="sect" style={{ marginTop: 14 }}>
            <p className="note">
              {!saving.companyId ? `Pick the ${co.inSentence} this is for.`
                : saving.engagementId ? `It will be attached to that ${eng.inSentence} and show on its Overview.`
                : calc.suggests ? <>No {calc.suggests} {eng.inSentence} picked, so it goes on the {co.inSentence}&apos;s profile as a <b>Recommended Solution</b>, a lead you can turn into an {eng.inSentence} with one click.</>
                : `It will be saved on the ${co.inSentence}'s profile for reference.`}
            </p>
            <p className="note" style={{ marginTop: 6 }}><b>{r.summary}</b></p>
          </div>
        </Drawer>
      )}
    </>
  );
}
