"use client";
import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { draftKey, readDraft, writeDraft, deleteDraft, deferDeleteDraft, cancelDeferredDelete, onDraftUserChange, draftUser, TAB_ID, type Draft } from "./store";
import { registerGuard, guardedClose, isLeaving, type Guard } from "./guard";
import { DraftBanner } from "@/components/ui/DraftBanner";

type Snap = Record<string, string | boolean>;
const SKIP_TYPES = new Set(["search", "file", "password", "submit", "button", "reset", "image", "hidden"]);
const SEARCHY = /\b(search|filter)/i;

/** Fields that count as edits: typing, checkboxes, drop-downs, pickers. Search and filter boxes don't count. */
function fields(root: HTMLElement): HTMLElement[] {
  return Array.from(root.querySelectorAll<HTMLElement>("input,textarea,select")).filter((el) => {
    if (el.closest("[data-no-draft]")) return false;
    if (el instanceof HTMLInputElement) {
      if (el.dataset.draftValue !== undefined) return true;   // Picker's value
      if (SKIP_TYPES.has(el.type)) return false;
    }
    if (el.getAttribute("role") === "searchbox") return false;
    const hint = `${el.getAttribute("placeholder") ?? ""} ${el.getAttribute("aria-label") ?? ""} ${el.getAttribute("name") ?? ""}`;
    return !SEARCHY.test(hint);
  });
}
const fkey = (el: HTMLElement, i: number) => el.id || el.getAttribute("name") || `#${i}`;
function snapshot(root: HTMLElement): Snap {
  const out: Snap = {};
  fields(root).forEach((el, i) => {
    const k = fkey(el, i);
    if (el instanceof HTMLInputElement && (el.type === "checkbox" || el.type === "radio")) out[k] = el.checked;
    else out[k] = (el as HTMLInputElement).value;
  });
  return out;
}
function setNative(el: HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement, v: string) {
  const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : el instanceof HTMLSelectElement ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(proto, "value")?.set?.call(el, v);
  el.dispatchEvent(new Event("input", { bubbles: true }));
  el.dispatchEvent(new Event("change", { bubbles: true }));
}
function apply(root: HTMLElement, s: Snap) {
  fields(root).forEach((el, i) => {
    const k = fkey(el, i); if (!(k in s)) return;
    const v = s[k];
    if (el instanceof HTMLInputElement && (el.type === "checkbox" || el.type === "radio")) { if (el.checked !== v) el.click(); return; }
    if (el instanceof HTMLInputElement && el.dataset.draftValue !== undefined) { if (el.value !== v) el.dispatchEvent(new CustomEvent("draftrestore", { detail: String(v) })); return; }
    if ((el as HTMLInputElement).value !== v) setNative(el as HTMLInputElement, String(v));
  });
}
const differs = (base: Snap, s: Snap) => Object.keys(s).some((k) => k in base && base[k] !== s[k]);

/**
 * Automatic drafts for every Drawer and Modal: watches its own fields, autosaves, restores, and guards closing.
 * Cleared when the app closes the dialog by itself (it does that after a successful save) or on Undo Changes.
 * Closing it yourself with unsaved edits asks first; a failed save leaves it open with the draft kept.
 */
