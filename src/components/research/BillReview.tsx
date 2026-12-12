"use client";
import { useState } from "react";
import { Modal } from "@/components/ui/Modal";
import { Icon } from "@/components/ui/Icon";
import { SwipeRow } from "@/components/ui/SwipeRow";
import { WriteBox } from "@/components/ink/WriteBox";
import { BILL_TYPES } from "@/lib/billChecks";
import { DECISIONS, KINDS, UNDECIDED_COLOR, doubleCounted, markerColor, totals, type Charge, type Decision, type Found, type Kind, type MarkNote, type Review, type Unit } from "@/lib/billReview";
import type { ReviewStatus } from "@/lib/researchActions";

/** Bill types that fill one of the calculators; every other kind is saved as a Bill Review on the engagement. */
export const CALC_FOR: Record<string, string> = { telecom: "Telecom Line Audit", merchant: "Merchant Processing Check" };
const fmt = (n: number) => (n < 0 ? "-" : "") + "$" + Math.abs(n).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const num = (v: string) => { const n = Number(v.replace(/[$,\s]/g, "")); return v.trim() === "" || !isFinite(n) ? null : n; };
const DEC_KEYS = Object.keys(DECISIONS) as Decision[];
const decColor = (d: Decision | null) => (d ? DECISIONS[d].color : UNDECIDED_COLOR);

function DecisionSelect({ value, onChange, label, empty = "Decide…" }: { value: Decision | null; onChange: (d: Decision | null) => void; label: string; empty?: string }) {
  return (
    <select className="sel rb-dec" aria-label={label} value={value ?? ""} style={{ "--c": decColor(value) } as React.CSSProperties}
      onChange={(e) => onChange((e.target.value || null) as Decision | null)}>
      <option value="">{empty}</option>
      {DEC_KEYS.map((k) => <option key={k} value={k}>{DECISIONS[k].label}</option>)}
    </select>
  );
}

function BillTypeSelect({ id, value, onChange }: { id: string; value: string; onChange: (v: string) => void }) {
  return (
    <select id={id} className="sel" value={value} onChange={(e) => onChange(e.target.value)}>
      {BILL_TYPES.map((t) => <option key={t.key} value={t.key}>{t.label}{CALC_FOR[t.key] ? ` → ${CALC_FOR[t.key]}` : " → Bill Review"}</option>)}
    </select>
  );
}

