"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Help } from "@/components/ui/Help";
import { Icon } from "@/components/ui/Icon";
import { ActionMenu } from "@/components/ui/ActionMenu";
import { NumberField } from "@/components/ui/NumberField";
import { useToast } from "@/components/ui/Toast";
import { useLayoutStore } from "@/lib/useLayout";
import { term } from "@/lib/terms";
import { TelecomPanel } from "@/components/calculators/TelecomPanel";
import { allInputs, inputBox, isTextInput, money, type Calculator, type CalcInput, type Vals } from "@/lib/calculators";
import { fmtInput, prefilledValues, runCalc, type Prefill } from "@/lib/engagement-v2/calcModel";
import { formatNotes, listToText } from "@/lib/engagement-v2/formatNotes";
import { saveEngagementCalc } from "@/lib/engagement-v2/calcActions";
import type { CalcRow, CalcTabData } from "@/lib/engagement-v2/calcData";

/** Counts up to a number (respects reduced motion). */
function useCountUp(target: number) {
  const [v, setV] = useState(target);
  const from = useRef(target);
  useEffect(() => {
    if (typeof window === "undefined" || matchMedia("(prefers-reduced-motion: reduce)").matches) { setV(target); from.current = target; return; }
    const a = from.current, t0 = performance.now(), dur = 600;
    let raf = 0;
    const step = (t: number) => { const k = Math.min(1, (t - t0) / dur), e = 1 - (1 - k) ** 3; setV(a + (target - a) * e); if (k < 1) raf = requestAnimationFrame(step); else from.current = target; };
    raf = requestAnimationFrame(step);
    return () => { cancelAnimationFrame(raf); from.current = target; };
  }, [target]);
  return v;
}

const toRaw = (v: Vals) => Object.fromEntries(Object.entries(v).map(([k, x]) => [k, String(x)]));

/**
 * One calculator: inputs (prefilled, with where-it-came-from chips) | drag bar | live results.
 * Below: Label and Features & Notes (pasted text on the left, the clean list on the right).
 */
