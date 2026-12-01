"use client";
import "@/components/docs/docs.css";
import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { DataTable } from "@/components/ui/DataTable";
import { Icon } from "@/components/ui/Icon";
import { RichText } from "@/components/ui/RichText";
import { useToast } from "@/components/ui/Toast";
import { DocPreview } from "@/components/docs/DocPreview";
import { FieldChips } from "@/components/docs/DocEditor";
import { deleteTemplate, saveTemplate, type TemplateInput } from "@/lib/docs/actions";
import { docFromTemplate } from "@/lib/docs/convert";
import { computeTotals } from "@/lib/docs/pricing";
import { FILL_FIELDS, TEMPLATE_CATEGORIES, type DocLookups, type DocTemplateRow, type OrgSettings, type TemplateSection } from "@/lib/docs/types";
import { term } from "@/lib/terms";

const blank = (): TemplateInput => ({ id: null, name: "", category: "General", description: "", title: "", body: "", sections: [], show_signatures: false, sort: 500, active: true });
const toInput = (t: DocTemplateRow): TemplateInput => ({ ...t, sections: t.sections.map((s) => ({ ...s })) });
const fmt = (iso: string) => new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });

/** Settings → Document Templates: the starting wording for new general documents. */
export function TemplatesEditor({ templates, org, lookups }: { templates: DocTemplateRow[]; org: OrgSettings; lookups: DocLookups }) {
  const [editing, setEditing] = useState<TemplateInput | null>(null);
  const doc = term("document");
  if (editing) return <TemplateForm key={editing.id ?? "new"} initial={editing} org={org} lookups={lookups} onClose={() => setEditing(null)} onDuplicate={(t) => setEditing({ ...t, id: null, name: `${t.name} (Copy)` })} />;
  return (
    <>
      <div className="set-h">
        <div><h2>{doc.singular} Templates</h2><p>Starting points for letters, NDAs and other {doc.inSentencePlural}. Edit the wording once here; new {doc.inSentencePlural} made from a template start with it. {doc.plural} you already made don&apos;t change.</p></div>
        <div className="set-acts"><Link className="btn" href="/documents/new"><Icon name="eye" />See The Picker</Link><button className="btn primary" onClick={() => setEditing(blank())}><Icon name="plus" />New Template</button></div>
      </div>
      <section className="card size-xl">
        <div className="c-h"><span className="dot" /><h3>Templates</h3><span className="meta">{templates.length} Templates</span></div>
        <DataTable tableKey="doc-templates" rows={templates} bulk={{ table: "document_templates", noun: { singular: "Template", plural: "Templates" }, nameOf: (t) => t.name }} onRowClick={(t) => setEditing(toInput(t))} empty="No templates yet. Click New Template to make one." columns={[
          { key: "name", label: "Template", width: 3, render: (t) => <span className="ell"><b>{t.name}</b>{!t.active && <span className="pill p-mute" style={{ marginLeft: 8 }}>Hidden</span>}</span>, text: (t) => t.name },
          { key: "category", label: "Category", width: 1.3, render: (t) => <span className="tag">{t.category}</span>, text: (t) => t.category },
          { key: "sections", label: "Sections", width: 1, numeric: true, text: (t) => String(t.sections.length), sortValue: (t) => t.sections.length },
          { key: "sig", label: "Signatures", width: 1.1, text: (t) => (t.show_signatures ? "Yes" : "No"), render: (t) => <span className={`pill ${t.show_signatures ? "p-done" : "p-mute"}`}>{t.show_signatures ? "Yes" : "No"}</span> },
          { key: "updated", label: "Last Edited", width: 1.3, text: (t) => fmt(t.updated_at), sortValue: (t) => t.updated_at },
        ]} />
      </section>
      <section className="card size-xl">
        <div className="c-h"><span className="dot" /><h3>Fill-In Fields</h3></div>
        <p className="note" style={{ margin: 0 }}>Use these anywhere in a template. They fill in from the {doc.inSentence}&apos;s {term("company").inSentence}, {term("contact").inSentence} and dates. A field with nothing to fill in prints as a blank line.</p>
        <div className="chips" style={{ marginTop: 8 }}>{FILL_FIELDS.map((f) => <span key={f.token} className="tag" title={f.label}>{f.label} <span className="mono" style={{ marginLeft: 6, opacity: .8 }}>{f.token}</span></span>)}</div>
      </section>
    </>
  );
}

