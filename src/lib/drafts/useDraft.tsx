"use client";
import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { draftKey, readDraft, writeDraft, deleteDraft, onDraftUserChange, draftUser, TAB_ID, type Draft } from "./store";
import { registerGuard, guardedClose, type Guard } from "./guard";
import { DraftBanner } from "@/components/ui/DraftBanner";

/**
 * Drafts for a form or page whose state lives in React (RecordForm, the document editor, grids, line items).
 * Pass the current value and its setter; the value must be JSON-safe. You can also pass serialize/restore.
 *  - Autosaves about every second while there are edits, plus on blur and when the page is hidden or closed.
 *  - Restores the draft when the same form opens again and shows "Draft restored from … · Undo Changes".
 *  - Clears only on clear() (call it after the server confirms the save) or Undo Changes.
 */
export function useDraft<T>({ form, label, value, setValue, version, save, enabled = true, savedJson }: {
  /** Which form/record, e.g. "companies:9f1c…" or "companies:new". Combined with user + page address. */
  form: string; label: string;
  value: T; setValue: (v: T) => void;
  /** The record's last-saved version (updated_at), to warn when it changed elsewhere since the draft. */
  version?: string | null;
  /** The real save. Resolve true only when the server confirmed it. */
  save?: () => Promise<boolean>;
  enabled?: boolean;
  /** For screens that track their own "last saved" copy (JSON of the saved value). Defaults to the value it opened with. */
  savedJson?: string;
}) {
  const path = usePathname();
  const [, setUserTick] = useState(0);
  const renderedUser = draftUser();
  // The signed-in person is set by the app shell, which can finish after this form: re-check once subscribed.
  useEffect(() => {
    const off = onDraftUserChange(() => setUserTick((n) => n + 1));
    if (draftUser() !== renderedUser) setUserTick((n) => n + 1);
    return off;
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const key = enabled && draftUser() ? draftKey(path, form) : null;

  const cur = JSON.stringify(value ?? null);
  const baseline = useRef(savedJson ?? cur);  // the saved values (what Undo Changes goes back to)
  if (savedJson !== undefined) baseline.current = savedJson;
  const valueRef = useRef(value); valueRef.current = value;
  const curRef = useRef(cur); curRef.current = cur;
  const touched = useRef(false);         // edited during this visit (so returning to the saved values clears the draft)
  const [restoredAt, setRestoredAt] = useState<number | null>(null);
  const [conflict, setConflict] = useState(false);
  const [other, setOther] = useState<Draft<T> | null>(null);
  const restoredFor = useRef<string | null>(null);
  const dirty = cur !== baseline.current;
  const dirtyRef = useRef(dirty); dirtyRef.current = dirty;

  // Restore once per key.
  useEffect(() => {
    if (!key || restoredFor.current === key) return;
    restoredFor.current = key;
    const d = readDraft<T>(key);
    if (d && JSON.stringify(d.data ?? null) !== baseline.current) {
      setValue(d.data);
      setRestoredAt(d.savedAt);
      setConflict(!!(version && d.baseVersion && d.baseVersion !== version));
    }
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps

  const persist = useCallback(() => {
    if (!key || restoredFor.current !== key) return;
    if (curRef.current !== baseline.current) writeDraft(key, { route: path, form, label, data: valueRef.current, baseVersion: version ?? null });
    else if (touched.current) deleteDraft(key);
  }, [key, path, form, label, version]);

  // Autosave about every second while typing.
  useEffect(() => {
    if (!key) return;
    if (cur !== baseline.current) touched.current = true;
    const t = setTimeout(persist, 1000);
    return () => clearTimeout(t);
  }, [cur, key, persist]);

  // …and right away on blur, tab hide, page close.
  useEffect(() => {
    const now = () => persist();
    const vis = () => { if (document.visibilityState === "hidden") persist(); };
    window.addEventListener("pagehide", now); window.addEventListener("beforeunload", now);
    document.addEventListener("focusout", now); document.addEventListener("visibilitychange", vis);
    return () => { window.removeEventListener("pagehide", now); window.removeEventListener("beforeunload", now); document.removeEventListener("focusout", now); document.removeEventListener("visibilitychange", vis); };
  }, [persist]);

  // Two tabs editing the same thing: the newest draft wins and the other tab says so.
  useEffect(() => {
    if (!key) return;
    const on = (e: StorageEvent) => {
      if (e.key !== key || !e.newValue) return;
      try { const d = JSON.parse(e.newValue) as Draft<T>; if (d.tab !== TAB_ID && JSON.stringify(d.data) !== curRef.current) setOther(d); } catch { /* ignore */ }
    };
    window.addEventListener("storage", on);
    return () => window.removeEventListener("storage", on);
  }, [key]);

  /** Call after the server confirms the save. */
  const clear = useCallback(() => {
    deleteDraft(key); baseline.current = curRef.current; touched.current = false;
    setRestoredAt(null); setConflict(false); setOther(null);
  }, [key]);
  /** Put back the saved values and delete the draft. */
  const discard = useCallback(() => {
    deleteDraft(key); setValue(JSON.parse(baseline.current) as T); curRef.current = baseline.current; touched.current = false;
    setRestoredAt(null); setConflict(false); setOther(null);
  }, [key, setValue]);

  const gid = useId();
  const saveRef = useRef(save); saveRef.current = save;
  const guard = useMemo<Guard>(() => ({
    id: gid, label, isDirty: () => dirtyRef.current, discard, flush: persist,
    save: saveRef.current ? () => saveRef.current!() : undefined,
  }), [gid, label, discard, persist]);
  useEffect(() => (key ? registerGuard(guard) : undefined), [guard, key]);

  const requestClose = useCallback((close: () => void) => guardedClose(guard, close), [guard]);

  const banner = (
    <DraftBanner restoredAt={restoredAt} conflict={conflict} otherTabAt={other?.savedAt ?? null}
      onUndo={discard}
      onKeepDraft={() => { setConflict(false); }}
      onUseNewer={discard}
      onLoadOther={() => { if (other) { setValue(other.data); setRestoredAt(other.savedAt); } setOther(null); }}
      onDismissOther={() => { setOther(null); persist(); }} />
  );
  return { dirty, restoredAt, conflict, clear, discard, requestClose, banner, flush: persist };
}
