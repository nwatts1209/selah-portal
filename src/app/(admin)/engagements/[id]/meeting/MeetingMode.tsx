"use client";
import { WriteBox } from "@/components/ink/WriteBox";
import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Icon } from "@/components/ui/Icon";
import { Modal } from "@/components/ui/Modal";
import { useToast } from "@/components/ui/Toast";
import { Mono, monoOf } from "@/components/studio/Studio";
import { saveRecord } from "@/lib/actions";
import { saveInkNote } from "@/lib/inkActions";
import { money } from "@/lib/types";
import { term } from "@/lib/terms";
import "./meeting.css";

export type MeetingFinding = {
  id: string; title: string; category: string | null; why: string; recommendation: string | null;
  annual: number | null; oneTime: number | null; now: number | null; after: number | null;
  status: string; decision: string | null; proof: string[];
};
/** 0 = They Said Yes, 1 = Thinking About It, 2 = Not Now */
type Answer = 0 | 1 | 2;
const CHOICES: { label: string; color: string }[] = [
  { label: "They Said Yes", color: "var(--sl-lime)" }, { label: "Thinking About It", color: "var(--sl-blue-soft)" }, { label: "Not Now", color: "var(--sl-red)" },
];
const AGENDA: [string, number][] = [["Hello & Goals", 2], ["Savings Scorecard", 5], ["Go Through Findings", 20], ["Payment Plan & Release", 5], ["Next Steps", 3]];
const answerOf = (f: MeetingFinding): Answer | undefined => (f.status === "Approved" || f.decision === "approved" ? 0 : f.decision === "question" ? 1 : undefined);
const short = (n: number) => (n >= 1000 ? `$${(n / 1000).toFixed(n >= 100000 ? 0 : 1)}K` : money(n));

