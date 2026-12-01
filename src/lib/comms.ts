/* ------------------------------------------------------------------ *
 * Recent Communications: pure helpers shared by the Outlook routes and the
 * Communications panel (no server-only imports, so they are unit-tested).
 * ------------------------------------------------------------------ */

/* ---------- Microsoft permissions ---------- */
/** What the portal asks for when someone connects (or reconnects) Outlook. */
export const SCOPES = "offline_access User.Read Contacts.ReadWrite Mail.Read Calendars.Read Mail.Send";
/** What every connection made before email/calendar existed was granted. */
export const LEGACY_SCOPES = "offline_access User.Read Contacts.ReadWrite";

/** Microsoft returns granted scopes like "https://graph.microsoft.com/Mail.Read User.Read openid". Strip the resource prefix. */
export function normalizeScopes(s: string | null | undefined): string[] {
  return Array.from(new Set((s ?? "").split(/\s+/).filter(Boolean).map((x) => x.replace(/^https:\/\/graph\.microsoft\.com\//i, ""))));
}
/** Scopes to send on a refresh: exactly what was granted (asking for more fails the refresh). Old connections fall back to the original three. */
export function refreshScopes(granted: string | null | undefined): string {
  const list = normalizeScopes(granted).filter((x) => !/^(openid|profile|email)$/i.test(x));
  if (!list.length) return LEGACY_SCOPES;
  if (!list.some((x) => x.toLowerCase() === "offline_access")) list.unshift("offline_access");
  return list.join(" ");
}
export function hasScope(granted: string | null | undefined, scope: string): boolean {
  const want = scope.toLowerCase();
  return normalizeScopes(granted).some((x) => { const l = x.toLowerCase(); return l === want || l === `${want}.shared` || (want.endsWith(".read") && l === want.replace(/\.read$/, ".readwrite")); });
}
/** Can the portal send email as the connected user (documents, signing links, lead alerts)? */
export const sendGranted = (granted: string | null | undefined) => hasScope(granted, "Mail.Send");
export const mailAndCalendarGranted = (granted: string | null | undefined) => hasScope(granted, "Mail.Read") && hasScope(granted, "Calendars.Read");

/* ---------- shapes ---------- */
export type Person = { name: string; email: string };
export type LoggedRef = { id: string; engagementId: string; engagementName: string; meetingId: string | null };
export type CommItem = {
  id: string; kind: "email" | "meeting"; direction: "sent" | "received" | "meeting";
  subject: string; preview: string; at: string; end?: string | null;
  from?: Person | null; to: Person[]; cc: Person[];
  hasAttachments: boolean; webLink: string | null;
  location?: string | null; online?: boolean; cancelled?: boolean;
  logged: LoggedRef[];
};
export type CommsResponse = {
  connected: boolean; mailGranted: boolean; mailbox?: string | null; error?: string;
  items: CommItem[]; upcoming: CommItem[];
  loggedByEngagement: { engagementId: string; engagementName: string; count: number }[];
};

/* ---------- Graph → items ---------- */
type GAddr = { emailAddress?: { name?: string | null; address?: string | null } } | null | undefined;
export const lower = (s: string | null | undefined) => (s ?? "").trim().toLowerCase();
export const toPerson = (a: GAddr): Person | null => {
  const email = lower(a?.emailAddress?.address); const name = (a?.emailAddress?.name ?? "").trim();
  return email || name ? { name: name || email, email } : null;
};
const people = (l: GAddr[] | null | undefined) => (l ?? []).map(toPerson).filter(Boolean) as Person[];

/** Sent when the message is from the connected mailbox, otherwise received. */
export function emailDirection(fromEmail: string | null | undefined, mailbox: string | null | undefined): "sent" | "received" {
  return mailbox && lower(fromEmail) === lower(mailbox) ? "sent" : "received";
}

export type GMessage = {
  id: string; subject?: string | null; bodyPreview?: string | null; from?: GAddr; toRecipients?: GAddr[]; ccRecipients?: GAddr[];
  receivedDateTime?: string | null; sentDateTime?: string | null; hasAttachments?: boolean; webLink?: string | null; isDraft?: boolean;
};
export function messageToItem(m: GMessage, mailbox: string | null | undefined): CommItem {
  const from = toPerson(m.from);
  const direction = emailDirection(from?.email, mailbox);
  return {
    id: m.id, kind: "email", direction, subject: m.subject?.trim() || "(No Subject)", preview: (m.bodyPreview ?? "").trim(),
    at: (direction === "sent" ? m.sentDateTime ?? m.receivedDateTime : m.receivedDateTime ?? m.sentDateTime) ?? new Date(0).toISOString(),
    from, to: people(m.toRecipients), cc: people(m.ccRecipients), hasAttachments: !!m.hasAttachments, webLink: m.webLink ?? null, logged: [],
  };
}
/** Merge several searches: skip drafts, one entry per message, newest first. */
export function mergeMessages(lists: GMessage[][], mailbox: string | null | undefined): CommItem[] {
  const seen = new Map<string, CommItem>();
  for (const l of lists) for (const m of l) if (!m.isDraft && !seen.has(m.id)) seen.set(m.id, messageToItem(m, mailbox));
  return [...seen.values()].sort((a, b) => b.at.localeCompare(a.at));
}

export type GEvent = {
  id: string; subject?: string | null; bodyPreview?: string | null; start?: { dateTime?: string; timeZone?: string }; end?: { dateTime?: string; timeZone?: string };
  location?: { displayName?: string | null } | null; attendees?: GAddr[]; organizer?: GAddr; webLink?: string | null; isOnlineMeeting?: boolean; isCancelled?: boolean;
};
/** Graph returns times without an offset in the zone we ask for; we always ask for UTC. */
export const utcIso = (d: { dateTime?: string } | undefined) => {
  if (!d?.dateTime) return null;
  const s = /[zZ]|[+-]\d\d:\d\d$/.test(d.dateTime) ? d.dateTime : `${d.dateTime}Z`;
  const t = new Date(s); return isNaN(t.getTime()) ? null : t.toISOString();
};
/** True when the organizer or any attendee is one of the given addresses. */
export function eventIncludes(e: GEvent, emails: Set<string>): boolean {
  return [e.organizer, ...(e.attendees ?? [])].some((a) => emails.has(lower(a?.emailAddress?.address)));
}
export function eventToItem(e: GEvent): CommItem {
  const organizer = toPerson(e.organizer);
  const attendees = people(e.attendees).filter((p) => p.email !== organizer?.email);
  return {
    id: e.id, kind: "meeting", direction: "meeting", subject: e.subject?.trim() || "(No Title)", preview: (e.bodyPreview ?? "").trim(),
    at: utcIso(e.start) ?? new Date(0).toISOString(), end: utcIso(e.end), from: organizer, to: attendees, cc: [],
    hasAttachments: false, webLink: e.webLink ?? null, location: e.location?.displayName?.trim() || (e.isOnlineMeeting ? "Online Meeting" : null),
    online: !!e.isOnlineMeeting, cancelled: !!e.isCancelled, logged: [],
  };
}
/** Past meetings join the list; future ones go to Upcoming (soonest first). */
export function splitEvents(events: GEvent[], emails: Set<string>, now = Date.now()): { past: CommItem[]; upcoming: CommItem[] } {
  const mine = events.filter((e) => !e.isCancelled && eventIncludes(e, emails)).map(eventToItem);
  return {
    past: mine.filter((m) => new Date(m.at).getTime() <= now).sort((a, b) => b.at.localeCompare(a.at)),
    upcoming: mine.filter((m) => new Date(m.at).getTime() > now).sort((a, b) => a.at.localeCompare(b.at)),
  };
}
/** Clean, de-duplicated, lower-case email list (capped). */
export function cleanEmails(list: (string | null | undefined)[], cap = 12): string[] {
  return Array.from(new Set(list.map(lower).filter((e) => /^[^\s@"]+@[^\s@"]+\.[^\s@"]+$/.test(e)))).slice(0, cap);
}

/* ---------- grouping and summaries (used by the panel) ---------- */
export type Group = "Today" | "This Week" | "This Month" | "Earlier";
export function groupOf(at: string, now = new Date()): Group {
  const d = new Date(at);
  const startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  if (d.getTime() >= startOfDay) return "Today";
  const days = (startOfDay - d.getTime()) / 86400000;
  if (days < 7) return "This Week";
  if (days < 30) return "This Month";
  return "Earlier";
}
export function groupItems<T extends { at: string }>(items: T[], now = new Date()): { group: Group; items: T[] }[] {
  const out: { group: Group; items: T[] }[] = [];
  for (const it of items) {
    const g = groupOf(it.at, now);
    const last = out[out.length - 1];
    if (last?.group === g) last.items.push(it); else out.push({ group: g, items: [it] });
  }
  return out;
}
export function daysAgoText(at: string, now = new Date()): string {
  const d = new Date(at);
  const a = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime(), b = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const n = Math.round((a - b) / 86400000);
  return n <= 0 ? "Today" : n === 1 ? "Yesterday" : `${n} Days Ago`;
}
export const within = (at: string, days: number, now = Date.now()) => now - new Date(at).getTime() <= days * 86400000;

export type Filter = "All" | "Emails" | "Meetings" | "With Attachments" | "Logged";
export const FILTERS: Filter[] = ["All", "Emails", "Meetings", "With Attachments", "Logged"];
export function matchesFilter(i: CommItem, f: Filter): boolean {
  return f === "All" || (f === "Emails" && i.kind === "email") || (f === "Meetings" && i.kind === "meeting") || (f === "With Attachments" && i.hasAttachments) || (f === "Logged" && i.logged.length > 0);
}
export function matchesSearch(i: CommItem, q: string): boolean {
  const s = q.trim().toLowerCase(); if (!s) return true;
  return [i.subject, i.preview, i.from?.name, i.from?.email, ...i.to.map((p) => `${p.name} ${p.email}`)].join(" ").toLowerCase().includes(s);
}

/* ---------- saving a copy of email HTML ---------- */
/**
 * Removes the parts of email HTML that could run code or load other pages: script/style/iframe/object/embed/form/meta/link/base,
 * event handler attributes, and javascript:/vbscript:/data:text URLs. The copy is also only ever shown inside a sandboxed frame.
 */
export function stripDangerousHtml(html: string): string {
  let s = html ?? "";
  s = s.replace(/<!--[\s\S]*?-->/g, "");
  s = s.replace(/<(script|style|iframe|frame|frameset|object|embed|applet|noscript|template|svg|math|form|textarea|select|button)\b[\s\S]*?<\/\1\s*>/gi, "");
  s = s.replace(/<\/?(script|style|iframe|frame|frameset|object|embed|applet|noscript|template|svg|math|form|meta|link|base|input|textarea|select|button)\b[^>]*>/gi, "");
  s = s.replace(/\s(on[a-z]+|formaction|srcdoc)\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, "");
  s = s.replace(/\s(href|src|action|background|xlink:href)\s*=\s*("\s*(?:javascript|vbscript|data:text)[^"]*"|'\s*(?:javascript|vbscript|data:text)[^']*'|(?:javascript|vbscript|data:text)[^\s>]*)/gi, "");
  return s;
}
/** The document shown inside the sandboxed frame: no scripts, images allowed, links open a new tab. */
export function emailFrameDoc(html: string): string {
  return `<!doctype html><html><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src https: data: cid:; style-src 'unsafe-inline'; font-src https: data:"><base target="_blank"><style>body{margin:0;padding:16px;font:14px/1.55 Arial,Helvetica,sans-serif;color:#222;background:#fff;overflow-wrap:anywhere}img{max-width:100%;height:auto}table{max-width:100%}pre{white-space:pre-wrap}</style></head><body>${stripDangerousHtml(html)}</body></html>`;
}
export const textToHtml = (t: string) => `<div style="white-space:pre-wrap">${t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")}</div>`;

/* ---------- attachments ---------- */
export const MAX_ATTACHMENT_BYTES = 25 * 1024 * 1024;
const INLINE_TYPES = new Set(["application/pdf", "image/png", "image/jpeg", "image/gif", "image/webp"]);
/** Only PDFs and plain pictures are shown inside the app; everything else always downloads. */
export const canShowInline = (contentType: string | null | undefined) => INLINE_TYPES.has(lower(contentType).split(";")[0]);
export function contentDisposition(kind: "inline" | "attachment", name: string): string {
  const ascii = (name || "attachment").replace(/[^\x20-\x7E]+/g, "_").replace(/["\\]/g, "_");
  return `${kind}; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(name || "attachment")}`;
}
export const safeFileName = (n: string) => (n || "attachment").replace(/[^\w.\- ]+/g, "_");
export function sizeText(n: number | null | undefined): string {
  const b = Number(n ?? 0);
  if (b < 1024) return `${b} B`;
  if (b < 1024 * 1024) return `${Math.round(b / 1024)} KB`;
  return `${(b / 1024 / 1024).toFixed(1)} MB`;
}
