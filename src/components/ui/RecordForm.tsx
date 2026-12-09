"use client";
import { NumberField } from "@/components/ui/NumberField";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Drawer } from "./Drawer";
import { Picker } from "./Picker";
import { AddressInput } from "./AddressInput";
import { PhasesEditor } from "./PhasesEditor";
import { cleanPhases } from "@/lib/services";
import { formatPhone, formatEin, formatZip, formatState, formatDomain, formatUrl, formatEmail, tidyCase } from "@/lib/format";
import { useToast } from "./Toast";
import { saveRecord } from "@/lib/actions";
import { DeleteConfirm } from "./DeleteConfirm";
import { cascadeNote } from "@/lib/bulk";
import type { FieldDef } from "@/lib/forms";
import type { CompanyLite, ContactLite, PickLists } from "@/lib/types";
import { fullName } from "@/lib/types";
import { term } from "@/lib/terms";
import { companyPickList } from "@/lib/companies";
import { BusinessLookup } from "@/components/crm/BusinessLookup";
import { useDraft } from "@/lib/drafts/useDraft";
import type { BusinessDetails } from "@/app/api/address/route";

export type FormCtx = { pickLists: PickLists; companies?: CompanyLite[]; contacts?: ContactLite[]; options?: Record<string, { value: string; label: string }[]> };
const toLocal = (iso: unknown) => { if (!iso) return ""; const d = new Date(String(iso)); if (isNaN(+d)) return ""; const p = (n: number) => String(n).padStart(2, "0"); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`; };

/** One drawer form for every record type. Fields come from lib/forms.ts. */
export function RecordForm({ table, title, fields, initial, fixed, ctx, onClose, afterSave, extra, deletable, excludeContactId, headerExtra, onFieldChange, googleLookup }: {
  table: string; title: string; fields: FieldDef[]; initial?: Record<string, unknown> & { id?: string };
  fixed?: Record<string, unknown>; ctx: FormCtx; onClose: () => void;
  afterSave?: (id: string) => Promise<void> | void; extra?: React.ReactNode; deletable?: boolean; excludeContactId?: string; headerExtra?: React.ReactNode;
  /** Called when a field changes; return other fields to fill in at the same time. */
  onFieldChange?: (name: string, value: unknown, values: Record<string, unknown>) => Record<string, unknown> | void;
  /** Companies: show "Find On Google" to fill the form from a Google business listing. */
  googleLookup?: boolean;
}) {
  const [v, setV] = useState<Record<string, unknown>>(() => {
    const o: Record<string, unknown> = {};
    fields.forEach((f) => {
      const x = initial?.[f.name];
      o[f.name] = f.type === "lines" ? ((x as string[] | undefined) ?? []).join("\n") : f.type === "phases" ? cleanPhases(x) : f.type === "multi" ? ((x as string[] | undefined) ?? []) : f.type === "tags" ? ((x as string[] | undefined) ?? []).join(", ") : f.type === "check" ? Boolean(x) : f.type === "datetime" ? toLocal(x) : (x ?? "");
    });
    return o;
  });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [confirmDel, setConfirmDel] = useState(false);
  const [added, setAdded] = useState<Record<string, string[]>>({});
  const [newCos, setNewCos] = useState<CompanyLite[]>([]); // companies added from the company picker
  const router = useRouter();
  const toast = useToast();
  // Values found on Google for columns this form doesn't show (saved with the record), and the address for a new primary location.
  const [hiddenVals, setHiddenVals] = useState<Record<string, unknown>>({});
  const [gAddr, setGAddr] = useState<BusinessDetails | null>(null);

  // Never Lose My Work: everything typed here is kept as a draft until it's saved or undone on purpose.
  const draft = useDraft({
    form: `${table}:${initial?.id ?? "new"}${fixed && !initial?.id ? `:${Object.values(fixed).filter((x) => typeof x === "string").join(":")}` : ""}`,
    label: title, value: v, setValue: setV,
    version: (initial?.updated_at as string | undefined) ?? null,
    save: () => submit(),
  });
  const close = () => draft.requestClose(onClose);

  function applyGoogle(d: BusinessDetails) {
    const shown = new Set(fields.map((f) => f.name));
    // Google-only facts are always refreshed; everything else only fills empty fields.
    const always: Record<string, unknown> = { google_place_id: d.place_id, google_maps_url: d.maps_url || null, google_rating: d.rating, google_review_count: d.review_count, business_hours: d.hours };
    const ifEmpty: Record<string, unknown> = { name: d.name, main_phone: formatPhone(d.phone), website: d.website, industry: d.category ? tidyCase(d.category) : "" };
    const vis: Record<string, unknown> = {}, hid: Record<string, unknown> = {};
    for (const [k, x] of Object.entries(always)) {
      if (!shown.has(k)) { hid[k] = x; continue; }
      const f = fields.find((y) => y.name === k)!;
      vis[k] = f.type === "lines" ? ((x as string[]) ?? []).join("\n") : x ?? "";
    }
    for (const [k, x] of Object.entries(ifEmpty)) if (x && shown.has(k) && !String(v[k] ?? "").trim()) vis[k] = x;
    setV((p) => ({ ...p, ...vis }));
    setHiddenVals(hid);
    setGAddr(d.address1 || d.city ? d : null);
  }
  const set = (k: string, x: unknown) => {
    const more = onFieldChange?.(k, x, { ...v, [k]: x });
    setV((p) => ({ ...p, [k]: x, ...(more ?? {}) }));
  };

  /** Resolves true only when the server confirmed the save (then the draft is deleted). */
  async function submit(e?: React.FormEvent): Promise<boolean> {
    e?.preventDefault();
    for (const f of fields) if (f.required && !String(v[f.name] ?? "").trim()) { setErr(`${f.label} is required.`); return false; }
    setBusy(true); setErr("");
    const out: Record<string, unknown> = { ...hiddenVals, ...fixed };
    fields.forEach((f) => {
      const x = v[f.name];
      if (f.type === "lines") out[f.name] = String(x ?? "").split("\n").map((s) => s.trim()).filter(Boolean);
      else if (f.type === "phases") out[f.name] = cleanPhases(x);
      else if (f.type === "multi") out[f.name] = Array.isArray(x) ? x : [];
      else if (f.type === "tags") out[f.name] = String(x ?? "").split(",").map((s) => s.trim()).filter(Boolean);
      else if (f.type === "number" || f.type === "money" || f.type === "percent") out[f.name] = x === "" || x == null ? null : Number(x);
      else if (f.type === "datetime") out[f.name] = x ? new Date(String(x)).toISOString() : null;
      else if (typeof x === "string" && x.trim()) {
        const t = f.type;
        out[f.name] = t === "phone" ? formatPhone(x) : t === "ein" ? formatEin(x) : t === "zip" ? formatZip(x) : t === "state" ? formatState(x)
          : t === "domain" ? formatDomain(x) : t === "url" ? formatUrl(x) : t === "email" ? formatEmail(x) : f.tidy ? tidyCase(x) : x.trim();
      } else out[f.name] = x;
    });
    const r = await saveRecord(table, initial?.id ?? null, out);
    if (!r.ok) { setErr(r.error); setBusy(false); return false; } // the draft stays
    // A new company found on Google gets its address as the primary location.
    if (googleLookup && !initial?.id && r.id && gAddr) {
      await saveRecord("company_locations", null, { company_id: r.id, name: "Main Office", is_primary: true, address1: gAddr.address1, city: gAddr.city, state: gAddr.state, postal_code: gAddr.postal_code, phone: formatPhone(gAddr.phone) || null });
    }
    if (afterSave && r.id) await afterSave(r.id);
    draft.clear();
    toast(initial?.id ? "Saved" : `${title.replace(/^(Add|New) /, "")} Added`);
    setBusy(false); router.refresh(); onClose();
    return true;
  }
  const delName = String(initial?.name ?? initial?.title ?? initial?.full_name ?? title.replace(/^Edit /, ""));

  const opts = (f: FieldDef) => f.options ?? (f.pickList ? ctx.pickLists[f.pickList] ?? [] : []);

  return (
    <Drawer title={title} onClose={close} autoDraft={false} headerExtra={headerExtra} footer={
      <>
        {deletable && initial?.id && <button type="button" className="btn ghost danger" onClick={() => setConfirmDel(true)} style={{ marginRight: "auto" }}>Delete</button>}
        <button type="button" className="btn" onClick={close}>Cancel</button>
        <button type="button" className="btn primary shimmer" onClick={() => submit()} disabled={busy}>{busy ? "Saving…" : initial?.id ? "Save Changes" : "Save"}</button>
      </>
    }>
      <form className="form-grid" onSubmit={submit}>
        {draft.banner}
        {googleLookup && <div className="full"><BusinessLookup id={`f-${table}-google`} onPick={applyGoogle} /></div>}
        {fields.map((f) => {
          const id = `f-${table}-${f.name}`;
          return (
            <div key={f.name} className={`field-row ${f.full || f.type === "textarea" || f.type === "lines" || f.type === "phases" ? "full" : ""}`}>
              {f.type === "check" ? (
                <label className="check" htmlFor={id}><input id={id} type="checkbox" checked={Boolean(v[f.name])} onChange={(e) => set(f.name, e.target.checked)} />{f.label}</label>
              ) : (
                <>
                  <label className="fl" htmlFor={id} id={`${id}-l`}>{f.label}{f.required && " *"}{f.phase === "Discovery" && <span className="phase disc" style={{ marginLeft: 6 }}>Discovery</span>}</label>
                  {f.type === "lines" ? <textarea id={id} className="inp" value={String(v[f.name] ?? "")} onChange={(e) => set(f.name, e.target.value)} placeholder={f.placeholder ?? "One item per line"} />
                    : f.type === "phases" ? <PhasesEditor id={id} value={v[f.name] as ReturnType<typeof cleanPhases>} onChange={(x) => set(f.name, x)} />
                    : f.type === "multi" ? (
                      <div className="chips" role="group" aria-labelledby={`${id}-l`}>
                        {(ctx.options?.[f.name] ?? []).length === 0 && <span className="note">Nothing to choose yet.</span>}
                        {(ctx.options?.[f.name] ?? []).map((o) => { const cur = (v[f.name] as string[]) ?? []; const on = cur.includes(o.value);
                          return <button type="button" key={o.value} className={`chip ${on ? "on" : ""}`} aria-pressed={on} onClick={() => set(f.name, on ? cur.filter((y) => y !== o.value) : [...cur, o.value])}>{o.label}</button>; })}
                      </div>
                    ) : f.type === "textarea" ? <textarea id={id} className="inp" value={String(v[f.name] ?? "")} onChange={(e) => set(f.name, e.target.value)} placeholder={f.placeholder} />
                    : f.type === "select" && ctx.options?.[f.name] ? (
                      <Picker id={id} value={(v[f.name] as string) || null} onChange={(x) => set(f.name, x ?? "")} emptyLabel="— Choose —" placeholder="Search or choose…" options={ctx.options[f.name]} />
                    ) : f.type === "select" ? (
                      <Picker id={id} value={(v[f.name] as string) || null} onChange={(x) => set(f.name, x ?? "")} emptyLabel="— Choose —" placeholder="Search or choose…"
                        options={[...new Set([...opts(f), ...(added[f.pickList ?? ""] ?? []), ...(v[f.name] ? [String(v[f.name])] : [])])].map((o) => ({ value: o, label: o }))}
                        onCreate={f.pickList ? async (label) => {
                          const r = await saveRecord("pick_list_items", null, { list_key: f.pickList, value: label, sort_order: 999 });
                          if (!r.ok && !r.error.includes("already exists")) { toast(r.error, true); return null; }
                          setAdded((a) => ({ ...a, [f.pickList!]: [...(a[f.pickList!] ?? []), label] }));
                          toast(`Added "${label}"`); return label;
                        } : undefined} />
                    ) : f.type === "company" ? (
                      <Picker id={id} value={(v[f.name] as string) || null} onChange={(x) => set(f.name, x ?? "")} emptyLabel={`— No ${term("company").singular} —`}
                        createHint={`Creates a new ${term("company").inSentence} you can fill in later`}
                        onCreate={async (label) => {
                          const r = await saveRecord("companies", null, { name: tidyCase(label), status: "Lead" });
                          if (!r.ok || !r.id) { toast(r.ok ? "Could not add it." : r.error, true); return null; }
                          setNewCos((a) => [...a, { id: r.id!, name: tidyCase(label), dba: null, aliases: [], website: null }]);
                          toast(`Added ${term("company").singular} "${tidyCase(label)}"`); return r.id!;
                        }}
                        options={companyPickList([...(ctx.companies ?? []), ...newCos], v[f.name] as string | null).map((c) => ({ value: c.id, label: c.label, sub: [c.dba, c.website].filter(Boolean).join(" · "), search: (c.aliases ?? []).join(" ") }))} />
                    ) : f.type === "contact" ? (
                      <Picker id={id} value={(v[f.name] as string) || null} onChange={(x) => set(f.name, x ?? "")} emptyLabel="— Nobody (Top Of Org Chart) —"
                        options={(ctx.contacts ?? []).filter((c) => c.id !== excludeContactId && (!v.company_id || c.company_id === v.company_id)).map((c) => ({ value: c.id, label: fullName(c), sub: c.job_title ?? undefined }))} />
                    ) : f.type === "money" || f.type === "percent" ? (
                      <NumberField id={id} value={v[f.name] as string | number | null} onChange={(x) => set(f.name, x)} placeholder={f.placeholder}
                        prefix={f.type === "money" ? "$" : undefined} suffix={f.type === "percent" ? "%" : undefined} size={f.type === "money" ? "money" : "pct"} />
                    ) : f.type === "address" ? (
                      <AddressInput id={id} value={String(v[f.name] ?? "")} onChange={(x) => set(f.name, x)}
                        onPick={(a) => setV((prev) => ({ ...prev, [f.name]: a.address1, city: a.city || prev.city, state: a.state || prev.state, postal_code: a.postal_code || prev.postal_code }))} />
                    ) : (
                      <input id={id} className="inp" value={String(v[f.name] ?? "")} onChange={(e) => set(f.name, e.target.value)} placeholder={f.placeholder}
                        type={f.type === "number" ? "number" : f.type === "date" ? "date" : f.type === "datetime" ? "datetime-local" : f.type === "email" ? "email" : f.type === "phone" ? "tel" : "text"}
                        inputMode={f.type === "phone" ? "tel" : f.type === "zip" || f.type === "ein" ? "numeric" : undefined}
                        onBlur={(e) => { const x = e.target.value; if (!x.trim()) return; const t = f.type; const nv = t === "phone" ? formatPhone(x) : t === "ein" ? formatEin(x) : t === "zip" ? formatZip(x) : t === "state" ? formatState(x) : t === "domain" ? formatDomain(x) : null; if (nv !== null && nv !== x) set(f.name, nv); }}
                        />
                    )}
                  {f.help && <span className="note" style={{ marginTop: 4 }}>{f.help}</span>}
                </>
              )}
            </div>
          );
        })}
        {extra && <div className="full">{extra}</div>}
        <button type="submit" hidden />
      </form>
      {err && <p className="err">{err}</p>}
      {confirmDel && initial?.id && <DeleteConfirm table={table} id={initial.id} name={delName} note={cascadeNote(table, true) ?? undefined}
        onClose={() => setConfirmDel(false)} onDeleted={() => { setConfirmDel(false); draft.clear(); toast("Deleted"); router.refresh(); onClose(); }} />}
    </Drawer>
  );
}
