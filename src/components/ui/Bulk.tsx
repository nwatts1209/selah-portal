"use client";
import { NumberField } from "@/components/ui/NumberField";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Drawer } from "./Drawer";
import { Modal } from "./Modal";
import { Picker } from "./Picker";
import { Help } from "./Help";
import { Icon } from "./Icon";
import { ActionMenu, type ActionItem } from "./ActionMenu";
import { useToast } from "./Toast";
import type { FormCtx } from "./RecordForm";
import { bulkDelete, bulkUpdate, type TagMode } from "@/lib/bulkActions";
import { CONFIRM_WORD, bulkFields, cascadeNote, countOf, headerState, isConfirmText, nounOf, previewNames, requiredFields, selectRange, toCsv, type BulkFailure, type Noun } from "@/lib/bulk";
import type { FieldDef } from "@/lib/forms";
import { term } from "@/lib/terms";
import { liveCompanies } from "@/lib/companies";

/** Helpers a page's extra ⋯ actions can use. */
export type BulkHelpers<T> = { rows: T[]; clear: () => void; edit: (field: string, tagMode?: TagMode) => void };

/** Turns on row checkboxes + the bulk bar for a DataTable (DESIGN rule 20). */
export type BulkOptions<T> = {
  /** Database table the rows come from. */
  table: string;
  /** What the rows are called (a term key, so renamed App Terms show). */
  noun: Noun;
  /** Name shown in the delete list and in "couldn't be changed" messages. */
  nameOf: (row: T) => string;
  /** Pick lists, companies and select options for the Edit drawer. */
  ctx?: FormCtx;
  /** Narrow the table's bulk-editable fields (default: every field in BULK_EDIT for the table). */
  fields?: string[];
  /** Turn off Edit or Delete for this list. */
  noEdit?: boolean; noDelete?: boolean;
  /** Page-specific ⋯ items (Export Selected (CSV) is always included). */
  actions?: (h: BulkHelpers<T>) => ActionItem[];
  /** Page-specific main actions shown as buttons in the bar (e.g. Download for email attachments, which have no Edit or Delete). */
  buttons?: (h: BulkHelpers<T>) => ActionItem[];
};

/** A column (or card field) as plain text, for Export Selected (CSV). */
export type ExportCol<T> = { label: string; text: (row: T) => string };

/**
 * Selection + bulk bar shared by DataTable (List) and CardGrid (Cards), so both views get the same
 * Edit / Delete / Export and page actions (DESIGN rule 20). `ordered` is the order rows are shown in (for shift-click ranges).
 * The selection clears whenever the rows shown change (a filter, search, tab or a refresh after an action).
 */
