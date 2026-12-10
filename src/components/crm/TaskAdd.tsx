"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Drawer } from "@/components/ui/Drawer";
import { Icon } from "@/components/ui/Icon";
import { useToast } from "@/components/ui/Toast";
import { saveRecord } from "@/lib/actions";
import { supabaseBrowser } from "@/lib/supabase/client";
import { DUE_CHOICES, dueFromChoice, missingTemplates, taskFromTemplate, templateDue, type DueChoice } from "@/lib/taskTemplates";
import type { Task, TaskTemplate } from "@/lib/types";
import { term, withArticle } from "@/lib/terms";
import { shortDay } from "./CrmBlocks";

/* "+" on every Tasks card: a 4-step Add Task flow, plus the service's template tasks (design/mockups/task-templates.html). */

/** An engagement a task can go on. */
export type TaskEng = { id: string; label: string; start_date: string | null };
type Tpl = TaskTemplate & { service: string };
type EngLike = { id: string; name: string; number?: string | null; status?: string | null; stage?: string | null; start_date?: string | null };
/** Engagements a new task can go on: the open ones (all of them when none are open, e.g. a 6-month check-in after closing). */
export function taskEngs(list: EngLike[]): TaskEng[] {
  const open = list.filter((e) => !["Complete", "Lost"].includes(e.status ?? "") && e.stage !== "Closed");
  return (open.length ? open : list).map((e) => ({ id: e.id, label: [e.number, e.name].filter(Boolean).join(" · "), start_date: e.start_date ?? null }));
}

