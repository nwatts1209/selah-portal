"use client";
import { useId, useState } from "react";
import { marked } from "marked";
import { Icon } from "@/components/ui/Icon";
import { ICONS, type ContentData, type Faq, type FieldSpec, type SectionSpec, type Tile } from "@/lib/website";

type Change = (k: string, v: unknown) => void;
const str = (v: unknown) => (typeof v === "string" ? v : "");
const arr = <T,>(v: unknown): T[] => (Array.isArray(v) ? (v as T[]) : []);

/** All sections of one page, each as a card. */
export function ContentForm({ sections, data, onChange, siteUrl }: { sections: SectionSpec[]; data: ContentData; onChange: Change; siteUrl: string }) {
  return (
    <div className="grid">
      {sections.map((s) => (
        <section key={s.title} className="card size-xl">
          <div className="c-h"><span className="dot" /><h3>{s.title}</h3>
            {s.where && <a className="linkbtn" href={`${siteUrl}${s.where}`} target="_blank" rel="noopener">View On Site ↗</a>}
          </div>
          {s.hint && <p className="note" style={{ margin: "-4px 0 12px" }}>{s.hint}</p>}
          {s.link && <a className="btn" href={s.link.href}>{s.link.label}</a>}
          {s.fields.length > 0 && <div className="form-grid web-form">
            {s.fields.map((f) => (
              <div key={f.k} className={f.full || ["list", "tiles", "faqs", "markdown"].includes(f.kind) ? "full" : ""}>
                <Field f={f} value={data[f.k]} onChange={(v) => onChange(f.k, v)} siteUrl={siteUrl} />
              </div>
            ))}
          </div>}
        </section>
      ))}
    </div>
  );
}