/* ---------- "Here's What I See": confirm what a lasso picked up ---------- */
export function SeeModal({ found, setFound, billType, setBillType, onAdd, onClose }: {
  found: Found[]; setFound: (f: Found[]) => void; billType: string; setBillType: (t: string) => void; onAdd: () => void; onClose: () => void;
}) {
  const [edit, setEdit] = useState(found.some((f) => !f.name || f.amount == null));
  const on = found.filter((f) => f.on), n = on.length;
  const sum = on.reduce((s, f) => s + (f.amount ?? 0) * f.qty, 0);
  const tel = billType === "telecom";
  const kinds: Kind[] = tel ? ["feature", "line", "once", "tax", "credit", "note"] : ["feature", "once", "tax", "credit", "note"];
  const upd = (id: string, p: Partial<Found>) => setFound(found.map((f) => (f.id === id ? { ...f, ...p } : f)));
  const decidable = found.filter((f) => f.kind !== "note").length;
  const priced = (f: Found) => (f.amount == null ? "—" : f.qty > 1 ? `${f.qty} × ${fmt(f.amount)}` : fmt(f.amount));

  return (
    <Modal title="Here's What I See" onClose={onClose} wide autoDraft={false} className="rb-see"
      footer={<><button type="button" className="btn" onClick={onClose}>Cancel</button><span className="spacer" />
        {!edit && <button type="button" className="btn" onClick={() => setEdit(true)}>Not Quite, Let Me Fix</button>}
        <button type="button" className="btn primary" disabled={!n} onClick={onAdd}><Icon name="check" />{edit ? `Add ${n}` : n === 1 ? "Yes, Add It" : `Yes, Add All ${n}`}</button></>}>
      <p className="note rb-see-sum">{n} {n === 1 ? "Item" : "Items"}{sum ? ` · ${fmt(sum)} In All` : ""}. {edit ? "Fix anything that's wrong, then add." : "Is this right?"}</p>
      <div className="rb-see-top">
        <div className="field-row"><label className="fl" htmlFor="see-type">This Bill Is</label><BillTypeSelect id="see-type" value={billType} onChange={setBillType} /></div>
        {decidable > 1 && (
          <div className="field-row"><label className="fl" htmlFor="see-all">Set All To</label>
            <select id="see-all" className="sel" value="" onChange={(e) => { const v = e.target.value; if (!v) return; setFound(found.map((f) => (f.kind === "note" ? f : { ...f, decision: v === "none" ? null : (v as Decision) }))); }}>
              <option value="">Choose…</option>{DEC_KEYS.map((k) => <option key={k} value={k}>{DECISIONS[k].label}</option>)}<option value="none">Decide Later</option>
            </select></div>
        )}
      </div>
      <p className="note">{CALC_FOR[billType] ? `Fills the ${CALC_FOR[billType]}.` : "No calculator for this kind of bill yet, so it's saved as a Bill Review you can come back to."}</p>
      <ul className="rb-see-list">
        {found.map((f) => { const k = KINDS[f.kind];
          return (
            <li key={f.id} className={`rb-pi ${f.on ? "" : "off"}`}>
              {!edit ? (
                <>
                  <div className="r1"><span className="st-pill" style={{ "--c": k.color } as React.CSSProperties}>{k.label}</span><b className="nm">{f.name}</b><span className="amt">{priced(f)}</span></div>
                  <p className="note">{k.hint}{f.line ? ` · ${f.line}` : ""}{f.details.length ? ` · ${f.details.join(" · ")}` : ""}</p>
                </>
              ) : (
                <>
                  <div className="r1">
                    <input className="inp nm" aria-label="Name" value={f.name} placeholder="What Is It Called?" onChange={(e) => upd(f.id, { name: e.target.value })} />
                    <input className="inp qty" aria-label="How Many" inputMode="numeric" value={f.qty} onChange={(e) => upd(f.id, { qty: Math.max(1, Math.min(99, parseInt(e.target.value, 10) || 1)) })} />
                    <span className="note">×</span>
                    <input className="inp amt" aria-label="Amount Each" inputMode="decimal" placeholder="0.00" defaultValue={f.amount ?? ""} onChange={(e) => upd(f.id, { amount: num(e.target.value) })} />
                    <button type="button" className="btn ghost sm" onClick={() => upd(f.id, { on: !f.on })}>{f.on ? "Skip" : "Include"}</button>
                  </div>
                  <div className="segbtns rb-kinds" role="group" aria-label="What Is It?">
                    {kinds.map((x) => <button key={x} type="button" className={f.kind === x ? "on" : ""} aria-pressed={f.kind === x} onClick={() => upd(f.id, { kind: x })}>{KINDS[x].label}</button>)}
                  </div>
                  {f.kind === "feature" && tel && (
                    <div className="segbtns" role="group" aria-label="Charged">
                      {(["line", "account"] as const).map((p) => <button key={p} type="button" className={f.per === p ? "on" : ""} aria-pressed={f.per === p} onClick={() => upd(f.id, { per: p })}>Per {p === "line" ? "Line" : "Account"}</button>)}
                    </div>
                  )}
                </>
              )}
              {f.on && f.kind !== "note" && <div className="r3"><DecisionSelect label={`Decision For ${f.name}`} value={f.decision} empty="Decide Later" onChange={(d) => upd(f.id, { decision: d })} /></div>}
            </li>
          ); })}
      </ul>
    </Modal>
  );
}

