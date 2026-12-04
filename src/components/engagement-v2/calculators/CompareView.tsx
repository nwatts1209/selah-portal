"use client";
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Help } from "@/components/ui/Help";
import { Icon } from "@/components/ui/Icon";
import { Modal } from "@/components/ui/Modal";
import { ActionMenu } from "@/components/ui/ActionMenu";
import { useToast } from "@/components/ui/Toast";
import { ChoiceCards } from "@/components/portal/ChoiceCards";
import { term } from "@/lib/terms";
import { toCsv } from "@/lib/bulk";
import { money, type Calculator } from "@/lib/calculators";
import { buildComparison } from "@/lib/engagement-v2/calcCompare";
import { splitLabel, topicOf } from "@/lib/engagement-v2/calcModel";
import { comparisonFinding, comparisonToProposal, saveComparison, sendComparison, unsendComparison, type ComparisonInput } from "@/lib/engagement-v2/calcActions";
import { choiceCards, choiceIntro } from "@/lib/portal/choices";
import type { CalcRow, CalcTabData, ComparisonRow } from "@/lib/engagement-v2/calcData";

export type CompareState = { id: string | null; ids: string[]; baseId: string | null; recId: string | null };

const optionOf = (r: CalcRow) => ({ id: r.id, label: r.label?.trim() || r.title, inputs: r.inputs, notes_list: r.notes_list ?? [] });