function TemplateForm({ initial, org, lookups, onClose, onDuplicate }: { initial: TemplateInput; org: OrgSettings; lookups: DocLookups; onClose: () => void; onDuplicate: (t: TemplateInput) => void }) {
  const [t, setT] = useState<TemplateInput>(initial);
  const [open, setOpen] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirmDel, setConfirmDel] = useState(false);
  const toast = useToast(); const router = useRouter();
  const dirty = JSON.stringify(t) !== JSON.stringify(initial);
  const set = (p: Partial<TemplateInput>) => setT((x) => ({ ...x, ...p }));
  const setSec = (i: number, p: Partial<TemplateSection>) => set({ sections: t.sections.map((s, j) => (j === i ? { ...s, ...p } : s)) });
  const mv = (i: number, d: number) => { const j = i + d; if (j < 0 || j >= t.sections.length) return; const a = [...t.sections]; [a[i], a[j]] = [a[j], a[i]]; set({ sections: a }); };
  const preview = useMemo(() => {
    const today = new Date().toISOString().slice(0, 10);
    const row: DocTemplateRow = { id: "preview", name: t.name, category: t.category, description: t.description, title: t.title || null, body: t.body, sections: t.sections, show_signatures: t.show_signatures, sort: 0, active: true, updated_at: today };
    const d = { ...docFromTemplate(row, org, today), number: "DOC-Preview" };
    return { doc: d, totals: computeTotals(d), status: "Draft" };
  }, [t, org]);

  async function save() {
    setBusy(true); const r = await saveTemplate(t); setBusy(false);
    if (!r.ok) return toast(r.error, true);
    toast("Template Saved"); router.refresh(); onClose();
  }
  async function remove() {
    if (!t.id) return onClose();
    setBusy(true); const r = await deleteTemplate(t.id); setBusy(false);
    if (!r.ok) return toast(r.error ?? "Could not delete.", true);
    toast("Template Deleted"); router.refresh(); onClose();
  }
  const cats = Array.from(new Set([...TEMPLATE_CATEGORIES, t.category].filter(Boolean)));
  return (
    <>
      <div className="set-h">
        <div><button className="linkbtn" onClick={() => { if (!dirty || window.confirm("Leave without saving?")) onClose(); }}>← All Templates</button><h2>{t.id ? t.name || "Untitled Template" : "New Template"}</h2><p>Changes apply to new {term("document").inSentencePlural} only.</p></div>
        <div className="set-acts">
          {t.id && <Link className="btn" href={`/documents?new=document&template=${t.id}`}><Icon name="doc" />Use This Template</Link>}
          {t.id && <button className="btn" onClick={() => onDuplicate(t)}><Icon name="copy" />Duplicate</button>}
          <button className="btn primary" onClick={save} disabled={busy || !dirty}>{busy ? "Saving…" : "Save Template"}</button>
        </div>
      </div>
      <div className="tpl-two">
        <div style={{ display: "flex", flexDirection: "column", gap: "var(--sl-gap)", minWidth: 0 }}>
          <section className="card">
            <div className="c-h"><span className="dot" /><h3>Template</h3></div>
            <div className="form-grid">
              <div className="field-row"><label className="fl" htmlFor="tp-name">Template Name</label><input id="tp-name" className="inp" value={t.name} onChange={(e) => set({ name: e.target.value })} /></div>
              <div className="field-row"><label className="fl" htmlFor="tp-cat">Category</label>
                <input id="tp-cat" className="inp" list="tp-cats" value={t.category} onChange={(e) => set({ category: e.target.value })} />
                <datalist id="tp-cats">{cats.map((c) => <option key={c} value={c} />)}</datalist></div>
              <div className="field-row full"><label className="fl" htmlFor="tp-desc">Short Description (Shown In The Picker)</label><input id="tp-desc" className="inp" value={t.description ?? ""} onChange={(e) => set({ description: e.target.value })} /></div>
              <div className="field-row full"><label className="fl" htmlFor="tp-title">Title Printed On The Page (Optional)</label><input id="tp-title" className="inp" value={t.title ?? ""} placeholder="e.g. Confidentiality & Non-Disclosure Agreement" onChange={(e) => set({ title: e.target.value })} /></div>
            </div>
            <label className="check" htmlFor="tp-sig"><input id="tp-sig" type="checkbox" checked={t.show_signatures} onChange={(e) => set({ show_signatures: e.target.checked })} />Include A Signature Block</label>
            <label className="check" htmlFor="tp-act"><input id="tp-act" type="checkbox" checked={t.active !== false} onChange={(e) => set({ active: e.target.checked })} />Show In The New {term("document").singular} Picker</label>
          </section>
          <section className="card">
            <div className="c-h"><span className="dot" /><h3>Body</h3></div>
            <div className="field-row"><label className="fl" id="tp-body-label" htmlFor="tp-body">Opening Text</label>
              <RichText id="tp-body" value={t.body} onChange={(v) => set({ body: v })} minHeight={160} placeholder="The letter, or the opening paragraph of an agreement…" />
              <FieldChips target="tp-body" /></div>
          </section>
          <section className="card" style={{ "--c": "var(--sl-blue-soft)" } as React.CSSProperties}>
            <div className="c-h"><span className="dot" /><h3>Numbered Sections</h3><span className="meta">{t.sections.filter((s) => s.included).length} On By Default</span></div>
            <p className="note" style={{ margin: 0 }}>Printed after the body and numbered automatically. Sections that are off start switched off on new {term("document").inSentencePlural}, so you can turn them on when needed.</p>
            {t.sections.map((s, i) => (
              <div key={i} className="trow" style={{ flexDirection: "column", alignItems: "stretch" }}>
                <div style={{ display: "flex", gap: 8, alignItems: "center", minWidth: 0 }}>
                  <input type="checkbox" checked={s.included} onChange={(e) => setSec(i, { included: e.target.checked })} aria-label={`Include ${s.title} By Default`} style={{ width: 18, height: 18, accentColor: "var(--sl-yellow)" }} />
                  <span className="mono" style={{ color: "var(--sl-faint)" }}>{i + 1}</span>
                  <button className="ell" style={{ flex: 1, minWidth: 0, textAlign: "left", background: "none", border: 0, fontWeight: 600, padding: 0 }} onClick={() => setOpen(open === i ? null : i)}>{s.title || "Untitled Section"}</button>
                  {s.optional && <span className="pill p-gold">Optional</span>}
                  <button className="btn icon sm ghost" aria-label="Move Section Up" title="Move Up" onClick={() => mv(i, -1)}>↑</button>
                  <button className="btn icon sm ghost" aria-label="Move Section Down" title="Move Down" onClick={() => mv(i, 1)}>↓</button>
                  <button className="btn icon sm ghost" aria-label="Edit Section" title="Edit" onClick={() => setOpen(open === i ? null : i)}><Icon name="edit" /></button>
                </div>
                {open === i && <div style={{ display: "flex", flexDirection: "column", gap: 8, marginTop: 8 }}>
                  <div className="field-row"><label className="fl" htmlFor={`tps-t-${i}`}>Section Title</label><input id={`tps-t-${i}`} className="inp" value={s.title} onChange={(e) => setSec(i, { title: e.target.value })} /></div>
                  <div className="field-row"><label className="fl" id={`tps-b-${i}-label`} htmlFor={`tps-b-${i}`}>Section Text</label><RichText id={`tps-b-${i}`} value={s.body} onChange={(v) => setSec(i, { body: v })} /><FieldChips target={`tps-b-${i}`} /></div>
                  <label className="check" htmlFor={`tps-o-${i}`}><input id={`tps-o-${i}`} type="checkbox" checked={!!s.optional} onChange={(e) => setSec(i, { optional: e.target.checked })} />Mark As Optional</label>
                  <div><button className="btn sm danger" onClick={() => { set({ sections: t.sections.filter((_, j) => j !== i) }); setOpen(null); }}><Icon name="trash" />Remove Section</button></div>
                </div>}
              </div>
            ))}
            <div><button className="btn sm" onClick={() => { set({ sections: [...t.sections, { title: "New Section", body: "", included: true }] }); setOpen(t.sections.length); }}><Icon name="plus" />Add Section</button></div>
          </section>
          {t.id && <section className="card" style={{ "--c": "var(--sl-red)" } as React.CSSProperties}>
            <div className="c-h"><span className="dot" /><h3>Delete</h3></div>
            {!confirmDel ? <div><button className="btn sm danger" onClick={() => setConfirmDel(true)}><Icon name="trash" />Delete Template</button></div> : <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
              <span className="note">Delete “{t.name}”? {term("document").plural} already made from it stay as they are.</span>
              <button className="btn sm danger" onClick={remove} disabled={busy}>Yes, Delete</button><button className="btn sm ghost" onClick={() => setConfirmDel(false)}>Cancel</button></div>}
          </section>}
        </div>
        <div className="tpl-prev">
          <div className="prevtools"><span className="eyebrow">Preview</span><span className="note">Blank lines fill in from the client</span></div>
          <DocPreview doc={preview.doc} totals={preview.totals} org={org} lookups={lookups} status={preview.status} />
        </div>
      </div>
    </>
  );
}