/* ---------- The right side: charges, totals and the review's status ---------- */
export function ReviewPanel({ review, setReview, billType, status, setStatus, others, onMakeFinding, toast }: {
  review: Review; setReview: (r: Review, undoText?: string) => void; billType: string; status: ReviewStatus; setStatus: (s: ReviewStatus) => void;
  others: { id: string; name: string; status: ReviewStatus; href: string; current: boolean }[];
  onMakeFinding: () => void; toast: (t: string) => void;
}) {
  const [del, setDel] = useState<Charge | null>(null);
  const [edit, setEdit] = useState<Charge | null>(null);
  const t = totals(review);
  const tel = billType === "telecom";
  const calc = CALC_FOR[billType];
  const label = BILL_TYPES.find((b) => b.key === billType)?.label ?? "Bill";
  const dup = doubleCounted(review);

  const setUnit = (c: Charge, k: number, d: Decision | null) =>
    setReview({ ...review, items: review.items.map((i) => (i.id === c.id ? { ...i, units: i.units.map((u, j) => (j === k ? { ...u, decision: d } : u)) } : i)) });
  const remove = (c: Charge, keep: (u: Unit, k: number) => boolean, text: string) => {
    const items = review.items.map((i) => (i.id === c.id ? { ...i, units: i.units.filter(keep) } : i)).filter((i) => i.units.length);
    setReview({ ...review, items }, text);
  };
  const askDelete = (c: Charge) => (c.units.length === 1 ? remove(c, () => false, `Deleted ${c.name}`) : setDel(c));

  const groups: [string, Charge[]][] = tel
    ? [["Line Charges", review.items.filter((i) => i.kind === "line")], ["Paid Features", review.items.filter((i) => i.kind === "feature")],
      ["One-Time Costs", review.items.filter((i) => i.kind === "once")], ["Taxes, Credits & Notes", review.items.filter((i) => ["tax", "credit", "note"].includes(i.kind))]]
    : (["line", "feature", "once", "tax", "credit", "note"] as Kind[]).map((k) => [KINDS[k].plural, review.items.filter((i) => i.kind === k)] as [string, Charge[]]).filter(([, l]) => l.length);

  const row = (c: Charge) => {
    const n = c.units.length;
    const tally = [...DEC_KEYS, null].map((d) => [d, c.units.filter((u) => u.decision === d).length] as const).filter(([, x]) => x);
    return (
      <SwipeRow key={c.id} onDelete={() => askDelete(c)}>
        <div className="rb-it">
          <b className="nm">{c.name}</b>
          <button type="button" className="v" onClick={() => setEdit(c)} aria-label={`Change How Many Or The Price: ${c.name}`}>{c.amount == null ? "—" : n > 1 ? `${n} × ${fmt(c.amount)}` : fmt(c.amount)}</button>
          <span className="m">{c.kind === "feature" && tel ? (c.per === "line" ? `Per Line · On ${n} ${n === 1 ? "Line" : "Lines"}` : "Per Account") : c.units[0]?.line && n === 1 ? c.units[0].line : ""}
            {c.details.map((d) => <span key={d} className="chip">{d}</span>)}</span>
          {c.kind === "note" ? <span /> : n === 1 ? <DecisionSelect label={`Decision For ${c.name}`} value={c.units[0].decision} onChange={(d) => setUnit(c, 0, d)} /> : (
            <>
              <span className="rb-tally">{tally.map(([d, x]) => <span key={d ?? "none"} className="st-pill" style={{ "--c": decColor(d) } as React.CSSProperties}>{d ? DECISIONS[d].label : "Not Decided"} × {x}</span>)}</span>
              <details className="rb-byline"><summary>By Line · {n}</summary>
                {c.units.map((u, k) => <div key={u.src} className="bl"><span>{u.line || `Unit ${k + 1}`}</span><DecisionSelect label={`Decision For ${c.name}, ${u.line || `Unit ${k + 1}`}`} value={u.decision} onChange={(d) => setUnit(c, k, d)} /></div>)}
              </details>
            </>
          )}
        </div>
      </SwipeRow>
    );
  };

  return (
    <>
      <section className="card rb-review" aria-label={calc ?? `Bill Review · ${label}`}>
        <div className="rb-h"><span className="st-eb">{calc ?? `Bill Review · ${label}`}</span></div>
        <div className="rb-legend" aria-hidden>{DEC_KEYS.map((d) => <span key={d}><i style={{ background: DECISIONS[d].color }} />{DECISIONS[d].label}</span>)}<span><i style={{ background: UNDECIDED_COLOR }} />Not Decided</span></div>
        {dup && <p className="rb-chk warn">{dup[0].name} and {dup[1].name} are both {fmt(dup[0].amount ?? 0)} a line. They may be the same charge counted twice. Swipe one away if so.</p>}
        {review.items.length ? groups.map(([g, list]) => (
          <div key={g} className="rb-grp"><div className="st-eb">{g}</div>
            {list.length ? <div className="rb-list">{list.map(row)}</div> : <p className="note">None yet.</p>}</div>
        )) : <p className="note">Pick Lasso and circle lines on the bill. Each charge shows up here. Swipe a row left to delete it.</p>}
      </section>

      <section className="card rb-totals" aria-label="Totals">
        <div className="rb-h"><span className="st-eb">Totals</span></div>
        <div className="rb-fields">
          <div className="field-row"><label className="fl" htmlFor="rb-today">Today / Mo</label>
            <input id="rb-today" className="inp" inputMode="decimal" placeholder={t.lassoMo.toFixed(2)} value={review.today_override ?? ""}
              onChange={(e) => setReview({ ...review, today_override: num(e.target.value) })} /></div>
          <div className="field-row"><label className="fl" htmlFor="rb-billtot">Bill Total</label>
            <input id="rb-billtot" className="inp" inputMode="decimal" placeholder="From The Bill" value={review.bill_total ?? ""}
              onChange={(e) => setReview({ ...review, bill_total: num(e.target.value) })} /></div>
        </div>
        {review.today_override != null && <p className="note">Typed over. Lassoed lines add up to {fmt(t.lassoMo)}. <button type="button" className="rb-lnk" onClick={() => setReview({ ...review, today_override: null })}>Use Lassoed Amount</button></p>}
        {t.gap != null && (Math.abs(t.gap) < 0.01 ? <p className="rb-chk ok">✓ Matches the bill: everything is lassoed.</p>
          : t.gap > 0 ? <p className="rb-chk warn">{fmt(t.gap)} on the bill isn&apos;t lassoed yet. You may have missed a line.</p>
          : <p className="rb-chk warn">You&apos;ve lassoed {fmt(-t.gap)} more than the bill total. Something may be counted twice.</p>)}
        <div className="rb-tot3"><span /><span className="h">Today</span><span className="h">After Changes</span>
          <span>Monthly</span><b>{fmt(t.todayMo)}</b><b className="new">{fmt(t.newMo)}</b>
          <span>One-Time</span><b>{fmt(t.onceNow)}</b><b className="new">{fmt(t.onceNow - t.onceRemove)}</b></div>
        <div className="rb-sv"><span className="st-eb">Possible Savings</span><b>{fmt(t.removeMo)}<small>/Mo</small></b><b className="big">{fmt(t.removeMo * 12)}<small>/Yr</small></b>
          {t.onceRemove > 0 && <span className="note">Plus {fmt(t.onceRemove)} One-Time</span>}</div>
        <button type="button" className="btn primary" disabled={!t.removeMo && !t.onceRemove} onClick={onMakeFinding}><Icon name="plus" />Make Finding</button>
      </section>

      <section className="card rb-status" aria-label="Review Status">
        <div className="rb-stat"><i style={{ background: status === "done" ? "var(--sl-lime)" : status === "in_progress" ? "var(--sl-amber)" : "var(--sl-faint)" }} />
          <b>{status === "done" ? "Review Done" : status === "in_progress" ? "In Progress · Saved" : "Not Started"}</b>
          <span className="note">{t.units} {t.units === 1 ? "Line" : "Lines"}{t.undecided ? ` · ${t.undecided} Not Decided` : ""}</span></div>
        <p className="note">{calc ? `Saved with this bill's review.` : `No calculator for ${label} yet, so this is saved as a Bill Review on the engagement. Come back anytime to finish it.`}</p>
        <button type="button" className={`btn ${status === "done" ? "" : "primary"}`} disabled={!review.items.length}
          onClick={() => { const s = status === "done" ? "in_progress" : "done"; setStatus(s); toast(s === "done" ? "Review Marked Done" : "Review Reopened"); }}>
          {status === "done" ? "Reopen Review" : "Mark Review Done"}</button>
        {others.length > 1 && (
          <div className="rb-others"><div className="st-eb">Bill Reviews On This Engagement</div>
            {others.map((o) => <a key={o.id} href={o.href} className={o.current ? "on" : ""}><i style={{ background: o.status === "done" ? "var(--sl-lime)" : o.status === "in_progress" ? "var(--sl-amber)" : "var(--sl-faint)" }} />
              <span>{o.name}</span><small>{o.status === "done" ? "Done" : o.status === "in_progress" ? "In Progress" : "Not Started"}</small></a>)}
          </div>
        )}
      </section>

      {del && <DeletePick charge={del} onClose={() => setDel(null)} onDelete={(keep) => { remove(del, (_, k) => keep.has(k), `Deleted ${del.units.length - keep.size} Of ${del.name}`); setDel(null); }} />}
      {edit && <EditCharge charge={edit} onClose={() => setEdit(null)} onDelete={() => { remove(edit, () => false, `Deleted ${edit.name}`); setEdit(null); }}
        onSave={(qty, amount) => {
          setReview({ ...review, items: review.items.map((i) => {
            if (i.id !== edit.id) return i;
            const units = i.units.slice(0, qty);
            while (units.length < qty) units.push({ ...i.units[0], src: `hand-${i.id}-${units.length}-${Date.now()}`, line: `Added By Hand ${units.length + 1}` });
            return { ...i, amount, units };
          }) }, `Updated ${edit.name}`);
          setEdit(null);
        }} />}
    </>
  );
}

