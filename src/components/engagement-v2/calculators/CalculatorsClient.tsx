"use client";
import "./calculators.css";
import "@/components/portal/choices.css";
import { useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { DataTable, type Column } from "@/components/ui/DataTable";
import { ActionMenu } from "@/components/ui/ActionMenu";
import { DeleteConfirm } from "@/components/ui/DeleteConfirm";
import { Icon } from "@/components/ui/Icon";
import { Help } from "@/components/ui/Help";
import { useToast } from "@/components/ui/Toast";
import { term } from "@/lib/terms";
import { calcById, money } from "@/lib/calculators";
import { engagementCalcs, resolveCalcKey, splitLabel } from "@/lib/engagement-v2/calcModel";
import { canCompare, looksCurrent, savingsVsCurrent } from "@/lib/engagement-v2/calcCompare";
import { duplicateEngagementCalc, saveEngagementCalc } from "@/lib/engagement-v2/calcActions";
import { deleteCalculation } from "@/lib/tools/actions";
import type { CalcRow, CalcTabData, ComparisonRow } from "@/lib/engagement-v2/calcData";
import { CalcWorkbench } from "./CalcWorkbench";
import { CompareView, type CompareState } from "./CompareView";

const shortDate = (d: string) => new Date(d).toLocaleDateString("en-US", { month: "short", day: "numeric" });
const usedIn = (r: CalcRow) => [r.finding ? `${term("finding").singular}: ${r.finding.title}` : "", r.proposal ? `${term("proposal").singular} ${r.proposal.number ?? ""}`.trim() : ""].filter(Boolean).join(" · ") || "—";

/** Engagement → Calculators: pick a calculator, work it, save it; compare saved ones and send the choice to the client. */
export function CalculatorsClient({ data }: { data: CalcTabData }) {
  const router = useRouter();
  const toast = useToast();
  const calcs = engagementCalcs();
  const [editId, setEditId] = useState<string | null>(null);
  const params = useSearchParams();
  const linked = resolveCalcKey(params.get("calc")); // deep links from Discovery: ?tab=calculators&calc=labor
  const [calcKey, setCalcKey] = useState<string>(linked ?? calcs[0]?.id ?? "telecom");
  const [seenLink, setSeenLink] = useState(linked);
  if (linked !== seenLink) { setSeenLink(linked); if (linked) { setCalcKey(linked); setEditId(null); } }
  const [cmp, setCmp] = useState<CompareState | null>(null);
  const [del, setDel] = useState<CalcRow | null>(null);
  const calc = calcById(calcKey)!;
  const editing = data.calcs.find((c) => c.id === editId && c.calc_key === calcKey) ?? null;
  const savedKeys = new Set(data.calcs.map((c) => c.calc_key));

  function open(r: CalcRow) {
    if (!calcById(r.calc_key)) return toast("That calculator isn't on this tab. Open it from Tools.", true);
    setCalcKey(r.calc_key); setEditId(r.id);
    requestAnimationFrame(() => document.getElementById("cx-top")?.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" }));
  }
  async function duplicate(r: CalcRow) {
    const res = await duplicateEngagementCalc(r.id);
    if (!res.ok) return toast(res.error, true);
    toast("Duplicated"); router.refresh();
  }
  function startCompare(rows: CalcRow[], existing?: ComparisonRow) {
    const base = existing?.base_id ?? rows.find((x) => looksCurrent(x.label || x.title))?.id ?? rows[0].id;
    setCmp({ id: existing?.id ?? null, ids: rows.map((x) => x.id), baseId: base, recId: existing?.recommended_id ?? null });
    requestAnimationFrame(() => document.getElementById("cx-compare")?.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" }));
  }
  async function addManyToProposal(rows: CalcRow[], clear: () => void) {
    let n = 0, num: string | null | undefined = null;
    for (const r of rows) {
      const res = await saveEngagementCalc({ id: r.id, engagementId: data.engagementId, calcKey: r.calc_key, label: r.label ?? "", inputs: r.inputs, notesRaw: r.notes_raw ?? "", notesList: r.notes_list, mode: "proposal" });
      if (!res.ok) { toast(res.error, true); break; }
      n++; num = res.proposalNumber;
    }
    if (n) { toast(`Added ${n} to ${term("proposal").singular} ${num ?? ""}`.trim()); clear(); router.refresh(); }
  }

  const cmpRows = cmp ? cmp.ids.map((id) => data.calcs.find((c) => c.id === id)).filter((c): c is CalcRow => !!c) : [];
  const cmpCalc = cmpRows[0] ? calcById(cmpRows[0].calc_key) : null;
  const cmpRow = cmp?.id ? data.comparisons.find((c) => c.id === cmp.id) ?? null : null;

  // Quotes show what they save against the Current plan of the same calculator (as in the approved mockup).
  const vsCur = useMemo(() => savingsVsCurrent(data.calcs.map((c) => ({ id: c.id, calc_key: c.calc_key, label: c.label || c.title, inputs: c.inputs })), data.defaults,
    data.comparisons.map((c) => c.base_id).filter((x): x is string => !!x)), [data.calcs, data.comparisons, data.defaults]);
  const savingsOf = (r: CalcRow) => vsCur.get(r.id) ?? r.annual_value ?? 0;

  const columns = useMemo<Column<CalcRow>[]>(() => [
    { key: "label", label: "Calculation", width: 3, text: (r) => r.label || r.title, render: (r) => <b>{r.label || r.title}</b> },
    { key: "calc", label: "Calculator", width: 2, text: (r) => calcById(r.calc_key)?.name ?? r.calc_key },
    { key: "annual_value", label: "Savings / Yr", width: 1.4, numeric: true, sortValue: (r) => savingsOf(r), text: (r) => `${money(savingsOf(r))}${vsCur.has(r.id) ? " vs Current" : ""}`,
      render: (r) => <b style={{ color: savingsOf(r) < 0 ? "var(--sl-red)" : "var(--sl-yellow-ink)" }}>{money(savingsOf(r))}</b> },
    { key: "used", label: "Used In", width: 2, text: usedIn, render: (r) => <span className="cx-used" title={usedIn(r)}>{usedIn(r)}</span> },
    { key: "created_at", label: "Saved", width: 1.1, sortValue: (r) => r.created_at, text: (r) => shortDate(r.created_at), render: (r) => <span className="cx-mono" style={{ fontSize: 12 }}>{shortDate(r.created_at)}</span> },
    { key: "act", label: "Actions", width: 0.9, text: () => "", render: (r) => (
      <span onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}>
        <ActionMenu label={`Actions For ${r.label || r.title}`} items={[
          { label: "Open", onSelect: () => open(r) },
          { label: "Duplicate", onSelect: () => duplicate(r) },
          { label: "Delete", danger: true, onSelect: () => setDel(r) },
        ]} />
      </span>
    ) },
  ], [vsCur]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="cx">
      <div className="cx-grid" id="cx-top" aria-label="Calculators">
        {calcs.map((c) => (
          <button key={c.id} type="button" className={`cx-pick ${c.id === calcKey ? "on" : ""}`} style={{ "--c": c.color } as React.CSSProperties}
            aria-pressed={c.id === calcKey} onClick={() => { setCalcKey(c.id); setEditId(null); }}>
            <span className="top"><span className="cx-ico"><Icon name={c.icon} /></span>{savedKeys.has(c.id) && <span className="pill p-done">Saved</span>}</span>
            <b title={c.name}>{c.name}</b>
            <small>{c.blurb}</small>
          </button>
        ))}
      </div>

      <CalcWorkbench key={`${calcKey}:${editId ?? "new"}`} calc={calc} data={data} prefill={data.prefill[calcKey] ?? {}} editing={editing}
        onSaved={(id) => setEditId(id)} onNew={() => setEditId(null)} />

      {data.comparisons.length > 0 && (
        <section className="cx-sec" aria-label="Saved Comparisons">
          <div className="c-h"><span className="dot" /><h3>Saved Comparisons</h3></div>
          <div className="cx-cmplist">
            {data.comparisons.map((c) => {
              const rows = c.calc_ids.map((id) => data.calcs.find((x) => x.id === id)).filter((x): x is CalcRow => !!x);
              const chosen = rows.find((x) => x.id === c.chosen_id);
              return (
                <div key={c.id} className="cx-cmprow">
                  <span><b>{c.title || calcById(c.calc_key)?.name}</b> <small>· {rows.length} options · {calcById(c.calc_key)?.name}</small></span>
                  {c.chosen_id ? <span className="pill p-done">{data.clientName} Chose {chosen ? splitLabel(chosen.label || chosen.title).name : "One"}</span>
                    : c.sent_at ? <span className="pill p-att">Waiting On {data.clientName}</span> : <span className="pill p-mute">Not Sent</span>}
                  <button type="button" className="btn sm" disabled={rows.length < 2} onClick={() => startCompare(rows, c)}>Open</button>
                </div>
              );
            })}
          </div>
        </section>
      )}

      <section className="cx-sec" aria-label="Saved Calculations">
        <div className="c-h"><span className="dot" /><h3>Saved Calculations</h3>
          <Help label="About Saved Calculations">Tick 2 to 4 calculations from the same calculator (e.g. the current plan and two quotes) and click Compare.</Help></div>
        {cmp && cmpCalc && cmpRows.length >= 2 && (
          <CompareView data={data} calc={cmpCalc} rows={cmpRows} state={cmp} comp={cmpRow}
            onState={(s) => setCmp((cur) => (cur ? { ...cur, ...s } : cur))} onClose={() => setCmp(null)} />
        )}
        <DataTable<CalcRow> tableKey="engagement-calcs" columns={columns} rows={data.calcs} onRowClick={open}
          empty="No saved calculations yet. Work a calculator above and save it."
          bulk={{
            table: "calculations", noun: { singular: "Calculation", plural: "Calculations" }, nameOf: (r) => r.label || r.title, noEdit: true,
            buttons: (h) => {
              const v = canCompare(h.rows);
              return [{ label: v.ok ? `⇆ Compare ${h.rows.length}` : `⇆ Compare · ${v.short}`, disabled: !v.ok, title: v.ok ? "Open the side-by-side comparison" : v.reason,
                onSelect: () => { startCompare(h.rows); h.clear(); } }];
            },
            actions: (h) => [{ label: `Add To ${term("proposal").singular}`, onSelect: () => addManyToProposal(h.rows, h.clear) }],
          }} />
      </section>

      {del && (
        <DeleteConfirm table="calculations" id={del.id} name={del.label || del.title} note={del.finding ? `Its ${term("finding").inSentence} stays; it just won't link back here.` : undefined}
          onConfirm={() => deleteCalculation(del.id)} onClose={() => setDel(null)} onDeleted={() => { setDel(null); if (editId === del.id) setEditId(null); router.refresh(); }} />
      )}
    </div>
  );
}
