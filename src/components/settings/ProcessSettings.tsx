"use client";
import "@/components/engagement-flow/flow.css";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Help } from "@/components/ui/Help";
import { Modal } from "@/components/ui/Modal";
import { ActionMenu } from "@/components/ui/ActionMenu";
import { Icon } from "@/components/ui/Icon";
import { useToast } from "@/components/ui/Toast";
import { saveProcessSteps } from "@/lib/engagementFlowActions";
import { customKey, isAutoItem, isDefault, type ProcessStep } from "@/lib/process";
import { term } from "@/lib/terms";
import { STAGES } from "@/lib/types";

/** Settings → Your Process: the steps every engagement goes through, shown on its Next Step card. */
export function ProcessSettings({ steps: saved }: { steps: ProcessStep[] }) {
  const router = useRouter(); const toast = useToast();
  const [edit, setEdit] = useState<ProcessStep[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const E = term("engagement");
  const steps = edit ?? saved;
  const custom = !isDefault(saved);

  async function save(next: ProcessStep[] | null) {
    setBusy(true);
    const r = await saveProcessSteps(next);
    setBusy(false);
    if (!r.ok) return toast(r.error, true);
    toast(next ? "Process Saved" : "Process Reset To Default"); setEdit(null); setConfirmReset(false); router.refresh();
  }
  const upd = (fn: (s: ProcessStep[]) => ProcessStep[]) => setEdit((e) => fn(structuredClone(e ?? saved)));
  const move = <T,>(a: T[], i: number, d: number) => { const j = i + d; if (j < 0 || j >= a.length) return; [a[i], a[j]] = [a[j], a[i]]; };
  const allKeys = () => steps.flatMap((s) => [s.key, ...s.items.map((x) => x.key)]);

  return (
    <>
      <div className="set-h">
        <div><h2>Your Process <Help label="About Your Process">Every {E.inSentence} follows these steps. The current one shows on the {E.inSentence}&apos;s Next Step card. Items marked &quot;Ticks Itself Off&quot; are checked automatically when the portal sees them happen; the rest you tick by hand.</Help></h2>
          <p>{steps.length} Steps · {custom ? "Customized" : "Built-In Default"}</p></div>
        <div className="set-acts">
          {edit ? <>
            <button className="btn" onClick={() => setEdit(null)} disabled={busy}>Cancel</button>
            <button className="btn primary" onClick={() => save(edit)} disabled={busy}><Icon name="check" />{busy ? "Saving…" : "Save Steps"}</button>
          </> : <>
            <button className="btn primary shimmer" onClick={() => setEdit(structuredClone(saved))}><Icon name="edit" />Edit Steps</button>
            <ActionMenu label="More Process Options" items={[{ label: "Reset To Default", icon: <Icon name="refresh" />, disabled: !custom, title: custom ? undefined : "Already the default", onSelect: () => setConfirmReset(true) }]} />
          </>}
        </div>
      </div>

      {!edit && <div className="yp">
        {steps.map((s, i) => (
          <details key={s.key} open={i < 2}>
            <summary><span className="n">{i + 1}</span><span className="nm">{s.name}</span><span className="pill p-mute">Stage: {s.stage}</span></summary>
            <ul>{s.items.map((x) => <li key={x.key}>{x.label}{isAutoItem(x.key) && <span className="ns-auto"> · Ticks Itself Off</span>}</li>)}</ul>
          </details>
        ))}
      </div>}

      {edit && <div className="yp-ed">
        {edit.map((s, i) => (
          <section key={s.key} className="yp-step">
            <div className="yp-head">
              <span className="pill p-gold" style={{ alignSelf: "center" }}>{i + 1}</span>
              <div className="field-row"><label className="fl" htmlFor={`yp-n-${s.key}`}>Step Name</label>
                <textarea id={`yp-n-${s.key}`} className="inp yp-grow" rows={1} value={s.name} onChange={(e) => upd((a) => { a[i].name = e.target.value.replace(/\n/g, " "); return a; })} /></div>
              <div className="field-row"><label className="fl" htmlFor={`yp-s-${s.key}`}>Stage</label>
                <select id={`yp-s-${s.key}`} className="sel" value={s.stage} onChange={(e) => upd((a) => { a[i].stage = e.target.value as ProcessStep["stage"]; return a; })}>{STAGES.map((x) => <option key={x}>{x}</option>)}</select></div>
              <div className="yp-btns">
                <button type="button" className="kebab" title="Move Up" aria-label={`Move ${s.name} Up`} disabled={i === 0} onClick={() => upd((a) => { move(a, i, -1); return a; })}><Icon name="chevUp" /></button>
                <button type="button" className="kebab" title="Move Down" aria-label={`Move ${s.name} Down`} disabled={i === edit.length - 1} onClick={() => upd((a) => { move(a, i, 1); return a; })}><Icon name="chevDown" /></button>
                <button type="button" className="kebab" title="Remove Step" aria-label={`Remove ${s.name}`} disabled={edit.length <= 1} onClick={() => upd((a) => a.filter((_, j) => j !== i))}><Icon name="trash" /></button>
              </div>
            </div>
            {s.items.map((x, j) => (
              <div key={x.key} className="yp-item">
                <textarea className="inp yp-grow" rows={1} aria-label={`Step ${i + 1} Item ${j + 1}`} value={x.label} onChange={(e) => upd((a) => { a[i].items[j].label = e.target.value.replace(/\n/g, " "); return a; })} />
                <span className="meta">
                  {isAutoItem(x.key) && <span className="pill p-done" title="Checked automatically when the portal sees it happen">Auto</span>}
                  <button type="button" className="kebab" title="Move Up" aria-label={`Move ${x.label} Up`} disabled={j === 0} onClick={() => upd((a) => { move(a[i].items, j, -1); return a; })}><Icon name="chevUp" /></button>
                  <button type="button" className="kebab" title="Move Down" aria-label={`Move ${x.label} Down`} disabled={j === s.items.length - 1} onClick={() => upd((a) => { move(a[i].items, j, 1); return a; })}><Icon name="chevDown" /></button>
                  <button type="button" className="kebab" title="Remove Item" aria-label={`Remove ${x.label}`} onClick={() => upd((a) => { a[i].items.splice(j, 1); return a; })}><Icon name="trash" /></button>
                </span>
              </div>
            ))}
            <div><button type="button" className="btn sm" onClick={() => upd((a) => { a[i].items.push({ key: customKey(allKeys()), label: "New Item" }); return a; })}><Icon name="plus" />Add Item</button></div>
          </section>
        ))}
        <div><button type="button" className="btn" onClick={() => upd((a) => [...a, { key: customKey(allKeys()), name: "New Step", stage: a[a.length - 1]?.stage ?? "Lead", items: [] }])}><Icon name="plus" />Add Step</button></div>
      </div>}

      {confirmReset && <Modal title="Reset To Default" onClose={() => setConfirmReset(false)} footer={<>
        <button className="btn" onClick={() => setConfirmReset(false)}>Cancel</button>
        <button className="btn primary" disabled={busy} onClick={() => save(null)}>{busy ? "Resetting…" : "Reset"}</button>
      </>}><p style={{ margin: 0 }}>Go back to the built-in 8 steps? Your renamed and added items are removed. Ticks already made on {E.inSentencePlural} stay.</p></Modal>}
    </>
  );
}
