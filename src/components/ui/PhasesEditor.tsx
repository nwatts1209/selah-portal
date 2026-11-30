"use client";
import { Icon } from "./Icon";
import type { ServicePhase } from "@/lib/types";

/** Editor for a service's scope phases: name, start / end week, steps (one per line). Add, remove, reorder. */
export function PhasesEditor({ id, value, onChange }: { id: string; value: ServicePhase[] | null | undefined; onChange: (v: ServicePhase[]) => void }) {
  const list = value ?? [];
  const up = (i: number, patch: Partial<ServicePhase> & { stepsText?: string }) => {
    const { stepsText, ...rest } = patch;
    onChange(list.map((p, j) => (j === i ? { ...p, ...rest, ...(stepsText !== undefined ? { steps: stepsText.split("\n") } : {}) } : p)));
  };
  const move = (i: number, d: number) => { const j = i + d; if (j < 0 || j >= list.length) return; const a = [...list]; [a[i], a[j]] = [a[j], a[i]]; onChange(a); };
  const last = list[list.length - 1];
  return (
    <div className="phed" id={id}>
      {list.length === 0 && <p className="note" style={{ margin: 0 }}>No phases yet. Add one for each stage of the work.</p>}
      {list.map((p, i) => (
        <div key={i} className="phed-row">
          <span className="phed-num" aria-hidden="true">{i + 1}</span>
          <div className="phed-fields">
            <div className="field-row phed-name"><label className="fl" htmlFor={`${id}-n${i}`}>Phase Name</label><input id={`${id}-n${i}`} className="inp" value={p.name} onChange={(e) => up(i, { name: e.target.value })} /></div>
            <div className="field-row phed-wk"><label className="fl" htmlFor={`${id}-s${i}`}>Start Week</label><input id={`${id}-s${i}`} className="inp" type="number" min={0} value={p.start_week} onChange={(e) => up(i, { start_week: Number(e.target.value) || 0 })} /></div>
            <div className="field-row phed-wk"><label className="fl" htmlFor={`${id}-e${i}`}>End Week</label><input id={`${id}-e${i}`} className="inp" type="number" min={0} value={p.end_week} onChange={(e) => up(i, { end_week: Number(e.target.value) || 0 })} /></div>
            <div className="field-row phed-steps"><label className="fl" htmlFor={`${id}-t${i}`}>Steps (One Per Line)</label><textarea id={`${id}-t${i}`} className="inp" value={p.steps.join("\n")} onChange={(e) => up(i, { stepsText: e.target.value })} /></div>
          </div>
          <div className="phed-tools">
            <button type="button" className="btn icon sm ghost" title="Move Up" aria-label={`Move Phase ${i + 1} Up`} disabled={i === 0} onClick={() => move(i, -1)}><Icon name="chevUp" /></button>
            <button type="button" className="btn icon sm ghost" title="Move Down" aria-label={`Move Phase ${i + 1} Down`} disabled={i === list.length - 1} onClick={() => move(i, 1)}><Icon name="chevDown" /></button>
            <button type="button" className="btn icon sm ghost danger" title="Remove Phase" aria-label={`Remove Phase ${i + 1}`} onClick={() => onChange(list.filter((_, j) => j !== i))}><Icon name="trash" /></button>
          </div>
        </div>
      ))}
      <div><button type="button" className="btn sm" onClick={() => onChange([...list, { name: "", start_week: last?.end_week ?? 0, end_week: (last?.end_week ?? 0) + 1, steps: [] }])}><Icon name="plus" />Add Phase</button></div>
    </div>
  );
}