/** Side-by-side comparison of 2–4 saved calculations from the same calculator. Works for any calculator. */
export function CompareView({ data, calc, rows, state, comp, onState, onClose }: {
  data: CalcTabData; calc: Calculator; rows: CalcRow[]; state: CompareState; comp: ComparisonRow | null;
  onState: (s: Partial<CompareState>) => void; onClose: () => void;
}) {
  const router = useRouter();
  const toast = useToast();
  const [busy, setBusy] = useState<string | null>(null);
  const [preview, setPreview] = useState(false);
  const opts = useMemo(() => rows.map(optionOf), [rows]);
  const cmp = useMemo(() => buildComparison(calc, data.defaults, opts, state.baseId, state.recId), [calc, data.defaults, opts, state.baseId, state.recId]);
  const fnd = term("finding"), prop = term("proposal");
  const who = data.clientName;
  const pickCol = cmp.cols.find((c) => c.id === cmp.pickId)!;
  const nameOf = (id: string | null) => { const o = opts.find((x) => x.id === id); return o ? splitLabel(o.label).name : "an option"; };
  const cols = cmp.cols.length;
  const savesCls = (s: number | null) => (s == null ? "cx-mute" : s > 0 ? "cx-good" : s < 0 ? "cx-bad" : "");
  const savesTxt = (s: number | null) => (s == null ? "—" : money(s));

  const input = (): ComparisonInput => ({ id: state.id, engagementId: data.engagementId, calcIds: opts.map((o) => o.id), baseId: cmp.baseId, recommendedId: cmp.pickId, title: comp?.title ?? null });
  async function run(kind: string, fn: (i: ComparisonInput) => Promise<{ ok: true; id: string; proposalNumber?: string | null } | { ok: false; error: string }>, done: (r: { proposalNumber?: string | null }) => string) {
    setBusy(kind);
    const r = await fn(input());
    setBusy(null);
    if (!r.ok) { toast(r.error, true); return; }
    onState({ id: r.id });
    toast(done(r));
    router.refresh();
  }
  const save = () => run("save", saveComparison, () => "Comparison Saved");
  const finding = () => run("finding", comparisonFinding, () => `Saved ${fnd.singular}: ${nameOf(cmp.pickId)} · ${money(Math.max(0, pickCol.saves ?? 0))}/yr, with the ${cols}-way comparison attached`);
  const send = () => run("send", sendComparison, () => `Sent to ${who}. It's on the portal To-Do: “Pick Your ${topicOf(calc.id)}.”`);
  const toProposal = () => run("proposal", comparisonToProposal, (r) => `Added the comparison to ${prop.singular} ${r.proposalNumber ?? ""}`.trim());
  async function unsend() {
    if (!state.id) return;
    setBusy("unsend");
    const r = await unsendComparison(state.id, data.engagementId);
    setBusy(null);
    if (!r.ok) { toast(r.error, true); return; }
    toast(`Taken off ${who}'s To-Do`); router.refresh();
  }
  function exportCsv() {
    const head = ["", ...cmp.cols.map((c) => c.label)];
    const body = [
      ...cmp.inputs.map((r) => [r.label, ...r.values]),
      ["Monthly Cost", ...cmp.cols.map((c) => money(c.monthly))], ["Yearly Cost", ...cmp.cols.map((c) => money(c.yearly))],
      ["Saves vs Current / Yr", ...cmp.cols.map((c) => savesTxt(c.saves))],
      ...cmp.features.map((f) => [f.label, ...f.cells.map((x) => x ?? "—")]),
    ];
    const url = URL.createObjectURL(new Blob(["﻿" + toCsv(head, body)], { type: "text/csv;charset=utf-8" }));
    const a = document.createElement("a"); a.href = url; a.download = `${calc.id}-comparison.csv`; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    toast("Comparison Exported");
  }

  const choice = { id: state.id ?? "preview", title: comp?.title ?? null, calc_key: calc.id, engagement_id: data.engagementId, base_id: cmp.baseId, recommended_id: cmp.pickId,
    chosen_id: comp?.chosen_id ?? null, chosen_at: comp?.chosen_at ?? null, sent_at: comp?.sent_at ?? null,
    options: opts.map((o) => ({ id: o.id, label: o.label, inputs: o.inputs, annual_value: null, features: o.notes_list })) };
  const consultantFirst = (data.userName || "").trim().split(/\s+/)[0] ?? "";
  const pick = (id: string) => onState({ recId: id });
  const setBase = (id: string) => onState({ baseId: id, recId: null });

  return (
    <section className="card cx-cmp" id="cx-compare" style={{ "--cols": cols, "--c": calc.color } as React.CSSProperties} aria-label={`Compare ${calc.name}`}>
      <div className="c-h">
        <span className="cx-ico" style={{ "--c": calc.color } as React.CSSProperties}><Icon name={calc.icon} /></span>
        <h3 title={`Compare · ${calc.name}`}>Compare · {calc.name}</h3>
        <Help label="About Compare">Savings are figured against the option marked Current. Pick the option you recommend; it becomes the {fnd.inSentence} and the {prop.inSentence} line.</Help>
        <button type="button" className="btn sm ghost" onClick={onClose}>Close</button>
      </div>

      <div className="cx-cbars">
        {cmp.cols.map((c) => (
          <div key={c.id} className={`cx-cb ${c.isPick ? "pick" : ""}`}>
            <span className="cx-cb-l"><span>{c.label}</span>{c.isBase && <span className="pill p-mute">Current</span>}{c.isBest && <span className="pill p-gold">Best Savings</span>}</span>
            <span className="cx-cb-t"><i style={{ width: `${((c.yearly / cmp.maxYearly) * 100).toFixed(1)}%`, "--bc": c.isBase ? "var(--sl-red)" : c.isPick ? "var(--sl-yellow)" : "var(--sl-blue-soft)" } as React.CSSProperties} /></span>
            <b>{money(c.yearly)}<small>/yr</small></b>
          </div>
        ))}
      </div>

      <div className="cx-cg" role="table" aria-label="Side By Side">
        <div className="h" role="columnheader" />
        {cmp.cols.map((c) => (
          <div key={c.id} className={`h ${c.isPick ? "pick" : ""}`} role="columnheader">
            <b>{c.label}</b>
            {c.isBase ? <span className="pill p-mute">Current</span> : <button type="button" className="chip" onClick={() => setBase(c.id)} title="Use as the current plan">Set As Current</button>}
          </div>
        ))}
        {cmp.inputs.map((r) => (
          <Row key={r.key} label={r.label}>{r.values.map((v, i) => <div key={i} className={`v ${cmp.cols[i].isPick ? "pick" : ""} ${r.diff[i] ? "diff" : ""}`} role="cell">{v}</div>)}</Row>
        ))}
        <Row label="Monthly Cost" strong>{cmp.cols.map((c) => <div key={c.id} className={`v strong ${c.isPick ? "pick" : ""}`} role="cell">{money(c.monthly)}</div>)}</Row>
        <Row label="Yearly Cost" strong>{cmp.cols.map((c) => <div key={c.id} className={`v strong ${c.isPick ? "pick" : ""}`} role="cell">{money(c.yearly)}</div>)}</Row>
        <Row label="Saves vs Current / Yr" strong>{cmp.cols.map((c) => <div key={c.id} className={`v big ${savesCls(c.saves)} ${c.isPick ? "pick" : ""}`} role="cell">{savesTxt(c.saves)}</div>)}</Row>
        {cmp.features.length > 0 && <div className="sep" role="rowheader">What&apos;s Included</div>}
        {cmp.features.map((f, fi) => (
          <Row key={fi} label={f.label}>{f.cells.map((x, i) => <div key={i} className={`v ${x == null ? "no" : x === "✓" ? "yes" : ""} ${cmp.cols[i].isPick ? "pick" : ""}`} role="cell" aria-label={x == null ? "Not included" : x === "✓" ? "Included" : x}>{x ?? "—"}</div>)}</Row>
        ))}
        <div className="l" role="rowheader" />
        {cmp.cols.map((c) => (
          <div key={c.id} className={`v ${c.isPick ? "pick" : ""}`} role="cell">
            {!c.isBase && <button type="button" className={`btn sm ${c.isPick ? "primary" : ""}`} onClick={() => pick(c.id)} aria-pressed={c.isPick}>{c.isPick ? "✓ Recommended" : "Recommend This"}</button>}
          </div>
        ))}
      </div>

      <div className="cx-ccards">
        {cmp.cols.map((c, ci) => (
          <div key={c.id} className={`cx-cc ${c.isPick ? "pick" : ""}`}>
            <div className="cx-cc-h"><b>{c.label}</b>{c.isBase && <span className="pill p-mute">Current</span>}{c.isBest && <span className="pill p-gold">Best Savings</span>}</div>
            {cmp.inputs.map((r) => <div key={r.key} className="cx-cc-r"><span>{r.label}</span><b className={r.diff[ci] ? "cx-diff" : ""}>{r.values[ci]}</b></div>)}
            <div className="cx-cc-r strong"><span>Monthly Cost</span><b>{money(c.monthly)}</b></div>
            <div className="cx-cc-r strong"><span>Saves vs Current / Yr</span><b className={savesCls(c.saves)}>{savesTxt(c.saves)}</b></div>
            {cmp.features.filter((f) => f.cells[ci] != null).map((f, fi) => <div key={fi} className="cx-cc-r"><span>{f.label}</span><b>{f.cells[ci]}</b></div>)}
            {!c.isBase && <div className="cx-cc-b">
              <button type="button" className={`btn sm ${c.isPick ? "primary" : ""}`} onClick={() => pick(c.id)} aria-pressed={c.isPick}>{c.isPick ? "✓ Recommended" : "Recommend This"}</button>
              <button type="button" className="btn sm ghost" onClick={() => setBase(c.id)}>Set As Current</button>
            </div>}
          </div>
        ))}
      </div>

      {comp?.sent_at && (
        <div className="cx-sent" role="status">
          <span className="cx-live" aria-hidden="true" />
          <span><b>Sent to {who} to choose</b> · {comp.chosen_id
            ? <b className="cx-good">{who} chose {nameOf(comp.chosen_id)}{comp.chosen_id === cmp.baseId ? " (kept the current plan)" : ` · ${fnd.inSentence} approved`}</b>
            : "waiting on the pick · shows on the portal To-Do"}</span>
          <button type="button" className="btn sm ghost" onClick={() => setPreview(true)}>View What {who} Sees</button>
        </div>
      )}

      <div className="cx-cact">
        <span>Recommending <b>{pickCol.label}</b> · saves <b className="cx-good">{money(Math.max(0, pickCol.saves ?? 0))}/yr</b></span>
        <span className="cx-btns">
          {!comp?.sent_at && <button type="button" className="btn primary" disabled={!!busy} onClick={send}>{busy === "send" ? "Sending…" : "Send To Client To Choose"}</button>}
          <button type="button" className={`btn ${comp?.sent_at ? "primary" : ""}`} disabled={!!busy} onClick={finding}>{busy === "finding" ? "Saving…" : `Save As ${fnd.singular}`}</button>
          <button type="button" className="btn ghost" onClick={() => setPreview(true)}>Preview Client View</button>
          <button type="button" className="btn" disabled={!!busy} onClick={toProposal}>{busy === "proposal" ? "Adding…" : `Add Comparison To ${prop.singular}`}</button>
          <ActionMenu label="More Comparison Actions" items={[
            { label: "Save Comparison Only", onSelect: save },
            ...(comp?.sent_at ? [{ label: "Send Again (Clears The Pick)", onSelect: send }, { label: `Take Off ${who}'s To-Do`, onSelect: unsend }] : []),
            { label: "Export", onSelect: exportCsv, title: "Download the comparison as a spreadsheet" },
          ]} />
        </span>
      </div>

      {preview && (
        <Modal title={`What ${who} Sees`} onClose={() => setPreview(false)} wide className="cx-preview">
          <div className="ch-in">
            <span className="pill p-mute" style={{ alignSelf: "flex-start" }}>Client Portal Preview</span>
            <span className="ch-eyebrow">{comp?.title || `Your ${topicOf(calc.id)} Options`}</span>
            <h3 className="ch-t">Pick The {topicOf(calc.id)} You Want</h3>
            <p className="note" style={{ margin: 0 }}>{choiceIntro(choice, consultantFirst)}</p>
            <ChoiceCards cards={choiceCards(choice)} consultantFirst={consultantFirst} />
            <p className="ch-foot">Not sure? Ask {consultantFirst || "us"} a question. Nothing changes until we confirm with you.</p>
          </div>
        </Modal>
      )}
    </section>
  );
}

function Row({ label, strong, children }: { label: string; strong?: boolean; children: React.ReactNode }) {
  return <><div className={`l ${strong ? "strong" : ""}`} role="rowheader">{label}</div>{children}</>;
}
