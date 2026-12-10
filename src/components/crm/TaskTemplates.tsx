"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Icon } from "@/components/ui/Icon";
import { useToast } from "@/components/ui/Toast";
import { RecordForm } from "@/components/ui/RecordForm";
import { saveRecord } from "@/lib/actions";
import { FORMS } from "@/lib/forms";
import { term } from "@/lib/terms";
import type { PickLists, TaskTemplate } from "@/lib/types";

/**
 * Task Templates tile on a service page: the standard tasks for the service, offered on every engagement that has it.
 * `templates` is null until the task_templates migration is applied. Returns the header button and the body.
 */
export function useTaskTemplates({ serviceId, templates, pickLists }: { serviceId: string; templates: TaskTemplate[] | null; pickLists: PickLists }) {
  const [form, setForm] = useState<(Partial<TaskTemplate> & { id?: string }) | null>(null);
  const [order, setOrder] = useState<string[] | null>(null);
  const [drag, setDrag] = useState<string | null>(null);
  const [over, setOver] = useState<string | null>(null);
  const router = useRouter(); const toast = useToast();
  const tk = term("task");
  const list = templates ? (order ? order.map((id) => templates.find((t) => t.id === id)).filter((t): t is TaskTemplate => !!t) : [...templates].sort((a, b) => a.sort - b.sort)) : [];
  const ready = templates !== null;

  async function drop(target: string) {
    if (!drag || drag === target) return;
    const ids = list.map((t) => t.id);
    ids.splice(ids.indexOf(drag), 1); ids.splice(ids.indexOf(target), 0, drag);
    setOrder(ids); setDrag(null); setOver(null);
    const res = await Promise.all(ids.map((id, i) => saveRecord("task_templates", id, { sort: i })));
    const bad = res.find((r) => !r.ok);
    if (bad && !bad.ok) { setOrder(null); return toast(bad.error, true); }
    toast("Order Saved"); router.refresh();
  }

  const button = (
    <button type="button" className="btn sm primary icon task-plus" disabled={!ready} onClick={() => setForm({ due_days: 7, client_action: false })}
      title={ready ? `Add Template ${tk.singular}` : "Needs the pending database update"} aria-label={`Add Template ${tk.singular}`}>
      <Icon name="plus" size={16} />
    </button>
  );
  const body = (
    <>
      {!ready ? <p className="crm-empty">Task templates turn on with the pending database update.</p>
        : !list.length ? <p className="crm-empty">No template {tk.inSentencePlural} yet. Add the standard {tk.inSentencePlural} for this {term("catalogService").inSentence} and they&apos;ll be offered on every {term("engagement").inSentence} that has it.</p>
        : <div role="list">
          {list.map((t) => (
            <div key={t.id} role="listitem" className={`tt-row ${drag === t.id ? "drag" : ""} ${over === t.id ? "over" : ""}`} draggable
              onDragStart={(e) => { setDrag(t.id); e.dataTransfer.effectAllowed = "move"; }} onDragEnd={() => { setDrag(null); setOver(null); }}
              onDragOver={(e) => { e.preventDefault(); setOver(t.id); }} onDrop={(e) => { e.preventDefault(); void drop(t.id); }}
              onClick={() => setForm(t)} tabIndex={0} onKeyDown={(e) => { if (e.key === "Enter") setForm(t); }}>
              <span className="grip" aria-hidden><Icon name="grip" size={14} /></span>
              <b className="ell" title={t.title}>{t.title}</b>
              <em className={`pill ${t.client_action ? "p-info" : "p-mute"}`}>{t.client_action ? "Client" : "Us"}</em>
              <em className="pill p-mute mono">{t.due_days == null ? "No Date" : `Day ${t.due_days}`}</em>
            </div>
          ))}
          <p className="note" style={{ marginTop: 8 }}>Day = days after the {term("engagement").inSentence} starts. Drag to reorder; tap to edit. Changing a template never changes {tk.inSentencePlural} already added.</p>
        </div>}
      {form && <RecordForm table="task_templates" title={form.id ? `Edit Template ${tk.singular}` : `New Template ${tk.singular}`} fields={FORMS.task_templates}
        initial={form as Record<string, unknown> & { id?: string }} fixed={form.id ? undefined : { service_id: serviceId, sort: list.length }} ctx={{ pickLists }}
        deletable onClose={() => setForm(null)} afterSave={() => setOrder(null)} />}
    </>
  );
  return { button, body, count: list.length };
}
