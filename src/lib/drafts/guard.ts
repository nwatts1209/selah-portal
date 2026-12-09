/**
 * Never Lose My Work: the unsaved-changes registry.
 * Every form with edits registers a guard. The app shell's UnsavedHost asks before navigating away, and other
 * features (refresh, logout, session timeout) can call hasUnsavedChanges() before doing anything destructive.
 */
export type LeaveChoice = "save" | "keep" | "discard" | "stay";
export type Guard = {
  id: string; label: string;
  isDirty: () => boolean;
  /** Runs the real save; resolves true only when the server confirmed it. */
  save?: () => Promise<boolean>;
  /** Puts back the saved values and deletes the draft. */
  discard: () => void;
  /** Writes the draft now (before leaving). */
  flush?: () => void;
};

const guards = new Map<string, Guard>();
export function registerGuard(g: Guard) { guards.set(g.id, g); return () => { if (guards.get(g.id) === g) guards.delete(g.id); }; }
export const dirtyGuards = () => [...guards.values()].filter((g) => { try { return g.isDirty(); } catch { return false; } });
export function hasUnsavedChanges() { return dirtyGuards().length > 0; }
export function flushDrafts() { guards.forEach((g) => { try { g.flush?.(); } catch { /* ignore */ } }); }

type AskOpts = { label: string; canSave: boolean };
let asker: ((o: AskOpts) => Promise<LeaveChoice>) | null = null;
/** The UnsavedHost registers the dialog that asks Save / Keep Draft / Undo / Stay. */
export function setLeaveAsker(a: typeof asker) { asker = a; }
export async function askLeave(o: AskOpts): Promise<LeaveChoice> {
  if (!asker) return "keep"; // no dialog available: never lose anything, just keep the draft
  return asker(o);
}

// Leaving on purpose (Keep Draft, navigation, sign-out): forms that close now keep their drafts.
let leavingUntil = 0;
export function markLeaving(ms = 4000) { leavingUntil = Date.now() + ms; }
export const isLeaving = () => Date.now() < leavingUntil;

/** Ask once for everything with unsaved edits. Resolves true when it's OK to go. */
export async function confirmLeaveAll(): Promise<boolean> {
  const dirty = dirtyGuards();
  if (!dirty.length) return true;
  const label = dirty.map((g) => g.label).filter(Boolean).join(", ");
  const choice = await askLeave({ label, canSave: dirty.every((g) => !!g.save) });
  if (choice === "stay") return false;
  if (choice === "save") {
    for (const g of dirty) if (!(await g.save!())) return false; // a failed save keeps you here, draft intact
    markLeaving(); return true;
  }
  if (choice === "discard") { dirty.forEach((g) => g.discard()); markLeaving(); return true; }
  dirty.forEach((g) => g.flush?.()); markLeaving(); return true;
}

/** Wrap a "close" action (dialog X, Esc, Cancel) for one guard. */
export async function guardedClose(g: Guard, close: () => void) {
  if (!g.isDirty()) { close(); return; }
  const choice = await askLeave({ label: g.label, canSave: !!g.save });
  if (choice === "stay") return;
  if (choice === "save") { if (g.save) await g.save(); return; } // the save closes the form itself when it succeeds
  if (choice === "discard") { g.discard(); close(); return; }
  g.flush?.(); markLeaving(); close();
}

if (typeof window !== "undefined") (window as unknown as { hasUnsavedChanges: typeof hasUnsavedChanges }).hasUnsavedChanges = hasUnsavedChanges;
