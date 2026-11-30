"use client";
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useToast } from "@/components/ui/Toast";
import { DEFAULT_TERMS, TERM_KEYS, deriveTerm, resolveTerm, type TermKey, type TermOverride } from "@/lib/terms";
import { saveTerms } from "@/lib/settingsActions";

type Form = "plural" | "possessive" | "pluralPossessive" | "inSentence" | "short";
const FORMS: [Form, string][] = [["plural", "Plural"], ["possessive", "Possessive"], ["pluralPossessive", "Plural Possessive"], ["inSentence", "In A Sentence"], ["short", "Short"]];

/** Settings → App Terms. Rename the Standard and the other forms fill in; any form can be typed over. */
export function TermsEditor({ saved }: { saved: Record<string, TermOverride> }) {
  const router = useRouter(); const toast = useToast();
  const [draft, setDraft] = useState<Record<string, TermOverride>>(() => JSON.parse(JSON.stringify(saved ?? {})));
  const [q, setQ] = useState(""); const [busy, setBusy] = useState(false);

  const std = (k: TermKey) => draft[k]?.standard?.trim() || DEFAULT_TERMS[k].standard;
  const autoOf = (k: TermKey) => (std(k) === DEFAULT_TERMS[k].standard ? DEFAULT_TERMS[k] : { ...DEFAULT_TERMS[k], ...deriveTerm(std(k)) });
  const value = (k: TermKey, f: Form) => draft[k]?.[f] || autoOf(k)[f];
  const typedOver = (k: TermKey, f: Form) => !!draft[k]?.[f];
  const changed = (k: TermKey) => JSON.stringify(clean(draft[k])) !== JSON.stringify(clean(saved?.[k]));
  const isRenamed = (k: TermKey) => !!draft[k] && Object.values(draft[k]!).some(Boolean);
  const dirty = TERM_KEYS.filter(changed);

  function set(k: TermKey, f: Form | "standard", v: string) {
    setDraft((d) => {
      const cur = { ...(d[k] ?? {}) };
      if (f === "standard") cur.standard = v === DEFAULT_TERMS[k].standard ? undefined : v;
      else cur[f] = v && v !== autoOf(k)[f] ? v : undefined; // typing the automatic value back clears the override
      return { ...d, [k]: cur };
    });
  }
  async function save() {
    setBusy(true);
    const r = await saveTerms(Object.fromEntries(TERM_KEYS.map((k) => [k, draft[k] ?? {}])));
    setBusy(false);
    if (!r.ok) return toast(r.error, true);
    toast("Terms Saved · Every Page Updated"); router.refresh();
  }
  const rows = TERM_KEYS.filter((k) => `${std(k)} ${DEFAULT_TERMS[k].standard} ${DEFAULT_TERMS[k].codeName} ${DEFAULT_TERMS[k].meaning}`.toLowerCase().includes(q.toLowerCase()));
  const co = useMemo(() => resolveTerm("company", draft.company), [draft.company]);
  const en = useMemo(() => resolveTerm("engagement", draft.engagement), [draft.engagement]);

  return (
    <>
      <div className="set-h">
        <div><h2>App Terms</h2><p>The words the portal uses everywhere: menus, buttons, page titles, documents and emails. Change the Standard name and the other forms fill in for you. Every page updates. No code changes needed.</p></div>
        <div className="set-acts">
          <button className="btn" disabled={!TERM_KEYS.some(isRenamed)} onClick={() => setDraft({})}>Reset All</button>
          <button className="btn" disabled={!dirty.length} onClick={() => setDraft(JSON.parse(JSON.stringify(saved ?? {})))}>Cancel</button>
          <button className="btn primary" disabled={!dirty.length || busy} onClick={save}>{busy ? "Saving…" : `Save Terms${dirty.length ? ` (${dirty.length})` : ""}`}</button>
        </div>
      </div>
      <section className="card size-xl" style={{ "--c": "var(--sl-blue-soft)" } as React.CSSProperties}>
        <div className="c-h"><span className="dot" /><h3>Live Preview</h3><span className="meta">Updates As You Type</span></div>
        <div className="tm-prev">
          <div><span>Menu &amp; Page Title</span><b>{co.plural}</b></div>
          <div><span>Button</span><b className="tm-btn">+ New {co.singular}</b></div>
          <div><span>Tab On A {co.singular} Page</span><b>{co.singular} Profile · {en.plural}</b></div>
          <div><span>In A Sentence</span>No {en.inSentencePlural} yet for this {co.inSentence}. Add the {co.possessive.toLowerCase()} first {en.inSentence}.</div>
        </div>
      </section>
      <section className="card size-xl">
        <div className="c-h"><span className="dot" /><h3>Terms</h3><span className="meta">{TERM_KEYS.length} Terms</span></div>
        <div className="tm-bar">
          <label className="sr-only" htmlFor="tm-q">Search Terms</label>
          <input id="tm-q" className="inp" placeholder="Search terms…" value={q} onChange={(e) => setQ(e.target.value)} />
          <div className="tm-legend"><span>Gray = Filled In Automatically</span><span><em>Italic</em> = Typed Over</span><span>Code Name Never Changes</span></div>
        </div>
        <div className="tm" role="table" aria-label="App Terms">
          <div className="tm-row tm-head" role="row">
            <div role="columnheader">Standard</div>{FORMS.map(([, l]) => <div key={l} role="columnheader">{l}</div>)}<div role="columnheader">Code Name</div><div role="columnheader">Meaning</div>
          </div>
          {rows.map((k) => (
            <div key={k} className={`tm-row ${isRenamed(k) ? "on" : ""}`} role="row">
              <div data-l="Standard" role="cell">
                <input className="tm-cell std" aria-label={`${DEFAULT_TERMS[k].standard}: Standard`} value={draft[k]?.standard ?? DEFAULT_TERMS[k].standard} onChange={(e) => set(k, "standard", e.target.value)} />
                {isRenamed(k) && <span className="tm-dot" title={`Default: ${DEFAULT_TERMS[k].standard}`} />}
              </div>
              {FORMS.map(([f, l]) => (
                <div key={f} data-l={l} role="cell">
                  <input className={`tm-cell ${typedOver(k, f) ? "over" : "auto"}`} aria-label={`${std(k)}: ${l}`} value={value(k, f)} onChange={(e) => set(k, f, e.target.value)} />
                </div>
              ))}
              <div data-l="Code Name" role="cell"><span className="mono tm-code" title="Used by the system; never changes">{DEFAULT_TERMS[k].codeName}</span></div>
              <div data-l="Meaning" role="cell" className="wide"><span className="tm-mean" title={DEFAULT_TERMS[k].meaning}>{DEFAULT_TERMS[k].meaning}</span></div>
            </div>
          ))}
        </div>
      </section>
    </>
  );
}
function clean(o: TermOverride | undefined) { return Object.fromEntries(Object.entries(o ?? {}).filter(([, v]) => v)); }