function DeletePick({ charge, onClose, onDelete }: { charge: Charge; onClose: () => void; onDelete: (keep: Set<number>) => void }) {
  const [pick, setPick] = useState(() => new Set(charge.units.map((_, k) => k)));
  const n = pick.size, all = n === charge.units.length;
  return (
    <Modal title={`Delete ${charge.name}?`} onClose={onClose} autoDraft={false}
      footer={<><button type="button" className="btn" onClick={onClose}>Cancel</button><span className="spacer" />
        <button type="button" className="btn danger solid" disabled={!n} onClick={() => onDelete(new Set(charge.units.map((_, k) => k).filter((k) => !pick.has(k))))}>{all ? `Delete All ${n}` : `Delete ${n}`}</button></>}>
      <p className="note">It&apos;s on {charge.units.length} lines. Uncheck any you want to keep.</p>
      <label className="rb-ck all"><input type="checkbox" checked={all} onChange={(e) => setPick(e.target.checked ? new Set(charge.units.map((_, k) => k)) : new Set())} />All {charge.units.length}</label>
      {charge.units.map((u, k) => (
        <label key={u.src} className="rb-ck"><input type="checkbox" checked={pick.has(k)} onChange={(e) => { const s = new Set(pick); if (e.target.checked) s.add(k); else s.delete(k); setPick(s); }} />
          <span>{u.line || `Unit ${k + 1}`}</span><small>{charge.amount != null ? fmt(charge.amount) : ""}{u.decision ? ` · ${DECISIONS[u.decision].label}` : ""}</small></label>
      ))}
    </Modal>
  );
}