export function useDialogDraft(ref: React.RefObject<HTMLElement | null>, form: string, label: string, enabled = true) {
  const path = usePathname();
  const [, setUserTick] = useState(0);
  const renderedUser = draftUser();
  // The signed-in person is set by the app shell, which can finish after this form: re-check once subscribed.
  useEffect(() => {
    const off = onDraftUserChange(() => setUserTick((n) => n + 1));
    if (draftUser() !== renderedUser) setUserTick((n) => n + 1);
    return off;
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const key = enabled && draftUser() ? draftKey(path, `dlg:${form}`) : null;
  const base = useRef<Snap | null>(null);
  const last = useRef<Snap>({});
  const [dirty, setDirty] = useState(false);
  const dirtyRef = useRef(false);
  const [restoredAt, setRestoredAt] = useState<number | null>(null);
  const [other, setOther] = useState<Draft<Snap> | null>(null);
  const [has, setHas] = useState(false); // dialog has any fields at all
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const unmountWaiters = useRef<(() => void)[]>([]);

  const persist = useCallback(() => {
    clearTimeout(timer.current);
    if (!key || !base.current) return;
    if (dirtyRef.current) writeDraft(key, { route: path, form: `dlg:${form}`, label, data: last.current });
    else deleteDraft(key);
  }, [key, path, form, label]);

  const recompute = useCallback(() => {
    const root = ref.current; if (!root || !base.current) return;
    const s = snapshot(root);
    for (const k of Object.keys(s)) if (!(k in base.current)) base.current[k] = s[k]; // fields that appeared later start as "saved"
    last.current = s;
    const d = differs(base.current, s);
    dirtyRef.current = d; setDirty(d);
    clearTimeout(timer.current); timer.current = setTimeout(persist, 1000);
  }, [ref, persist]);

  // Take the "saved" snapshot once the dialog has drawn, then bring back any draft.
  useEffect(() => {
    if (!key) return;
    cancelDeferredDelete(key);
    let alive = true;
    const t = setTimeout(() => {
      const root = ref.current; if (!alive || !root) return;
      base.current = snapshot(root); last.current = { ...base.current };
      setHas(Object.keys(base.current).length > 0);
      const d = readDraft<Snap>(key);
      if (d && differs(base.current, d.data)) { apply(root, d.data); setRestoredAt(d.savedAt); setTimeout(recompute, 30); }
    }, 60);
    return () => { alive = false; clearTimeout(t); };
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps

  // Watch the dialog's own fields.
  useEffect(() => {
    const root = ref.current; if (!root || !key) return;
    const on = (e: Event) => { const t = e.target as HTMLElement; if (t.closest?.("[data-no-draft]")) return; recompute(); };
    root.addEventListener("input", on); root.addEventListener("change", on); root.addEventListener("draftchange", on);
    root.addEventListener("focusout", persist);
    return () => { root.removeEventListener("input", on); root.removeEventListener("change", on); root.removeEventListener("draftchange", on); root.removeEventListener("focusout", persist); };
  }, [ref, key, recompute, persist]);

  useEffect(() => {
    const vis = () => { if (document.visibilityState === "hidden") persist(); };
    window.addEventListener("pagehide", persist); document.addEventListener("visibilitychange", vis);
    return () => { window.removeEventListener("pagehide", persist); document.removeEventListener("visibilitychange", vis); };
  }, [persist]);

  useEffect(() => {
    if (!key) return;
    const on = (e: StorageEvent) => {
      if (e.key !== key || !e.newValue) return;
      try { const d = JSON.parse(e.newValue) as Draft<Snap>; if (d.tab !== TAB_ID && differs(last.current, d.data)) setOther(d); } catch { /* ignore */ }
    };
    window.addEventListener("storage", on);
    return () => window.removeEventListener("storage", on);
  }, [key]);

  // Closed by the app itself (after a successful save) => the draft is done. Closed on purpose with Keep Draft => kept.
  const persistRef = useRef(persist); persistRef.current = persist;
  useEffect(() => () => {
    clearTimeout(timer.current);
    unmountWaiters.current.forEach((f) => f());
    if (!key) return;
    if (isLeaving()) persistRef.current(); else deferDeleteDraft(key);
  }, [key]);

  const discard = useCallback(() => {
    const root = ref.current;
    if (root && base.current) apply(root, base.current);
    deleteDraft(key); dirtyRef.current = false; setDirty(false); setRestoredAt(null); setOther(null);
  }, [ref, key]);

  /** "Save Changes" from the leave prompt: press the dialog's main button, then wait for the app to close it. */
  const save = useCallback(() => new Promise<boolean>((resolve) => {
    const btn = ref.current?.querySelector<HTMLButtonElement>(".df .btn.primary:not([disabled])");
    if (!btn) { resolve(false); return; }
    const t = setTimeout(() => resolve(false), 10000);
    unmountWaiters.current.push(() => { clearTimeout(t); resolve(true); });
    btn.click();
  }), [ref]);

  const gid = useId();
  const guard = useMemo<Guard>(() => ({ id: gid, label, isDirty: () => dirtyRef.current, discard, flush: persist, save }), [gid, label, discard, persist, save]);
  useEffect(() => (key ? registerGuard(guard) : undefined), [guard, key]);

  const requestClose = useCallback((close: () => void) => guardedClose(guard, close), [guard]);

  // Footer Cancel / Close buttons are the dialog's own "close" too.
  const bypass = useRef(false);
  useEffect(() => {
    const root = ref.current; if (!root || !key) return;
    const on = (e: MouseEvent) => {
      if (bypass.current || !dirtyRef.current) return;
      const b = (e.target as HTMLElement).closest?.("button"); if (!b || !root.contains(b)) return;
      if (!/^(cancel|close)$/i.test((b.textContent ?? "").trim())) return;
      e.preventDefault(); e.stopPropagation();
      guardedClose(guard, () => { bypass.current = true; b.click(); bypass.current = false; });
    };
    root.addEventListener("click", on, true);
    return () => root.removeEventListener("click", on, true);
  }, [ref, key, guard]);

  const banner = has ? (
    <DraftBanner restoredAt={restoredAt} otherTabAt={other?.savedAt ?? null} onUndo={discard}
      onLoadOther={() => { const root = ref.current; if (root && other) { apply(root, other.data); setRestoredAt(other.savedAt); setTimeout(recompute, 30); } setOther(null); }}
      onDismissOther={() => { setOther(null); persist(); }} />
  ) : null;
  return { dirty, requestClose, banner };
}