/** Template tasks for each engagement's services. Empty until the task_templates migration is applied. */
function useEngagementTemplates(engIds: string[]) {
  const [byEng, setByEng] = useState<Record<string, Tpl[]>>({});
  const key = engIds.join(",");
  const load = useCallback(async () => {
    if (!engIds.length) return setByEng({});
    const sb = supabaseBrowser();
    const [es, en] = await Promise.all([
      sb.from("engagement_services").select("engagement_id, service_id").in("engagement_id", engIds),
      sb.from("engagements").select("id, service_id").in("id", engIds),
    ]);
    const svcOf: Record<string, Set<string>> = {};
    for (const r of (es.data ?? []) as { engagement_id: string; service_id: string }[]) (svcOf[r.engagement_id] ??= new Set()).add(r.service_id);
    for (const r of (en.data ?? []) as { id: string; service_id: string | null }[]) if (r.service_id) (svcOf[r.id] ??= new Set()).add(r.service_id);
    const all = [...new Set(Object.values(svcOf).flatMap((s) => [...s]))];
    if (!all.length) return setByEng({});
    const [tp, sv] = await Promise.all([
      sb.from("task_templates").select("*").in("service_id", all).order("sort"),
      sb.from("services").select("id, name").in("id", all),
    ]);
    if (tp.error) return setByEng({}); // migration not applied yet
    const name = Object.fromEntries(((sv.data ?? []) as { id: string; name: string }[]).map((s) => [s.id, s.name]));
    const tpl = ((tp.data ?? []) as TaskTemplate[]).map((t) => ({ ...t, service: name[t.service_id] ?? "" }));
    setByEng(Object.fromEntries(Object.entries(svcOf).map(([e, s]) => [e, tpl.filter((t) => s.has(t.service_id))])));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  useEffect(() => { void load(); }, [load]);
  return byEng;
}

/**
 * Everything a Tasks card needs to add tasks: the "+" button (tile header), the "Add Them" strip (under the list)
 * and the panels. `engagements` = open engagements the task can go on (one = no engagement question).
 */
export function useTaskAdder({ engagements, tasks, today }: { engagements: TaskEng[]; tasks: Task[]; today: string }) {
  const [open, setOpen] = useState<"add" | "apply" | null>(null);
  const byEng = useEngagementTemplates(engagements.map((e) => e.id));
  const missing = useMemo(() => engagements.map((e) => ({ e, list: missingTemplates(byEng[e.id] ?? [], tasks.filter((t) => t.engagement_id === e.id)) as Tpl[] })).filter((x) => x.list.length),
    [engagements, byEng, tasks]);
  const tk = term("task");
  const can = engagements.length > 0;
  const button = (
    <button type="button" className="btn sm primary icon task-plus" onClick={() => setOpen("add")} disabled={!can}
      title={can ? `Add ${tk.singular}` : `Start ${term("engagement").singular} first`} aria-label={`Add ${tk.singular}`}>
      <Icon name="plus" size={16} />
    </button>
  );
  const n = missing.reduce((a, m) => a + m.list.length, 0);
  const strip = n ? (
    <div className="task-strip">
      <Icon name="check" size={16} />
      <span><b>{missing.length === 1 ? missing[0].list[0].service || missing[0].e.label : `${missing.length} ${term("engagement").plural}`}</b> {missing.length === 1 ? "has" : "have"} {n} template {n === 1 ? tk.inSentence : tk.inSentencePlural} not added yet.</span>
      <button type="button" className="btn sm" onClick={() => setOpen("apply")}>Add Them</button>
    </div>
  ) : null;
  const panel = open === "add" ? <AddTaskFlow engagements={engagements} byEng={byEng} tasks={tasks} today={today} onClose={() => setOpen(null)} />
    : open === "apply" ? <ApplyTemplates groups={missing} engagements={engagements} today={today} onClose={() => setOpen(null)} /> : null;
  return { button, strip, panel };
}

/* ---------- Add Task: one question at a time ---------- */
type Draft = { title: string; client: boolean; assigned: string; due: DueChoice; picked: string; eng: string; template?: Tpl };
function AddTaskFlow({ engagements, byEng, tasks, today, onClose }: { engagements: TaskEng[]; byEng: Record<string, Tpl[]>; tasks: Task[]; today: string; onClose: () => void }) {
  const router = useRouter(); const toast = useToast();
  const tk = term("task"), eng = term("engagement");
  const one = engagements.length === 1;
  const blank = (): Draft => ({ title: "", client: false, assigned: "", due: "In 1 Week", picked: "", eng: engagements[0]?.id ?? "" });
  const [d, setD] = useState<Draft>(blank);
  const [step, setStep] = useState(0);
  const [busy, setBusy] = useState(false);
  const last = 3;
  const set = (x: Partial<Draft>) => setD((o) => ({ ...o, ...x }));
  const engOf = (id: string) => engagements.find((e) => e.id === id);

  const sugg = useMemo(() => engagements.flatMap((e) => missingTemplates(byEng[e.id] ?? [], tasks.filter((t) => t.engagement_id === e.id)).map((t) => ({ t: t as Tpl, e }))).slice(0, 6), [engagements, byEng, tasks]);
  function pickTemplate(t: Tpl, e: TaskEng) {
    const due = templateDue(t, e.start_date, today);
    set({ title: t.title, client: t.client_action, assigned: t.assigned_to ?? "", due: due ? "Pick A Date" : "No Date", picked: due ?? "", eng: e.id, template: t });
    setStep(last);
  }
  function next() {
    if (step === 0 && !d.title.trim()) return toast(`Type The ${tk.singular} First`, true);
    if (step === 2 && one) return setStep(last);
    if (step < last) setStep(step + 1);
  }
  async function save(again: boolean) {
    if (!d.title.trim()) { setStep(0); return toast(`Type The ${tk.singular} First`, true); }
    if (!d.eng) return toast(`Pick ${withArticle(eng.inSentence)}`, true);
    setBusy(true);
    const r = await saveRecord("engagement_tasks", null, {
      engagement_id: d.eng, title: d.title.trim(), status: d.client ? "Waiting On Client" : "To Do", client_action: d.client,
      assigned_to: d.assigned.trim() || null, due_date: dueFromChoice(d.due, today, d.picked),
      ...(d.template ? { template_id: d.template.id, notes: d.template.notes } : {}),
    });
    setBusy(false);
    if (!r.ok) return toast(r.error, true);
    toast(`${tk.singular} Added`); router.refresh();
    if (again) { setD({ ...blank(), eng: d.eng }); setStep(0); } else onClose();
  }
  const dueText = d.due === "Pick A Date" ? (d.picked ? shortDay(d.picked) : "Pick A Date") : d.due;

  return (
    <Drawer title={`Add ${tk.singular}`} onClose={onClose} autoDraft={false} footer={
      <>
        {step > 0 && <button type="button" className="btn ghost" onClick={() => setStep(step === last && one && !d.template ? 2 : d.template && step === last ? 0 : step - 1)} style={{ marginRight: "auto" }}>Back</button>}
        {step === last && <button type="button" className="btn" disabled={busy} onClick={() => save(true)}>Save &amp; Add Another</button>}
        {step === last
          ? <button type="button" className="btn primary shimmer" disabled={busy} onClick={() => save(false)}>{busy ? "Saving…" : `Save ${tk.singular}`}</button>
          : <button type="button" className="btn primary" onClick={next}>Next</button>}
      </>
    }>
      <div className="tf">
        <div className="tf-steps" aria-hidden>{[0, 1, 2, 3].filter((i) => !(one && i === 3) || step === 3).map((i) => <i key={i} className={i <= step ? "on" : ""} />)}</div>
        {step === 0 && <>
          <span className="eyebrow">Step 1 Of {one ? 3 : 4}</span>
          <label className="tf-q" htmlFor="tf-title">What needs to be done?</label>
          <input id="tf-title" className="inp tf-big" autoFocus value={d.title} placeholder={`Type ${withArticle(tk.inSentence)}…`}
            onChange={(e) => set({ title: e.target.value, template: undefined })} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); next(); } }} />
          {sugg.length > 0 && <div className="tf-sugg">
            <span className="eyebrow">From {term("catalogService").singular} Templates</span>
            {sugg.map(({ t, e }) => (
              <button key={`${e.id}-${t.id}`} type="button" onClick={() => pickTemplate(t, e)}>
                <Icon name="plus" size={15} /><span className="ell">{t.title}</span>
                <em className="pill p-mute">{t.client_action ? "Client" : "Us"}</em>
                {!one && <small className="ell">{t.service || e.label}</small>}
              </button>
            ))}
          </div>}
        </>}
        {step === 1 && <>
          <span className="eyebrow">Step 2 Of {one ? 3 : 4}</span>
          <p className="tf-q">Who needs to do it?</p>
          <div className="tf-big2">
            <button type="button" aria-pressed={!d.client} onClick={() => { set({ client: false }); setStep(2); }}><b>Us</b><small>Shows under Due From Us</small></button>
            <button type="button" aria-pressed={d.client} onClick={() => { set({ client: true }); setStep(2); }}><b>The Client</b><small>Shows under Due From Client</small></button>
          </div>
          <label className="fl" htmlFor="tf-as" style={{ marginTop: 14 }}>Assigned To (Optional)</label>
          <input id="tf-as" className="inp" value={d.assigned} placeholder="e.g. Nathan" onChange={(e) => set({ assigned: e.target.value })} />
        </>}
        {step === 2 && <>
          <span className="eyebrow">Step 3 Of {one ? 3 : 4}</span>
          <p className="tf-q">When is it due?</p>
          <div className="tf-opts">
            {DUE_CHOICES.map((c) => <button key={c} type="button" aria-pressed={d.due === c} onClick={() => { set({ due: c }); if (c !== "Pick A Date") setStep(one ? last : 3); }}>{c}</button>)}
          </div>
          {d.due === "Pick A Date" && <><label className="fl" htmlFor="tf-date" style={{ marginTop: 14 }}>Date</label>
            <input id="tf-date" type="date" className="inp" value={d.picked} onChange={(e) => set({ picked: e.target.value })} /></>}
        </>}
        {step === 3 && <>
          {!one && <>
            <span className="eyebrow">Step 4 Of 4</span>
            <p className="tf-q">Which {eng.inSentence}?</p>
            <div className="tf-engs">
              {engagements.map((e) => <button key={e.id} type="button" aria-pressed={d.eng === e.id} onClick={() => set({ eng: e.id })}><b className="ell">{e.label}</b></button>)}
            </div>
          </>}
          <p className="fl" style={{ marginTop: one ? 0 : 16 }}>Review</p>
          <dl className="tf-rev">
            <div><dt>{tk.singular}</dt><dd>{d.title || "—"}</dd></div>
            <div><dt>Who</dt><dd>{d.client ? "Client" : "Us"}{d.assigned ? ` · ${d.assigned}` : ""}</dd></div>
            <div><dt>Due</dt><dd><button type="button" className="linkish" onClick={() => setStep(2)}>{dueText}</button></dd></div>
            {one && <div><dt>{eng.singular}</dt><dd className="ell">{engOf(d.eng)?.label}</dd></div>}
            {d.template && <div><dt>From</dt><dd className="ell">{d.template.service || "Template"}</dd></div>}
          </dl>
        </>}
      </div>
    </Drawer>
  );
}