function EditCharge({ charge, onClose, onSave, onDelete }: { charge: Charge; onClose: () => void; onSave: (qty: number, amount: number | null) => void; onDelete: () => void }) {
  const [qty, setQty] = useState(charge.units.length);
  const [each, setEach] = useState(charge.amount == null ? "" : String(charge.amount));
  const e = num(each);
  return (
    <Modal title={charge.name} onClose={onClose} autoDraft={false} initialFocus="#rb-each"
      footer={<><button type="button" className="btn ghost" onClick={onDelete}><Icon name="trash" />Delete</button><span className="spacer" />
        <button type="button" className="btn" onClick={onClose}>Cancel</button><button type="button" className="btn primary" onClick={() => onSave(qty, e)}><Icon name="check" />Save</button></>}>
      <div className="rb-qrow"><span className="fl">How Many</span>
        <div className="rb-step"><button type="button" className="btn icon" aria-label="One Less" onClick={() => setQty((q) => Math.max(1, q - 1))}>−</button><b aria-live="polite">{qty}</b>
          <button type="button" className="btn icon" aria-label="One More" onClick={() => setQty((q) => Math.min(99, q + 1))}>+</button></div></div>
      <div className="field-row"><label className="fl" htmlFor="rb-each">Price Each</label><input id="rb-each" className="inp" inputMode="decimal" value={each} onChange={(x) => setEach(x.target.value)} /></div>
      <p className="note">{qty} × {fmt(e ?? 0)} = {fmt(qty * (e ?? 0))}. Fewer takes away the last ones added. To pick which ones, swipe the row left instead.</p>
    </Modal>
  );
}

