"use client";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Modal } from "@/components/ui/Modal";
import { Icon } from "@/components/ui/Icon";
import { Help } from "@/components/ui/Help";
import { useToast } from "@/components/ui/Toast";
import { term, type TermKey } from "@/lib/terms";
import { previewReset, runReset, type ResetCounts } from "@/lib/resetActions";

export type ResetCompany = { id: string; name: string; contacts: number };

/** What the summary line lists, in order: count key → term. Stored files come from the preview separately. */
const SHOW: [string, TermKey][] = [["companies", "company"], ["contacts", "contact"], ["engagements", "engagement"], ["documents", "document"],
  ["findings", "finding"], ["engagement_meetings", "meeting"], ["logged_communications", "communication"], ["portal_messages", "message"]];

/** Settings → Reset Test Data: tick the companies to keep, one red button, type RESET to confirm. */
export function ResetTestData({ companies }: { companies: ResetCompany[] }) {
  const router = useRouter(); const toast = useToast();
  const [keep, setKeep] = useState<Set<string>>(new Set());
  const [prev, setPrev] = useState<{ counts: ResetCounts; files: number } | null>(null);
  const [err, setErr] = useState("");
  const [open, setOpen] = useState(false), [typed, setTyped] = useState(""), [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const seq = useRef(0);

  useEffect(() => {
    const n = ++seq.current; setErr("");
    const h = setTimeout(() => previewReset([...keep]).then((r) => {
      if (n !== seq.current) return;
      if (r.ok) setPrev({ counts: r.counts, files: r.files }); else setErr(r.error);
    }), 250);
    return () => clearTimeout(h);
  }, [keep]);

  const toggle = (id: string) => setKeep((s) => { const x = new Set(s); if (x.has(id)) x.delete(id); else x.add(id); return x; });
  const items: [number, string][] = prev ? [
    ...SHOW.map(([k, tk]): [number, string] => { const n = prev.counts[k] ?? 0; return [n, n === 1 ? term(tk).inSentence : term(tk).inSentencePlural]; }),
    [prev.counts.calculations ?? 0, (prev.counts.calculations ?? 0) === 1 ? "calculation" : "calculations"],
    [prev.files, prev.files === 1 ? `stored ${term("file").inSentence}` : `stored ${term("file").inSentencePlural}`],
  ] : [];
  const kept = companies.filter((c) => keep.has(c.id)).map((c) => c.name);

  const go = async () => {
    if (typed.trim() !== "RESET" || busy) return;
    setBusy(true);
    const r = await runReset([...keep], typed);
    setBusy(false);
    if (!r.ok) return toast(r.error, true);
    setOpen(false); setDone(true);
    toast(r.fileErrors ? `Test Data Cleared. ${r.fileErrors} stored ${term("file").inSentencePlural} could not be removed.` : "Test Data Cleared");
    router.refresh();
  };

  return (
    <section className="card size-l reset-card">
      <div className="c-h"><span className="dot" /><h3>Reset And Clear Test Data</h3>
        <Help label="About Reset">Settings, {term("catalogService").inSentencePlural}, templates, clause library, App Terms, your login and email accounts stay. {term("contact").plural} linked to Outlook are never deleted; they are only unlinked from a deleted {term("company").inSentence}, so your Outlook address book is untouched.</Help>
      </div>
      <p className="note">Deletes every {term("engagement").inSentence}, {term("document").inSentence}, {term("invoice").inSentence}, {term("file").inSentence}, {term("finding").inSentence}, calculation, {term("message").inSentence} and logged email or call, and every {term("company").inSentence} and {term("contact").inSentence} you don&apos;t keep below. Numbering starts over. <b>This can&apos;t be undone.</b></p>
      <div className="fl reset-lab">{term("company").plural} To Keep (With Their {term("contact").plural})</div>
      <div className="reset-keep">
        {companies.length === 0 && <p className="note" style={{ margin: 0, padding: "8px 12px" }}>No {term("company").inSentencePlural} yet.</p>}
        {companies.map((c) => (
          <label key={c.id} className={keep.has(c.id) ? "k" : ""}>
            <input type="checkbox" checked={keep.has(c.id)} onChange={() => toggle(c.id)} />
            <span className="ell">{c.name}</span>
            <span className="n">{c.contacts} {c.contacts === 1 ? term("contact").inSentence : term("contact").inSentencePlural}</span>
          </label>
        ))}
      </div>
      <div className="reset-sum" role="status">
        {err ? <span className="err">{err}</span> : !prev ? <span>Counting…</span> : <>Will delete: {items.map(([n, l]) => <span key={l}><b>{n}</b> {l}</span>)}</>}
      </div>
      <div className="reset-acts">
        <button type="button" className="btn danger solid" disabled={!prev || done} onClick={() => { setTyped(""); setOpen(true); }}><Icon name="trash" />Reset And Clear Test Data</button>
      </div>
      {done && <p className="note reset-done">✓ Test data cleared. The portal is back to a fresh start.</p>}

      {open && prev && (
        <Modal title="Reset And Clear Test Data?" tone="danger" autoDraft={false} onClose={() => !busy && setOpen(false)} initialFocus="#reset-typed" footer={<>
          <button type="button" className="btn" onClick={() => setOpen(false)} disabled={busy}>Cancel</button>
          <button type="button" className="btn danger solid" onClick={go} disabled={typed.trim() !== "RESET" || busy}><Icon name="trash" />{busy ? "Deleting…" : "Delete Everything"}</button>
        </>}>
          <div className="bulk-warn del-warn" role="note"><b>This Can&apos;t Be Undone.</b></div>
          <p className="note">This deletes {items.map(([n, l]) => `${n} ${l}`).join(", ")}.</p>
          <p className="note">Keeps: {kept.length ? kept.join(", ") : `no ${term("company").inSentencePlural}`}.</p>
          <form onSubmit={(e) => { e.preventDefault(); go(); }} className="form-grid del-form">
            <div className="field-row full">
              <label className="fl" htmlFor="reset-typed">Type RESET To Confirm</label>
              <input id="reset-typed" className="inp" value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" autoCorrect="off"
                autoCapitalize="characters" spellCheck={false} placeholder="RESET" />
            </div>
          </form>
        </Modal>
      )}
    </section>
  );
}