/** Meeting Mode: agenda, one finding at a time as the client sees it, live answers saved to each finding, private notes, End & Recap. */
export function MeetingMode({ engagement, companyName, findings, people, userName }: {
  engagement: { id: string; name: string; companyId: string }; companyName: string; findings: MeetingFinding[]; people: string[]; userName: string;
}) {
  const router = useRouter(); const toast = useToast();
  const fnd = term("finding");
  const key = `meeting:${engagement.id}`;
  const [i, setI] = useState(0);
  const [step, setStep] = useState(2);
  const [notes, setNotes] = useState("");
  const [present, setPresent] = useState(false);
  const [recap, setRecap] = useState(false);
  const [busy, setBusy] = useState(false);
  const [answers, setAnswers] = useState<Record<string, Answer | undefined>>(() => Object.fromEntries(findings.map((f) => [f.id, answerOf(f)])));
  const [started] = useState(() => Date.now());
  const [now, setNow] = useState(() => Date.now());

  // Notes, agenda step and start time survive a reload (kept on this iPad only until End & Recap).
  const loaded = useRef(false);
  useEffect(() => {
    try { const s = JSON.parse(localStorage.getItem(key) || "null"); if (s) { setNotes(s.notes ?? ""); setStep(s.step ?? 2); setI(Math.min(s.i ?? 0, Math.max(0, findings.length - 1))); } } catch { /* storage blocked */ }
    loaded.current = true;
  }, [key, findings.length]);
  useEffect(() => { if (loaded.current) try { localStorage.setItem(key, JSON.stringify({ notes, step, i })); } catch { /* storage blocked */ } }, [key, notes, step, i]);
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, []);
  const secs = Math.floor((now - started) / 1000);
  const clock = `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, "0")}`;

  const f = findings[i];
  const total = findings.length;
  const go = (d: number) => total && setI((x) => (x + d + total) % total);

  async function answer(a: Answer) {
    if (!f) return;
    const prev = answers[f.id];
    const next = prev === a ? undefined : a; // tap again to clear
    setAnswers((s) => ({ ...s, [f.id]: next }));
    const at = new Date().toISOString(), by = `In A Meeting With ${userName}`;
    const v: Record<string, unknown> = next === 0 ? { status: "Approved", client_decision: "approved", client_decided_at: at, client_decided_by: by }
      : next === 1 ? { status: "Recommended", client_decision: "question", client_decided_at: at, client_decided_by: by }
      : next === 2 ? { status: "Declined", client_decision: null, client_decided_at: at, client_decided_by: by }
      : { status: "Recommended", client_decision: null, client_decided_at: null, client_decided_by: null };
    const r = await saveRecord("findings", f.id, v);
    if (!r.ok) { setAnswers((s) => ({ ...s, [f.id]: prev })); toast(r.error); return; }
    if (next !== undefined && i < total - 1) setTimeout(() => setI((x) => Math.min(x + 1, total - 1)), 350);
  }

  // Swipe the finding card left / right.
  const sx = useRef<number | null>(null);
  const swipe = { onPointerDown: (e: React.PointerEvent) => { sx.current = e.clientX; },
    onPointerUp: (e: React.PointerEvent) => { if (sx.current == null) return; const dx = e.clientX - sx.current; sx.current = null; if (Math.abs(dx) > 70) go(dx < 0 ? 1 : -1); } };

  const groups = useMemo(() => [0, 1, 2].map((a) => findings.filter((x) => answers[x.id] === a)), [findings, answers]);
  const yesSavings = groups[0].reduce((s, x) => s + (x.annual ?? 0), 0);
  const recapText = () => {
    const date = new Date().toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
    const sec = (label: string, xs: MeetingFinding[]) => xs.length ? `${label}:\n${xs.map((x) => `- ${x.title}${x.annual ? ` (${short(x.annual)}/yr)` : ""}`).join("\n")}` : "";
    return [`Meeting Recap · ${date} · ${clock}`, sec("They Said Yes", groups[0]), sec("Thinking About It", groups[1]), sec("Not Now", groups[2]),
      notes.trim() ? `My Notes:\n${notes.trim()}` : ""].filter(Boolean).join("\n\n");
  };
  async function saveRecap() {
    setBusy(true);
    const r = await saveInkNote({ kind: "Note", body: recapText(), strokes: [], companyId: engagement.companyId, contactId: null, engagementId: engagement.id, due: null, amount: yesSavings || null });
    setBusy(false);
    if (!r.ok) { toast(r.missing ? "Ink Notes need the database update first." : r.error); return; }
    try { localStorage.removeItem(key); } catch { /* storage blocked */ }
    toast("Recap Saved To Ink Notes");
    router.push(`/engagements/${engagement.id}?tab=findings`);
  }

  const maxBar = f ? Math.max(f.now ?? 0, f.after ?? 0, 1) : 1;
  return (
    <div className={`mm ${present ? "present" : ""}`}>
      <header className="mm-top">
        <Link href={`/engagements/${engagement.id}?tab=findings`} className="btn icon mm-back" aria-label={`Back To ${engagement.name}`}>‹</Link>
        <div className="mm-title"><div className="st-eb" title={`${companyName} · ${engagement.name}`}>Meeting Mode · {companyName}</div><h1>{fnd.singular} Walkthrough</h1></div>
        <span className="mm-clock" aria-label={`Meeting time ${clock}`}><i aria-hidden />{clock}{present ? "" : " · Notes On"}</span>
        <button type="button" className={`btn ${present ? "primary" : ""}`} aria-pressed={present} onClick={() => setPresent((p) => !p)} title="Hides your notes and the agenda while you share your screen">
          <Icon name={present ? "eye" : "hide"} />{present ? "Show My Notes" : "Hide My Notes"}</button>
        <button type="button" className="btn primary" onClick={() => setRecap(true)}><Icon name="check" />End &amp; Recap</button>
      </header>

      <div className="mm-grid">
        {!present && (
          <section className="card mm-agenda" aria-label="Agenda">
            <div className="st-eb">Agenda</div>
            <ol>
              {AGENDA.map(([t, m], k) => (
                <li key={t}><button type="button" className={k < step ? "done" : k === step ? "now" : ""} aria-current={k === step ? "step" : undefined} onClick={() => setStep(k)}>
                  <span className="mk" aria-hidden>{k < step ? "✓" : k + 1}</span><span className="t">{t}</span><span className="m">{m}m</span></button></li>
              ))}
            </ol>
            {people.length > 0 && <div className="mm-call"><div className="st-eb">On The Call</div>
              <div className="row">{people.slice(0, 5).map((p) => <span key={p} title={p}><Mono text={monoOf(p)} size={36} round color="var(--sl-champagne)" /></span>)}</div></div>}
          </section>
        )}

        <section className="mm-main" aria-live="polite">
          {f ? (
            <div className="card mm-find" {...swipe}>
              <div className="mm-fhead"><span className="st-eb">{fnd.singular} {i + 1} Of {total} · What The Client Sees</span>{f.category && <span className="st-pill">{f.category}</span>}</div>
              <h2>{f.title}</h2>
              {f.why && <p className="mm-why">{f.why}</p>}
              {(f.now != null || f.after != null) && (
                <div className="mm-bars" aria-label="Monthly cost today and after">
                  <span className="l">Today</span><span className="bar"><i style={{ width: `${((f.now ?? 0) / maxBar) * 100}%`, background: "var(--sl-red)" }} /></span><b>{f.now != null ? `${money(f.now)}/Mo` : "—"}</b>
                  <span className="l">After</span><span className="bar"><i style={{ width: `${((f.after ?? 0) / maxBar) * 100}%`, background: "var(--sl-lime)" }} /></span><b>{f.after != null ? `${money(f.after)}/Mo` : "—"}</b>
                </div>
              )}
              {f.proof.length > 0 && <div className="mm-proof"><span className="l">Proof:</span>{f.proof.map((p) => <span key={p} className="chip" title={p}>{p}</span>)}</div>}
              <div className="mm-nums">
                {f.oneTime ? <div><div className="l">One-Time Cost</div><b>{money(f.oneTime)}</b></div> : null}
                <span className="grow" />
                <div className="save"><div className="l">Saves Each Year</div><b>{f.annual ? money(f.annual) : "—"}</b></div>
              </div>
              <div className="mm-choices">
                <button type="button" className="btn icon" onClick={() => go(-1)} aria-label={`Previous ${fnd.singular}`}>‹</button>
                {CHOICES.map((c, k) => { const on = answers[f.id] === k;
                  return <button key={c.label} type="button" className={`mm-choice ${on ? "on" : ""}`} style={{ "--c": c.color } as React.CSSProperties} aria-pressed={on} onClick={() => answer(k as Answer)}>{c.label}</button>; })}
                <button type="button" className="btn icon" onClick={() => go(1)} aria-label={`Next ${fnd.singular}`}>›</button>
              </div>
              <div className="mm-dots" aria-hidden>{findings.map((x, k) => { const a = answers[x.id];
                return <span key={x.id} className={k === i ? "cur" : ""} style={{ background: k === i ? "var(--sl-yellow)" : a === undefined ? "var(--sl-line-strong)" : CHOICES[a].color }} />; })}</div>
            </div>
          ) : (
            <div className="card mm-empty">
              <h2>No {fnd.plural} To Walk Through Yet</h2>
              <p className="note">Meeting Mode shows the {fnd.inSentencePlural} you have shared with the client.</p>
              <Link className="btn primary" href={`/engagements/${engagement.id}?tab=findings`}>Open {fnd.plural}</Link>
            </div>
          )}
        </section>

        {!present && (
          <section className="card mm-notes" aria-label="My Notes">
            <div className="mm-fhead"><span className="st-eb">My Notes</span><span className="st-pill" style={{ "--c": "var(--sl-amber)" } as React.CSSProperties}>Internal</span></div>
            <label className="sr-only" htmlFor="mm-notes">My Notes</label>
            <WriteBox id="mm-notes" label="My Notes" className="mm-ink" rows={8} value={notes} onChange={setNotes} />
            <div className="st-eb">Decided So Far</div>
            <div className="mm-tally">
              {CHOICES.map((c, k) => <span key={c.label} style={{ "--c": c.color } as React.CSSProperties}><b>{groups[k].length}</b>{k === 0 ? "Yes" : k === 1 ? "Thinking" : "Not Now"}</span>)}
            </div>
            {yesSavings > 0 && <p className="note">{money(yesSavings)}/Yr approved so far.</p>}
          </section>
        )}
      </div>

      {recap && (
        <Modal title="Meeting Recap" onClose={() => setRecap(false)} autoDraft={false}
          footer={<><span className="spacer" /><button type="button" className="btn" onClick={() => setRecap(false)}>Keep Going</button>
            <button type="button" className="btn primary" disabled={busy} onClick={saveRecap}><Icon name="check" />{busy ? "Saving…" : "Save Recap & Finish"}</button></>}>
          <div className="mm-recap">
            {CHOICES.map((c, k) => (
              <div key={c.label}><div className="st-eb" style={{ color: c.color }}>{c.label} · {groups[k].length}</div>
                {groups[k].length ? <ul>{groups[k].map((x) => <li key={x.id}><span>{x.title}</span>{x.annual ? <b>{short(x.annual)}/Yr</b> : null}</li>)}</ul> : <p className="note">None.</p>}</div>
            ))}
            {findings.length > groups[0].length + groups[1].length + groups[2].length && <p className="note">{findings.length - groups[0].length - groups[1].length - groups[2].length} not answered yet.</p>}
            <p className="note">Answers are already saved to each {fnd.inSentence}. The recap and your notes are saved as an Ink Note on this {term("engagement").inSentence}, internal only.</p>
          </div>
        </Modal>
      )}
    </div>
  );
}
