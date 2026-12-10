/** Task templates: the standard tasks for a service, turned into real tasks on an engagement. Pure helpers (tested). */
import type { Task, TaskTemplate } from "./types";

const DAY = 86_400_000;
const norm = (s: string) => s.trim().toLowerCase().replace(/\s+/g, " ");

/** YYYY-MM-DD plus n days (date-only, no time zone drift). */
export function addDays(iso: string, n: number): string {
  const d = new Date(`${iso.slice(0, 10)}T12:00:00Z`);
  return new Date(d.getTime() + n * DAY).toISOString().slice(0, 10);
}

/** The due date for a template on an engagement: start date (or today if not set) + due_days. */
export function templateDue(t: Pick<TaskTemplate, "due_days">, start: string | null, today: string): string | null {
  return t.due_days == null ? null : addDays(start || today, t.due_days);
}

/** Templates not on the engagement yet (matched by template id, or by the same title). Keeps template order. */
export function missingTemplates(templates: TaskTemplate[], tasks: Pick<Task, "title" | "template_id">[]): TaskTemplate[] {
  const ids = new Set(tasks.map((t) => t.template_id).filter(Boolean));
  const titles = new Set(tasks.map((t) => norm(t.title)));
  return [...templates].sort((a, b) => a.sort - b.sort).filter((t) => !ids.has(t.id) && !titles.has(norm(t.title)));
}

/** The task row to insert for a template. */
export function taskFromTemplate(t: TaskTemplate, engagementId: string, start: string | null, today: string) {
  return {
    engagement_id: engagementId, template_id: t.id, title: t.title, status: "To Do",
    due_date: templateDue(t, start, today), assigned_to: t.assigned_to, client_action: t.client_action, notes: t.notes, sort_order: 100 + t.sort,
  };
}

/** Quick due-date choices in the Add Task prompts. */
export const DUE_CHOICES = ["Today", "Tomorrow", "In 3 Days", "In 1 Week", "In 2 Weeks", "No Date", "Pick A Date"] as const;
export type DueChoice = (typeof DUE_CHOICES)[number];
export function dueFromChoice(c: DueChoice, today: string, picked?: string): string | null {
  switch (c) {
    case "Today": return today;
    case "Tomorrow": return addDays(today, 1);
    case "In 3 Days": return addDays(today, 3);
    case "In 1 Week": return addDays(today, 7);
    case "In 2 Weeks": return addDays(today, 14);
    case "Pick A Date": return picked || null;
    default: return null;
  }
}
