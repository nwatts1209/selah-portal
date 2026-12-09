/**
 * Never Lose My Work: the draft store.
 * Drafts live in this browser's localStorage, keyed "draft:{userId}:{route}:{form}", so they never mix between
 * people or records, survive refresh, tab close, crashes and logout, and expire after 14 days.
 * Every call fails quietly (storage full, private browsing, blocked storage): the app keeps working, it just can't keep a draft.
 */
export type Draft<T = unknown> = {
  v: 1; user: string; route: string; form: string; label: string;
  data: T;
  /** The record's last-saved version (e.g. updated_at) when the draft started, to spot changes made elsewhere. */
  baseVersion?: string | null;
  savedAt: number; tab: string;
};

const PREFIX = "draft:";
export const DRAFT_TTL_MS = 14 * 24 * 60 * 60 * 1000;
export const TAB_ID = typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `t${Math.random().toString(36).slice(2)}`;

let userId: string | null = null;
const userListeners = new Set<() => void>();

/** Set by the app shell from the signed-in account. Drafts are only read and written for this person. */
export function setDraftUser(id: string | null) {
  if (userId === id) return;
  userId = id;
  purgeExpired();
  userListeners.forEach((f) => f());
}
export const draftUser = () => userId;
export function onDraftUserChange(f: () => void) { userListeners.add(f); return () => { userListeners.delete(f); }; }

/** null when nobody is signed in (no drafts are kept for signed-out screens). */
export function draftKey(route: string, form: string): string | null {
  return userId ? `${PREFIX}${userId}:${route}:${form}` : null;
}

function ls(): Storage | null { try { return typeof window === "undefined" ? null : window.localStorage; } catch { return null; } }

export function readDraft<T = unknown>(key: string | null): Draft<T> | null {
  if (!key) return null;
  try {
    const s = ls()?.getItem(key); if (!s) return null;
    const d = JSON.parse(s) as Draft<T>;
    if (!d || d.v !== 1 || d.user !== userId) return null;
    if (Date.now() - d.savedAt > DRAFT_TTL_MS) { ls()?.removeItem(key); return null; }
    return d;
  } catch { return null; }
}

/** Returns false when the browser refused to store it (full or private mode). */
export function writeDraft(key: string | null, d: { route: string; form: string; label: string; data: unknown; baseVersion?: string | null }): boolean {
  if (!key || !userId) return false;
  try { ls()?.setItem(key, JSON.stringify({ v: 1, user: userId, savedAt: Date.now(), tab: TAB_ID, ...d } satisfies Draft)); return true; } catch { return false; }
}

const pendingDeletes = new Map<string, ReturnType<typeof setTimeout>>();
export function deleteDraft(key: string | null) { if (!key) return; cancelDeferredDelete(key); try { ls()?.removeItem(key); } catch { /* blocked */ } }
/** Delete shortly, unless the same form opens again right away (React re-mounts, quick route swaps). */
export function deferDeleteDraft(key: string | null, ms = 400) {
  if (!key) return; cancelDeferredDelete(key);
  pendingDeletes.set(key, setTimeout(() => { pendingDeletes.delete(key); try { ls()?.removeItem(key); } catch { /* blocked */ } }, ms));
}
export function cancelDeferredDelete(key: string | null) { if (!key) return; const t = pendingDeletes.get(key); if (t) { clearTimeout(t); pendingDeletes.delete(key); } }

/** This person's drafts, newest first. */
export function listDrafts(): Draft[] {
  const s = ls(); if (!s || !userId) return [];
  const out: Draft[] = [];
  try {
    for (let i = 0; i < s.length; i++) { const k = s.key(i); if (k?.startsWith(`${PREFIX}${userId}:`)) { const d = readDraft(k); if (d) out.push(d); } }
  } catch { /* blocked */ }
  return out.sort((a, b) => b.savedAt - a.savedAt);
}

/** Remove expired drafts for everyone on this device. */
export function purgeExpired() {
  const s = ls(); if (!s) return;
  try {
    const dead: string[] = [];
    for (let i = 0; i < s.length; i++) {
      const k = s.key(i); if (!k?.startsWith(PREFIX)) continue;
      try { const d = JSON.parse(s.getItem(k) ?? "null") as Draft | null; if (!d || Date.now() - d.savedAt > DRAFT_TTL_MS) dead.push(k); } catch { dead.push(k); }
    }
    dead.forEach((k) => s.removeItem(k));
  } catch { /* blocked */ }
}

/** "just now", "12 min ago", "3 hours ago", "2 days ago". */
export function draftAge(at: number, now = Date.now()): string {
  const m = Math.round((now - at) / 60000);
  if (m < 1) return "just now";
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60); if (h < 24) return `${h} ${h === 1 ? "hour" : "hours"} ago`;
  const d = Math.round(h / 24); return `${d} ${d === 1 ? "day" : "days"} ago`;
}