export function CalcWorkbench({ calc, data, prefill, editing, onSaved, onNew }: {
  calc: Calculator; data: CalcTabData; prefill: Prefill; editing: CalcRow | null;
  onSaved: (id: string) => void; onNew: () => void;
}) {
  const router = useRouter();
  const toast = useToast();
  const inputs = allInputs(calc);
  // A saved calculation opens with its own numbers; a new one starts from what we know (prefill) over the defaults.
  const start = () => toRaw(editing ? runCalc(calc, editing.inputs, data.defaults).values : prefilledValues(calc, data.defaults, prefill));
  const [raw, setRaw] = useState<Record<string, string>>(start);
  const [label, setLabel] = useState(editing?.label ?? "");
  const [notesRaw, setNotesRaw] = useState(editing?.notes_raw ?? "");
  const [cleanText, setCleanText] = useState(listToText(editing?.notes_list ?? []));
  const [cleanEdited, setCleanEdited] = useState(!!editing?.notes_list?.length && formatNotes(editing?.notes_raw ?? "").join("\n") !== (editing?.notes_list ?? []).join("\n"));
  const [busy, setBusy] = useState<string | null>(null);
  const [pane, setPane] = useState<"a" | "b">("a");
  const eng = term("engagement"), fnd = term("finding"), prop = term("proposal");

  const vals = useMemo(() => {
    const v: Vals = {};
    for (const i of inputs) v[i.key] = isTextInput(i) ? raw[i.key] : Number(raw[i.key]) || 0;
    return v;
  }, [raw, inputs]);
  const r = useMemo(() => runCalc(calc, vals, data.defaults), [calc, vals, data.defaults]);
  const yr = useCountUp(Math.round(r.yearly));
  const clean = useMemo(() => cleanText.split("\n").map((x) => x.trim()).filter(Boolean), [cleanText]);

  function setVal(k: string, value: string, select: boolean) {
    setRaw((cur) => {
      const next = { ...cur, [k]: value };
      if (calc.fix && select) return toRaw(calc.fix({ ...vals, [k]: value }, k));
      return next;
    });
  }
  function commit(k: string) {
    if (!calc.fix) return;
    setRaw((cur) => { const v: Vals = {}; for (const i of inputs) v[i.key] = isTextInput(i) ? cur[i.key] : Number(cur[i.key]) || 0; return toRaw(calc.fix!(v, k)); });
  }
  const tidy = () => { if (!cleanEdited) setCleanText(listToText(formatNotes(notesRaw))); };

  // Drag bar (saved per user).
  const [split, saveSplit] = useLayoutStore<number>("split:engagement-calc", 0);
  const [live, setLive] = useState<number | null>(null);
  const box = useRef<HTMLDivElement>(null);
  function startDrag(e: React.PointerEvent<HTMLDivElement>) {
    e.preventDefault(); const bar = e.currentTarget; bar.setPointerCapture(e.pointerId); bar.classList.add("on");
    const rect = box.current!.getBoundingClientRect(), max = rect.width - 320; let w = split || rect.width * 0.47;
    const mv = (ev: PointerEvent) => { w = Math.min(Math.max(ev.clientX - rect.left, 340), max); setLive(w); };
    const up = () => { bar.classList.remove("on"); bar.removeEventListener("pointermove", mv); bar.removeEventListener("pointerup", up); saveSplit(Math.round(w)); setLive(null); };
    bar.addEventListener("pointermove", mv); bar.addEventListener("pointerup", up);
  }
  const left = live ?? split;

  async function save(mode: "only" | "finding" | "proposal") {
    setBusy(mode);
    const notesList = cleanEdited ? clean : formatNotes(notesRaw);
    const res = await saveEngagementCalc({ id: editing?.id ?? null, engagementId: data.engagementId, calcKey: calc.id, label, inputs: vals, notesRaw, notesList, mode });
    setBusy(null);
    if (!res.ok) { toast(res.error, true); return; }
    setCleanText(listToText(res.notesList));
    toast(mode === "finding" ? `Saved As A ${fnd.singular} · ${money(r.yearly)}/yr` : mode === "proposal" ? `Added To ${prop.singular} ${res.proposalNumber ?? ""}`.trim() : "Saved To Saved Calculations");
    onSaved(res.id);
    router.refresh();
  }
  async function copy() {
    const text = [label || calc.name, `Yearly savings: ${money(r.yearly)}`, ...r.result.rows.map(([a, b]) => `${a}: ${b}`), ...(clean.length ? ["", ...clean.map((x) => `• ${x}`)] : [])].join("\n");
    try { await navigator.clipboard.writeText(text); toast("Results Copied"); } catch { toast("Couldn't copy. Your browser blocked it.", true); }
  }

  /** Where a prefilled number came from (turns amber once edited). */
  const chipFor = (i: CalcInput) => {
    const hit = prefill[i.key];
    if (!hit) return null;
    const edited = String(hit.value) !== String(raw[i.key]);
    return <span className={`cx-from ${edited ? "edited" : ""}`} title={edited ? `Edited (was ${fmtInput(i, hit.value)}). ${hit.source}` : hit.source}>{edited ? `✎ Edited · was ${fmtInput(i, hit.value)}` : `⛁ ${hit.source}`}</span>;
  };
  const field = (i: CalcInput) => {
    if (i.show && !i.show(vals)) return null;
    const id = `cx-${calc.id}-${i.key}`;
    const chip = chipFor(i);
    if (i.unit === "select") return (
      <div className="field-row" key={i.key}>
        <label className="fl" htmlFor={id}>{i.label}</label>
        <select id={id} className="sel" value={raw[i.key]} onChange={(e) => setVal(i.key, e.target.value, true)}>{i.options!.map((o) => <option key={o}>{o}</option>)}</select>
        <span className="cx-hint">{chip}</span>
      </div>
    );
    const b = inputBox(i);
    return (
      <div className="field-row" key={i.key}>
        <label className="fl" htmlFor={id} title={i.help}>{i.label}</label>
        <NumberField id={id} value={raw[i.key] ?? ""} prefix={b.prefix} suffix={b.suffix} size={b.size} step={i.step} min={0}
          onChange={(x) => setVal(i.key, x, false)} onBlur={() => commit(i.key)} aria-describedby={chip ? `${id}-h` : undefined} />
        <span className="cx-hint" id={`${id}-h`}>{chip}</span>
      </div>
    );
  };

  const max = Math.max(r.now, r.after, 1);
  const lower = r.now ? Math.round((r.monthlySavings / r.now) * 100) : 0;
  const share = r.yearly * data.sharePct / 100;

  return (
    <>
      <div className="ptabs chips cx-tabs" role="tablist" aria-label="Calculator Panes">
        <button type="button" role="tab" aria-selected={pane === "a"} className={`btn sm ${pane === "a" ? "on" : ""}`} onClick={() => setPane("a")}>Inputs</button>
        <button type="button" role="tab" aria-selected={pane === "b"} className={`btn sm ${pane === "b" ? "on" : ""}`} onClick={() => setPane("b")}>Results · {money(r.yearly)}/yr</button>
      </div>
      <div className="split cx-split" ref={box} style={left ? ({ "--left": `${Math.round(left)}px` } as React.CSSProperties) : undefined}>
        <div className={`pane ${pane === "a" ? "show" : ""}`}>
          <section className="card" style={{ "--c": calc.color } as React.CSSProperties}>
            <div className="c-h">
              <span className="cx-ico" style={{ "--c": calc.color } as React.CSSProperties}><Icon name={calc.icon} /></span>
              <h3 title={calc.name}>{editing ? editing.label || editing.title : calc.name}</h3>
              <Help label="About These Numbers">Blue chips show numbers filled in from the company profile, Discovery answers or bills. Change any number and the chip turns amber so you know it was edited. {calc.info.where}</Help>
              {editing && <button type="button" className="btn sm ghost" onClick={onNew}>New</button>}
              <button type="button" className="btn sm ghost" onClick={() => setRaw(start())}>Reset</button>
            </div>
            {calc.custom === "telecom"
              ? <TelecomPanel raw={raw} set={(p) => setRaw((cur) => ({ ...cur, ...p }))} chips={Object.fromEntries(inputs.filter((i) => prefill[i.key]).map((i) => [i.key, chipFor(i)]))} />
              : <div className="form-grid cx-fg">{inputs.map(field)}</div>}
            <div className="cx-how"><span className="cx-eyebrow">How It&apos;s Figured</span><span className="cx-mono">{calc.formula ?? calc.info.read}</span></div>
          </section>
        </div>
        <div className="dragbar" onPointerDown={startDrag} onDoubleClick={() => saveSplit(0)} title="Drag To Resize, Double-Click To Reset" role="separator" aria-orientation="vertical" aria-label="Drag To Resize" />
        <div className={`pane ${pane === "b" ? "show" : ""}`}>
          <section className="card cx-res" style={{ "--c": "var(--sl-lime)" } as React.CSSProperties} aria-live="polite">
            <div className="c-h"><span className="dot" /><h3>Results</h3><span className="meta">Live</span></div>
            <div>
              <div className="cx-eyebrow">Yearly Savings</div>
              <div className="cx-yr">{money(yr)}</div>
              <div className="note">{money(r.monthlySavings)} a month · {lower}% lower</div>
            </div>
            <div>
              <div className="cx-bars" role="img" aria-label={`Monthly cost today ${money(r.now)}, after ${money(r.after)}`}>
                <div className="cx-bar"><b>{money(r.now)}</b><i style={{ height: `${(r.now / max) * 80}%`, "--bc": "var(--sl-red)" } as React.CSSProperties} /></div>
                <div className="cx-bar"><b>{money(r.after)}</b><i style={{ height: `${(r.after / max) * 80}%`, "--bc": "var(--sl-lime)" } as React.CSSProperties} /></div>
              </div>
              <div className="cx-barl" style={{ marginTop: 6 }}><span>Today / Mo</span><span>After / Mo</span></div>
            </div>
            <div className="cx-brk">{r.result.rows.map(([a, b, tot]) => <div key={a} className={tot ? "tot" : ""}><span>{a}</span><b>{b}</b></div>)}</div>
            <div className="cx-internal">◆ Your {+data.sharePct.toFixed(1)}% Share: {money(share)} / yr
              <Help label="About Your Share">Internal only. Never shown to the client. Uses this {eng.inSentence}&apos;s contingency %.</Help></div>
            <div className="cx-btns">
              <button type="button" className="btn primary" disabled={!!busy} onClick={() => save("finding")} title={`Saves the calculation and creates a ${fnd.inSentence} that counts toward Savings Found`}>{busy === "finding" ? "Saving…" : `Save As ${fnd.singular}`}</button>
              <button type="button" className="btn" disabled={!!busy} onClick={() => save("proposal")} title={`Adds a line to the draft ${prop.inSentence}${data.draftProposal?.number ? ` ${data.draftProposal.number}` : " (makes one if needed)"}`}>{busy === "proposal" ? "Adding…" : `Add To ${prop.singular}`}</button>
              <ActionMenu label="More Calculation Actions" items={[
                { label: "Save Calculation Only", onSelect: () => save("only"), title: "A working note in Saved Calculations" },
                { label: "Copy Results", onSelect: copy },
              ]} />
            </div>
          </section>
        </div>
      </div>
      <section className="card" style={{ "--c": "var(--sl-blue-soft)" } as React.CSSProperties}>
        <div className="c-h"><span className="dot" /><h3>Label &amp; Features</h3>
          <Help label="About Label And Features">Name this calculation (e.g. a carrier and plan) and paste the plan&apos;s features from a web page, quote or email. On save they&apos;re tidied into a clean list (the original is kept). Lists line up side by side when you compare options.</Help></div>
        <div className="field-row cx-label">
          <label className="fl" htmlFor={`cx-label-${calc.id}`}>Label</label>
          <input id={`cx-label-${calc.id}`} className="inp" value={label} maxLength={200} placeholder="e.g. Verizon · Business Unlimited Quote" onChange={(e) => setLabel(e.target.value)} spellCheck />
        </div>
        <div className="cx-notes" style={{ marginTop: 12 }}>
          <div>
            <div className="cx-colhead"><label className="fl" htmlFor={`cx-raw-${calc.id}`}>Features &amp; Notes (Paste)</label><span className="note">Original Kept</span></div>
            <textarea id={`cx-raw-${calc.id}`} value={notesRaw} spellCheck placeholder={"Paste from the carrier's page, a quote or an email.\n• Unlimited talk & text\n• 50gb hotspot  Learn more ›"}
              onChange={(e) => setNotesRaw(e.target.value)} onBlur={tidy} />
          </div>
          <div>
            <div className="cx-colhead"><label className="fl" htmlFor={`cx-clean-${calc.id}`}>Clean List</label>
              <span className="cx-btns">
                {cleanEdited && <button type="button" className="btn sm ghost" onClick={() => { setCleanEdited(false); setCleanText(listToText(formatNotes(notesRaw))); }}>Re-Tidy From Original</button>}
                {!cleanEdited && <button type="button" className="btn sm ghost" onClick={tidy}>Tidy Now</button>}
              </span></div>
            <textarea id={`cx-clean-${calc.id}`} value={cleanText} spellCheck placeholder="The clean list shows here. Edit it if you like: one item per line."
              onChange={(e) => { setCleanText(e.target.value); setCleanEdited(true); }} />
          </div>
        </div>
      </section>
    </>
  );
}