export function Field({ f, value, onChange, siteUrl }: { f: FieldSpec; value: unknown; onChange: (v: unknown) => void; siteUrl?: string }) {
  const id = useId();
  const label = <label className="fl" htmlFor={id}>{f.label}</label>;
  const hint = f.hint ? <p className="note" style={{ margin: "4px 0 0" }}>{f.hint}</p> : null;
  switch (f.kind) {
    case "text":
    case "url":
      return <div className="field-row">{label}<input id={id} className="inp" type={f.kind === "url" ? "url" : "text"} placeholder={f.kind === "url" ? "https://" : undefined} value={str(value)} onChange={(e) => onChange(e.target.value)} />{hint}</div>;
    case "textarea":
      return <div className="field-row">{label}<textarea id={id} className="inp" rows={3} value={str(value)} onChange={(e) => onChange(e.target.value)} />{hint}</div>;
    case "seoTitle":
    case "seoDescription": {
      const max = f.kind === "seoTitle" ? 60 : 160;
      const n = str(value).length;
      return (
        <div className="field-row">
          <label className="fl" htmlFor={id}>{f.label} <span className={`web-count ${n > max ? "over" : n >= max * 0.7 ? "good" : ""}`}>{n} / {max}</span></label>
          {f.kind === "seoTitle"
            ? <input id={id} className="inp" value={str(value)} onChange={(e) => onChange(e.target.value)} />
            : <textarea id={id} className="inp" rows={2} value={str(value)} onChange={(e) => onChange(e.target.value)} />}
          <p className="note" style={{ margin: "4px 0 0" }}>{n > max ? `Google will cut this off after about ${max} characters.` : f.kind === "seoTitle" ? "Aim for 45–60 characters." : "Aim for 120–160 characters."}</p>
        </div>
      );
    }
    case "bool":
      return <label className="check" htmlFor={id}><input id={id} type="checkbox" checked={value !== false} onChange={(e) => onChange(e.target.checked)} />{f.label}</label>;
    case "icon":
      return (
        <div className="field-row">{label}
          <select id={id} className="sel" value={str(value) || "compass"} onChange={(e) => onChange(e.target.value)}>{ICONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</select>
        </div>
      );
    case "markdown":
      return <MarkdownField id={id} label={f.label} value={str(value)} onChange={onChange} siteUrl={siteUrl} />;
    case "list":
      return <ListField label={f.label} itemLabel={f.itemLabel ?? "Item"} value={arr<string>(value)} onChange={onChange} />;
    case "tiles":
      return <TilesField label={f.label} itemLabel={f.itemLabel ?? "Tile"} opts={f.tile ?? {}} value={arr<Tile>(value)} onChange={onChange} />;
    case "faqs":
      return <FaqsField label={f.label} value={arr<Faq>(value)} onChange={onChange} />;
  }
}

/** Up / down / remove buttons shared by every list. */
function RowTools({ i, n, move, remove, what }: { i: number; n: number; move: (from: number, to: number) => void; remove: () => void; what: string }) {
  return (
    <div className="web-tools">
      <button type="button" className="btn icon sm" disabled={i === 0} onClick={() => move(i, i - 1)} aria-label={`Move ${what} Up`} title="Move Up">↑</button>
      <button type="button" className="btn icon sm" disabled={i === n - 1} onClick={() => move(i, i + 1)} aria-label={`Move ${what} Down`} title="Move Down">↓</button>
      <button type="button" className="btn icon sm danger" onClick={remove} aria-label={`Remove ${what}`} title="Remove"><Icon name="trash" /></button>
    </div>
  );
}
function useList<T>(value: T[], onChange: (v: unknown) => void) {
  return {
    set: (i: number, v: T) => onChange(value.map((x, j) => (j === i ? v : x))),
    add: (v: T) => onChange([...value, v]),
    remove: (i: number) => onChange(value.filter((_, j) => j !== i)),
    move: (from: number, to: number) => { const c = [...value]; const [x] = c.splice(from, 1); c.splice(to, 0, x); onChange(c); },
  };
}

function ListField({ label, itemLabel, value, onChange }: { label: string; itemLabel: string; value: string[]; onChange: (v: unknown) => void }) {
  const l = useList(value, onChange);
  return (
    <fieldset className="web-fs">
      <legend className="fl">{label} <span className="web-n">{value.length}</span></legend>
      {value.map((v, i) => (
        <div className="web-row" key={i}>
          <input className="inp" aria-label={`${itemLabel} ${i + 1}`} value={v} onChange={(e) => l.set(i, e.target.value)} />
          <RowTools i={i} n={value.length} move={l.move} remove={() => l.remove(i)} what={itemLabel} />
        </div>
      ))}
      <button type="button" className="btn sm" onClick={() => l.add("")}><Icon name="plus" />Add {itemLabel}</button>
    </fieldset>
  );
}

function TilesField({ label, itemLabel, opts, value, onChange }: { label: string; itemLabel: string; opts: { icon?: boolean; href?: boolean }; value: Tile[]; onChange: (v: unknown) => void }) {
  const l = useList(value, onChange);
  return (
    <fieldset className="web-fs">
      <legend className="fl">{label} <span className="web-n">{value.length}</span></legend>
      <div className="web-tiles">
        {value.map((t, i) => (
          <div className="web-tile" key={i}>
            <div className="web-tile-h"><span className="eyebrow">{itemLabel} {i + 1}</span><RowTools i={i} n={value.length} move={l.move} remove={() => l.remove(i)} what={itemLabel} /></div>
            <div className="field-row"><label className="fl">Title<input className="inp" value={t.title ?? ""} onChange={(e) => l.set(i, { ...t, title: e.target.value })} /></label></div>
            <div className="field-row"><label className="fl">Text<textarea className="inp" rows={3} value={t.text ?? ""} onChange={(e) => l.set(i, { ...t, text: e.target.value })} /></label></div>
            {(opts.icon || opts.href) && (
              <div className="web-tile-x">
                {opts.icon && <label className="fl">Icon<select className="sel" value={t.icon ?? "compass"} onChange={(e) => l.set(i, { ...t, icon: e.target.value })}>{ICONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</select></label>}
                {opts.href && <label className="fl">Link (Optional)<input className="inp" placeholder="/services/…" value={t.href ?? ""} onChange={(e) => l.set(i, { ...t, href: e.target.value })} /></label>}
              </div>
            )}
          </div>
        ))}
      </div>
      <button type="button" className="btn sm" onClick={() => l.add(opts.icon ? { title: "", text: "", icon: "compass" } : { title: "", text: "" })}><Icon name="plus" />Add {itemLabel}</button>
    </fieldset>
  );
}

function FaqsField({ label, value, onChange }: { label: string; value: Faq[]; onChange: (v: unknown) => void }) {
  const l = useList(value, onChange);
  return (
    <fieldset className="web-fs">
      <legend className="fl">{label} <span className="web-n">{value.length}</span></legend>
      {value.map((f, i) => (
        <div className="web-tile" key={i}>
          <div className="web-tile-h"><span className="eyebrow">Question {i + 1}</span><RowTools i={i} n={value.length} move={l.move} remove={() => l.remove(i)} what="Question" /></div>
          <label className="fl">Question<input className="inp" value={f.q ?? ""} onChange={(e) => l.set(i, { ...f, q: e.target.value })} /></label>
          <label className="fl">Answer<textarea className="inp" rows={3} value={f.a ?? ""} onChange={(e) => l.set(i, { ...f, a: e.target.value })} /></label>
        </div>
      ))}
      <button type="button" className="btn sm" onClick={() => l.add({ q: "", a: "" })}><Icon name="plus" />Add Question</button>
    </fieldset>
  );
}

export function MarkdownField({ id, label, value, onChange, rows = 14 }: { id: string; label: string; value: string; onChange: (v: unknown) => void; siteUrl?: string; rows?: number }) {
  const [preview, setPreview] = useState(false);
  return (
    <div className="field-row">
      <div className="web-md-h">
        <label className="fl" htmlFor={id} style={{ margin: 0 }}>{label}</label>
        <div className="yn" role="group" aria-label="Write Or Preview">
          <button type="button" className={!preview ? "on" : ""} onClick={() => setPreview(false)}>Write</button>
          <button type="button" className={preview ? "on" : ""} onClick={() => setPreview(true)}>Preview</button>
        </div>
      </div>
      {preview
        ? <div className="paper web-preview" dangerouslySetInnerHTML={{ __html: marked.parse(value.replace(/</g, "&lt;"), { async: false }) as string }} />
        : <textarea id={id} className="inp mono-ish" rows={rows} value={value} onChange={(e) => onChange(e.target.value)} />}
      <p className="note" style={{ margin: "4px 0 0" }}>Formatting: <code>## Heading</code> · <code>**bold**</code> · <code>- bullet</code> · <code>1. numbered</code> · <code>[link text](/book)</code>. A blank line starts a new paragraph.</p>
    </div>
  );
}