/* ---------- Add the service's template tasks that aren't on the engagement yet ---------- */
function ApplyTemplates({ groups, engagements, today, onClose }: { groups: { e: TaskEng; list: Tpl[] }[]; engagements: TaskEng[]; today: string; onClose: () => void }) {
  const router = useRouter(); const toast = useToast();
  const tk = term("task");
  const [off, setOff] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const k = (e: string, t: string) => `${e}:${t}`;
  const picked = groups.flatMap((g) => g.list.filter((t) => !off.has(k(g.e.id, t.id))).map((t) => ({ t, e: g.e })));
  async function add() {
    setBusy(true);
    const res = await Promise.all(picked.map(({ t, e }) => saveRecord("engagement_tasks", null, taskFromTemplate(t, e.id, e.start_date, today))));
    setBusy(false);
    const bad = res.find((r) => !r.ok);
    if (bad && !bad.ok) return toast(bad.error, true);
    toast(`${picked.length} ${picked.length === 1 ? tk.singular : tk.plural} Added`); router.refresh(); onClose();
  }
  return (
    <Drawer title={`Add ${term("catalogService").singular} ${tk.plural}`} onClose={onClose} autoDraft={false} footer={
      <>
        <button type="button" className="btn" onClick={onClose}>Cancel</button>
        <button type="button" className="btn primary shimmer" disabled={busy || !picked.length} onClick={add}>{busy ? "Adding…" : `Add ${picked.length} ${picked.length === 1 ? tk.singular : tk.plural}`}</button>
      </>
    }>
      {groups.map(({ e, list }) => (
        <section key={e.id} className="tf-group">
          <span className="eyebrow">{engagements.length > 1 ? e.label : list[0]?.service}{e.start_date ? ` · Starts ${shortDay(e.start_date)}` : ""}</span>
          {list.map((t) => {
            const on = !off.has(k(e.id, t.id)); const due = templateDue(t, e.start_date, today);
            return (
              <label key={t.id} className="tf-pick">
                <input type="checkbox" checked={on} onChange={() => setOff((s) => { const n = new Set(s); if (on) n.add(k(e.id, t.id)); else n.delete(k(e.id, t.id)); return n; })} />
                <span className="ell">{t.title}</span>
                <em className={`pill ${t.client_action ? "p-info" : "p-mute"}`}>{t.client_action ? "Client" : "Us"}</em>
                <em className="pill p-mute mono">{due ? shortDay(due) : "No Date"}</em>
              </label>
            );
          })}
        </section>
      ))}
      {!e0(groups) && <p className="note">Due dates count from each {term("engagement").inSentence}&apos;s start date (today if it doesn&apos;t have one).</p>}
    </Drawer>
  );
}
const e0 = (g: { e: TaskEng }[]) => g.every((x) => x.e.start_date);