/* ---------- On the page: glow markers beside lassoed lines, and numbered note pins ---------- */
export function PageMarks({ page, ratio, review, onPin }: { page: number; ratio: number; review: Review; onPin: (n: number) => void }) {
  const H = 1000 * ratio;
  const rows = new Map<string, Unit[]>();
  for (const c of review.items) for (const u of c.units) if (u.page === page && !u.src.startsWith("hand-")) {
    const k = u.src.split("#")[0]; rows.set(k, [...(rows.get(k) ?? []), u]);
  }
  const notes = review.notes.filter((m) => m.page === page);
  return (
    <div className="rb-marks" aria-hidden={!notes.length}>
      {[...rows.values()].map((us) => { const u = us[0];
        return <span key={u.src} className="rb-mk" style={{ left: `${Math.max(0.3, (u.x - 16) / 10)}%`, top: `${(u.y / H) * 100}%`, height: `${(Math.max(u.h, 10) / H) * 100}%`, "--mc": markerColor(us) } as React.CSSProperties} />; })}
      {notes.length > 0 && (
        <svg viewBox={`0 0 1000 ${H}`} preserveAspectRatio="none" className="rb-loops">
          {notes.map((m) => <path key={m.n} d={m.loop.map((q, i) => `${i ? "L" : "M"}${q[0]} ${q[1]}`).join("") + "Z"} />)}
        </svg>
      )}
      {notes.map((m) => <button key={m.n} type="button" className="rb-pin" style={{ left: `${Math.min(97, m.x / 10)}%`, top: `${(m.y / H) * 100}%` }} onClick={() => onPin(m.n)} aria-label={`Note ${m.n}`}>{m.n}</button>)}
    </div>
  );
}

/* ---------- Mark Up Only: the numbered notes list ---------- */
export function NotesPanel({ review, setReview, onOpen }: { review: Review; setReview: (r: Review) => void; onOpen: (n: number) => void }) {
  return (
    <section className="card rb-notes" aria-label="Notes On This Document">
      <div className="rb-h"><span className="st-eb">Notes On This Document</span></div>
      <p className="note">Pick Note, circle a spot, and write about it. Each note gets a number that matches the pin on the page. Tap a note to find its spot.</p>
      {review.notes.length ? (
        <ol className="rb-nl">{review.notes.map((m) => <li key={m.n}><button type="button" onClick={() => onOpen(m.n)}><span className="n">{m.n}</span><span className="t">{m.text || "Empty Note"}</span></button></li>)}</ol>
      ) : <p className="note">No notes yet.</p>}
      <div className="field-row"><label className="fl" htmlFor="rb-gen">General Notes</label>
        <WriteBox id="rb-gen" label="General Notes" value={review.general_note} onChange={(v) => setReview({ ...review, general_note: v })} /></div>
    </section>
  );
}

export function NoteModal({ note, onChange, onDelete, onClose }: { note: MarkNote; onChange: (text: string) => void; onDelete: () => void; onClose: () => void }) {
  return (
    <Modal title={`Note ${note.n}`} onClose={onClose} autoDraft={false} initialFocus="#rb-note"
      footer={<><button type="button" className="btn ghost" onClick={onDelete}><Icon name="trash" />Delete Note</button><span className="spacer" /><button type="button" className="btn primary" onClick={onClose}><Icon name="check" />Done</button></>}>
      <p className="note">About the spot you circled. It shows as pin {note.n} on the page and in your notes list.</p>
      <WriteBox id="rb-note" label={`Note ${note.n}`} value={note.text} onChange={onChange} rows={5} />
    </Modal>
  );
}
