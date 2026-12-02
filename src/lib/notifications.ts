"use client";
import { useEffect, useSyncExternalStore } from "react";
import { supabaseBrowser } from "@/lib/supabase/client";

export type NotificationKind = "website_lead" | "doc_opened" | "doc_signed" | "doc_completed" | "link_expired" | "email_failed"
  | "portal_message" | "portal_answer" | "portal_approval" | "portal_upload";
export type Notification = { id: string; kind: NotificationKind; title: string; body: string | null; link: string | null; read_at: string | null; created_at: string };
export type NotifyPrefs = Record<NotificationKind | "email_me", boolean>;

/** Icon and color per alert kind, plus the wording on the "What Alerts Me" switches. */
export const KINDS: Record<NotificationKind, { icon: string; color: string; pref: string }> = {
  website_lead: { icon: "star", color: "var(--sl-yellow)", pref: "New website lead" },
  doc_opened: { icon: "eye", color: "var(--sl-blue-soft)", pref: "Client opened a document" },
  doc_signed: { icon: "edit", color: "var(--sl-lime)", pref: "Client signed" },
  doc_completed: { icon: "check", color: "var(--sl-lime)", pref: "Everyone signed (signed PDF ready)" },
  link_expired: { icon: "clock", color: "var(--sl-amber)", pref: "Signing link expired" },
  email_failed: { icon: "mail", color: "var(--sl-red)", pref: "An email failed to send" },
  portal_message: { icon: "mail", color: "var(--sl-blue-soft)", pref: "Client sent a message in the portal" },
  portal_answer: { icon: "edit", color: "var(--sl-yellow)", pref: "Client answered a question" },
  portal_approval: { icon: "check", color: "var(--sl-lime)", pref: "Client approved a saving" },
  portal_upload: { icon: "upload", color: "var(--sl-violet)", pref: "Client uploaded a file" },
};

/** "2:17 PM" today, "Yesterday", else "Nov 28". */
export function whenText(iso: string) {
  const d = new Date(iso), now = new Date();
  const day = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const diff = Math.round((day(now) - day(d)) / 864e5);
  if (diff === 0) return d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
  if (diff === 1) return "Yesterday";
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric", ...(d.getFullYear() !== now.getFullYear() ? { year: "numeric" } : {}) });
}

/* ---------- One shared store for the bell, the sidebar and the Notifications page ---------- */
type State = { items: Notification[]; unread: number; loaded: boolean };
let state: State = { items: [], unread: 0, loaded: false };
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());
let started = false;
let sb: ReturnType<typeof supabaseBrowser> | null = null;
const client = () => (sb ??= supabaseBrowser());

export async function reloadNotifications() {
  const c = client();
  const [list, count] = await Promise.all([
    c.from("notifications").select("id,kind,title,body,link,read_at,created_at").order("created_at", { ascending: false }).limit(100),
    c.from("notifications").select("id", { count: "exact", head: true }).is("read_at", null),
  ]);
  if (list.error) return;
  state = { items: (list.data ?? []) as Notification[], unread: count.count ?? 0, loaded: true };
  emit();
}

function start() {
  if (started || typeof window === "undefined") return;
  started = true;
  reloadNotifications();
  const c = client();
  c.channel("notifications-bell").on("postgres_changes", { event: "*", schema: "public", table: "notifications" }, () => reloadNotifications()).subscribe();
  window.addEventListener("focus", () => reloadNotifications());
  setInterval(() => { if (document.visibilityState === "visible") reloadNotifications(); }, 120_000);
}

export function useNotifications() {
  useEffect(start, []);
  return useSyncExternalStore((l) => { listeners.add(l); return () => listeners.delete(l); }, () => state, () => state);
}

export async function markRead(ids: string[] | "all") {
  const now = new Date().toISOString();
  const hit = (n: Notification) => !n.read_at && (ids === "all" || ids.includes(n.id));
  const changed = state.items.filter(hit).length;
  state = { ...state, items: state.items.map((n) => (hit(n) ? { ...n, read_at: now } : n)), unread: ids === "all" ? 0 : Math.max(0, state.unread - changed) };
  emit();
  const q = client().from("notifications").update({ read_at: now }).is("read_at", null);
  await (ids === "all" ? q : q.in("id", ids));
}

export async function markUnread(id: string) {
  state = { ...state, items: state.items.map((n) => (n.id === id ? { ...n, read_at: null } : n)), unread: state.unread + 1 };
  emit();
  await client().from("notifications").update({ read_at: null }).eq("id", id);
}