export function useBulkSelection<T extends { id?: string }>({ bulk, rows, ordered, exportCols, fileKey }: {
  bulk?: BulkOptions<T>; rows: T[]; ordered: T[]; exportCols: ExportCol<T>[]; fileKey: string;
}) {
  const on = !!bulk;
  const [picked, setPicked] = useState<Set<string>>(() => new Set());
  const anchor = useRef<string | null>(null);
  const order = useMemo(() => ordered.map((r) => r.id ?? "").filter(Boolean), [ordered]);
  const rowsKey = useMemo(() => rows.map((r) => r.id ?? "").sort().join(","), [rows]);
  useEffect(() => { setPicked(new Set()); anchor.current = null; }, [rowsKey]);
  const clear = useCallback(() => { setPicked(new Set()); anchor.current = null; }, []);
  const hs = headerState(order, picked);
  const toggleAll = () => setPicked(hs === "all" ? new Set() : new Set(order));
  const toggle = (id: string, shift: boolean, checked: boolean) => {
    const from = shift ? anchor.current : null; // read now: the updater below runs after the anchor moves
    setPicked((cur) => selectRange(order, cur, from, id, checked));
    anchor.current = id;
  };
  const isOn = (r: T) => on && !!r.id && picked.has(r.id);
  const chosen = useMemo(() => ordered.filter((r) => r.id && picked.has(r.id)), [ordered, picked]);
  const [dialog, setDialog] = useState<null | { kind: "edit"; rows: T[]; field?: string; tagMode?: TagMode } | { kind: "delete"; rows: T[] }>(null);

  function exportCsv() {
    const csv = toCsv(exportCols.map((c) => c.label), chosen.map((r) => exportCols.map((c) => c.text(r))));
    const url = URL.createObjectURL(new Blob(["﻿" + csv], { type: "text/csv;charset=utf-8" }));
    const a = document.createElement("a"); a.href = url; a.download = `${fileKey}-selected.csv`; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  const canEdit = on && !bulk!.noEdit && bulkFields(bulk!.table).some((f) => !bulk!.fields || bulk!.fields.includes(f.name));
  const helpers: BulkHelpers<T> = { rows: chosen, clear, edit: (field, tagMode) => setDialog({ kind: "edit", rows: chosen, field, tagMode }) };

  const ui = on ? <>
    {chosen.length > 0 && (
      <BulkBar count={chosen.length} noun={bulk!.noun} onClear={clear}
        onEdit={canEdit ? () => setDialog({ kind: "edit", rows: chosen }) : undefined}
        onDelete={bulk!.noDelete ? undefined : () => setDialog({ kind: "delete", rows: chosen })}
        buttons={bulk!.buttons?.(helpers)}
        items={[...(bulk!.actions?.(helpers) ?? []), { label: "Export Selected (CSV)", icon: <Icon name="download" />, onSelect: exportCsv, title: `Download ${countOf(chosen.length, bulk!.noun)} as a spreadsheet` }]} />
    )}
    {dialog?.kind === "edit" && (
      <BulkEditDrawer table={bulk!.table} rows={dialog.rows} noun={bulk!.noun} nameOf={bulk!.nameOf} ctx={bulk!.ctx} allow={bulk!.fields}
        start={dialog.field ? { field: dialog.field, tagMode: dialog.tagMode } : undefined} onClose={() => setDialog(null)} onDone={clear} />
    )}
    {dialog?.kind === "delete" && (
      <BulkDeleteDialog table={bulk!.table} rows={dialog.rows} noun={bulk!.noun} nameOf={bulk!.nameOf} onClose={() => setDialog(null)} onDone={clear} />
    )}
  </> : null;

  return { on, order, hs, isOn, toggle, toggleAll, clear, chosen, ui };
}

const nameList = <T extends { id?: string }>(rows: T[], nameOf: (r: T) => string) => new Map(rows.map((r) => [r.id ?? "", nameOf(r) || "Untitled"]));

/** Sticky bar shown while rows are selected: count, Edit, Delete, ⋯, Clear. */
export function BulkBar({ count, noun, onEdit, onDelete, onClear, items, buttons = [] }: {
  count: number; noun: Noun; onEdit?: () => void; onDelete?: () => void; onClear: () => void; items: ActionItem[]; buttons?: ActionItem[];
}) {
  return (
    <div className="bulkbar" role="region" aria-label="Bulk Actions">
      <span className="bulk-n" aria-live="polite"><b>{count}</b> Selected</span>
      <Help label="About Selecting">Tick boxes to pick {nounOf(noun).plural.toLowerCase()}. Shift-click a box to pick everything between it and the last one. The box in the header picks every row shown.</Help>
      <span className="bulk-sp" />
      {buttons.map((b) => <button key={b.label} type="button" className="btn sm" onClick={b.onSelect} disabled={b.disabled} title={b.title}>{b.icon}{b.label}</button>)}
      {onEdit && <button type="button" className="btn sm" onClick={onEdit}><Icon name="edit" />Edit</button>}
      {onDelete && <button type="button" className="btn sm danger" onClick={onDelete}><Icon name="trash" />Delete</button>}
      <ActionMenu items={items} label="More Bulk Actions" />
      <button type="button" className="btn sm ghost bulk-clear" onClick={onClear} aria-label={`Clear Selection (${countOf(count, noun)})`} title="Clear Selection"><Icon name="close" /><span>Clear</span></button>
    </div>
  );
}

function FailureList({ failures, names }: { failures: BulkFailure[]; names: Map<string, string> }) {
  if (!failures.length) return null;
  return (
    <ul className="bulk-fails" aria-label="Not Changed">
      {failures.slice(0, 20).map((f) => <li key={f.id}><b className="ell">{names.get(f.id) ?? "A record"}</b><span>{f.reason}</span></li>)}
      {failures.length > 20 && <li className="note">And {failures.length - 20} more.</li>}
    </ul>
  );
}

const optionsFor = (f: FieldDef, ctx?: FormCtx) =>
  ctx?.options?.[f.name] ?? (f.options ?? (f.pickList ? ctx?.pickLists?.[f.pickList] ?? [] : [])).map((o) => ({ value: o, label: o }));

/** Drawer: pick ONE field, set its value on every selected record. */
export function BulkEditDrawer<T extends { id?: string }>({ table, rows, noun, nameOf, ctx, allow, start, onClose, onDone }: {
  table: string; rows: T[]; noun: Noun; nameOf: (r: T) => string; ctx?: FormCtx; allow?: string[];
  start?: { field: string; tagMode?: TagMode }; onClose: () => void; onDone: () => void;
}) {
  const fields = useMemo(() => bulkFields(table).filter((f) => !allow || allow.includes(f.name)), [table, allow]);
  const [name, setName] = useState(start?.field && fields.some((f) => f.name === start.field) ? start.field : fields[0]?.name ?? "");
  const f = fields.find((x) => x.name === name);
  const [val, setVal] = useState<unknown>(f?.type === "check" ? true : "");
  const [mode, setMode] = useState<TagMode>(start?.tagMode ?? "add");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [result, setResult] = useState<{ message: string; failures: BulkFailure[] } | null>(null);
  const router = useRouter(); const toast = useToast();
  const names = useMemo(() => nameList(rows, nameOf), [rows, nameOf]);
  const opts = f ? optionsFor(f, ctx) : [];
  const id = `bulk-${table}-${name}`;
  const n = countOf(rows.length, noun);

  const pickField = (k: string) => { const nf = fields.find((x) => x.name === k); setName(k); setVal(nf?.type === "check" ? true : ""); setErr(""); };
  const tags = String(val ?? "").split(",").map((s) => s.trim()).filter(Boolean);
  const shown = !f ? "" : f.type === "check" ? (val ? "Yes" : "No")
    : f.type === "company" ? ctx?.companies?.find((c) => c.id === val)?.name ?? ""
    : f.type === "select" ? opts.find((o) => o.value === val)?.label ?? String(val ?? "")
    : f.type === "tags" ? tags.join(", ") : String(val ?? "").trim();
  const empty = f?.type === "tags" ? tags.length === 0 : f?.type !== "check" && !shown;
  const mustFill = !!f && empty && requiredFields(table).includes(f.name);
  const preview = !f ? "" : f.type === "tags" && mode === "add" ? `Add ${f.label} "${shown}" To ${n}`
    : f.type === "tags" && mode === "remove" ? `Remove ${f.label} "${shown}" From ${n}`
    : mustFill ? `Pick A New ${f.label}` : empty ? `Clear ${f.label} On ${n}` : `Set ${f.label} To "${shown}" On ${n}`;
  const blocked = !f || mustFill || (empty && f.type === "tags" && mode !== "set");

  async function apply() {
    if (!f || blocked) return;
    setBusy(true); setErr("");
    const value = f.type === "tags" ? tags : val;
    const r = await bulkUpdate(table, rows.map((x) => x.id!).filter(Boolean), { [f.name]: value }, f.type === "tags" ? mode : "set");
    setBusy(false);
    if (!r.ok) { setErr(r.error); return; }
    router.refresh();
    if (r.failures.length) { setResult(r); toast(r.message, true); return; }
    toast(r.message); onDone(); onClose();
  }

  if (!fields.length) return null;
  return (
    <Drawer title={`Edit ${n}`} onClose={result ? () => { onDone(); onClose(); } : onClose} footer={result
      ? <button type="button" className="btn primary" onClick={() => { onDone(); onClose(); }}>Done</button>
      : <><button type="button" className="btn" onClick={onClose}>Cancel</button>
        <button type="button" className="btn primary" onClick={apply} disabled={busy || blocked}>{busy ? "Saving…" : `Apply To ${n}`}</button></>}>
      {result ? <>
        <p className="bulk-msg" role="status">{result.message}</p>
        <FailureList failures={result.failures} names={names} />
      </> : <>
        <div className="form-grid">
          <div className="field-row full"><label className="fl" htmlFor={`bulk-${table}-field`}>Field To Change</label>
            <select id={`bulk-${table}-field`} className="sel" value={name} onChange={(e) => pickField(e.target.value)}>{fields.map((x) => <option key={x.name} value={x.name}>{x.label}</option>)}</select></div>
          {f && <div className="field-row full">
            {f.type === "check" ? (
              <label className="check" htmlFor={id}><input id={id} type="checkbox" checked={Boolean(val)} onChange={(e) => setVal(e.target.checked)} />{f.label}: {val ? "Yes" : "No"}</label>
            ) : <>
              <label className="fl" htmlFor={id}>New {f.label}</label>
              {f.type === "select" ? <Picker key={id} id={id} value={(val as string) || null} onChange={(x) => setVal(x ?? "")} options={opts} emptyLabel="— Clear It —" placeholder="Search or choose…" />
                : f.type === "company" ? <Picker key={id} id={id} value={(val as string) || null} onChange={(x) => setVal(x ?? "")} emptyLabel={`— No ${term("company").singular} —`} placeholder="Search by name, DBA or domain…"
                    options={liveCompanies(ctx?.companies ?? []).map((c) => ({ value: c.id, label: c.name, sub: [c.dba, c.website].filter(Boolean).join(" · "), search: (c.aliases ?? []).join(" ") }))} />
                : f.type === "tags" ? <>
                  <div className="seg bulk-seg" role="group" aria-label="How To Change Tags">
                    {([["add", "Add"], ["remove", "Remove"], ["set", "Replace All"]] as const).map(([k, l]) => <button key={k} type="button" className={mode === k ? "on" : ""} aria-pressed={mode === k} onClick={() => setMode(k)}>{l}</button>)}
                  </div>
                  <input id={id} className="inp" value={String(val ?? "")} onChange={(e) => setVal(e.target.value)} placeholder="Comma separated" style={{ marginTop: 8 }} />
                </>
                : f.type === "money" || f.type === "percent" ? <NumberField key={id} id={id} value={val as string | number | null} onChange={(x) => setVal(x)} placeholder={f.placeholder}
                    prefix={f.type === "money" ? "$" : undefined} suffix={f.type === "percent" ? "%" : undefined} size={f.type === "money" ? "money" : "pct"} />
                : <input key={id} id={id} className="inp" value={String(val ?? "")} onChange={(e) => setVal(e.target.value)}
                    type={f.type === "date" ? "date" : f.type === "number" ? "number" : "text"} placeholder={f.placeholder} />}
            </>}
          </div>}
        </div>
        <p className="bulk-preview" aria-live="polite"><Icon name="check" />{preview}</p>
        {err && <p className="err">{err}</p>}
      </>}
    </Drawer>
  );
}

/** Modal: lists what will be deleted and only enables Delete once DELETE is typed exactly. */
export function BulkDeleteDialog<T extends { id?: string }>({ table, rows, noun, nameOf, onClose, onDone }: {
  table: string; rows: T[]; noun: Noun; nameOf: (r: T) => string; onClose: () => void; onDone: () => void;
}) {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [result, setResult] = useState<{ message: string; failures: BulkFailure[] } | null>(null);
  const router = useRouter(); const toast = useToast();
  const names = useMemo(() => nameList(rows, nameOf), [rows, nameOf]);
  const { shown, more } = previewNames(rows.map((r) => names.get(r.id ?? "") ?? "Untitled"));
  const n = countOf(rows.length, noun);
  const ok = isConfirmText(text);
  const note = cascadeNote(table);
  const inputId = `bulk-del-${table}`;

  async function go() {
    if (!ok || busy) return;
    setBusy(true); setErr("");
    const r = await bulkDelete(table, rows.map((x) => x.id!).filter(Boolean));
    setBusy(false);
    if (!r.ok) { setErr(r.error); return; }
    router.refresh();
    if (r.failures.length) { setResult(r); toast(r.message, true); return; }
    toast(r.message); onDone(); onClose();
  }
  const finish = () => { onDone(); onClose(); };

  if (result) return (
    <Modal title="Delete Results" onClose={finish} footer={<button type="button" className="btn primary" onClick={finish}>Done</button>}>
      <p className="bulk-msg" role="status">{result.message}</p>
      <FailureList failures={result.failures} names={names} />
    </Modal>
  );
  return (
    <Modal title={`Delete ${n}?`} tone="danger" autoDraft={false} onClose={onClose} initialFocus={`#${inputId}`} footer={<>
      <button type="button" className="btn" onClick={onClose}>Cancel</button>
      <button type="button" className="btn danger solid" onClick={go} disabled={!ok || busy} aria-describedby={`${inputId}-hint`}><Icon name="trash" />{busy ? "Deleting…" : `Delete ${n}`}</button>
    </>}>
      <ul className="bulk-names" aria-label="Will Be Deleted">
        {shown.map((x, i) => <li key={i} className="ell" title={x}>{x}</li>)}
        {more > 0 && <li className="note">And {more} More</li>}
      </ul>
      <div className="bulk-warn" role="note"><b>{table === "companies" ? "Nothing Else Is Removed." : "This Can't Be Undone."}</b>{note && <span> {note}</span>}</div>
      <form onSubmit={(e) => { e.preventDefault(); go(); }} className="field-row">
        <label className="fl" htmlFor={inputId}>Type {CONFIRM_WORD} To Confirm</label>
        <input id={inputId} className="inp" value={text} onChange={(e) => setText(e.target.value)} autoComplete="off" autoCorrect="off" autoCapitalize="characters" spellCheck={false}
          aria-invalid={text.length > 0 && !ok} placeholder={CONFIRM_WORD} />
        <span id={`${inputId}-hint`} className="note" style={{ marginTop: 4 }}>{ok ? "Ready." : `Type ${CONFIRM_WORD} in capitals to turn on the Delete button.`}</span>
      </form>
      {err && <p className="err">{err}</p>}
    </Modal>
  );
}
