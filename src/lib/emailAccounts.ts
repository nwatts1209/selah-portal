/* ------------------------------------------------------------------ *
 * Connected email accounts: pure rules shared by the Microsoft routes and
 * the Email Accounts card (no server-only imports, so they are unit-tested).
 *   - Many Microsoft accounts per portal user, each feeding Recent Communications.
 *   - Exactly one of them (the ★ "contacts" account) keeps contacts in two-way sync.
 * ------------------------------------------------------------------ */

/** Tenant id Microsoft uses for every personal (Outlook.com / Hotmail / Live) account. */
export const MSA_TENANT_ID = "9188040d-6c67-4c5b-b112-36a304b66dad";
/** New sign-ins (Add Account / Reconnect) go through the multi-tenant endpoint. */
export const SIGN_IN_AUTHORITY = "common";

const GUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Read the claims of an id_token (no signature check: it came straight from Microsoft's token endpoint over TLS). */
export function idTokenClaims(idToken: string | null | undefined): Record<string, unknown> {
  const part = (idToken ?? "").split(".")[1];
  if (!part) return {};
  try {
    const b64 = part.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(part.length / 4) * 4, "=");
    const json = new TextDecoder().decode(Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)));
    const v = JSON.parse(json);
    return v && typeof v === "object" ? v : {};
  } catch { return {}; }
}

/** Where to refresh this account's tokens later: its own tenant, "consumers" for personal accounts, "organizations" if unknown. */
export function authorityFromClaims(claims: Record<string, unknown>): string {
  const tid = typeof claims.tid === "string" ? claims.tid.toLowerCase() : "";
  if (tid === MSA_TENANT_ID) return "consumers";
  if (GUID.test(tid)) return tid;
  return "organizations";
}

/**
 * Token endpoint for refreshing a stored account. null (connections made before multi-account) means the portal's own
 * tenant (MICROSOFT_TENANT_ID), so the existing Selah connection keeps refreshing exactly as before.
 */
export function refreshAuthority(stored: string | null | undefined, portalTenant: string | null | undefined): string {
  const s = (stored ?? "").trim();
  if (s) return s;
  return (portalTenant ?? "").trim() || "organizations";
}

/** The signed-in account's email: Graph /me mail, then sign-in name, then the token's claims. Lower-case. */
export function accountEmailOf(me: { mail?: string | null; userPrincipalName?: string | null } | null | undefined, claims: Record<string, unknown> = {}): string | null {
  const pick = [me?.mail, me?.userPrincipalName, claims.email as string | undefined, claims.preferred_username as string | undefined]
    .map((x) => (x ?? "").trim().toLowerCase()).find((x) => /^[^\s@]+@[^\s@]+$/.test(x) && !x.includes("#ext#"));
  return pick ?? null;
}

/* ---------- connect / reconnect ---------- */
export type AccountRow = { id: string; account_email: string | null; contacts_sync: boolean; comms_enabled?: boolean; created_at?: string };

/**
 * After a Microsoft sign-in: which row gets the new tokens?
 *  - Same email already connected → update that row (never duplicate).
 *  - Reconnect of a row that has no email on file → update that row.
 *  - Anything else (including signing into a different email during Reconnect) → a new account.
 * The very first account becomes the contacts account.
 */
export function callbackTarget(rows: AccountRow[], email: string | null, reconnectId?: string | null):
  { action: "update"; id: string; contactsSync: boolean } | { action: "insert"; contactsSync: boolean } {
  const e = (email ?? "").toLowerCase();
  const same = e ? rows.find((r) => (r.account_email ?? "").toLowerCase() === e) : undefined;
  if (same) return { action: "update", id: same.id, contactsSync: same.contacts_sync };
  const target = reconnectId ? rows.find((r) => r.id === reconnectId) : undefined;
  if (target && !target.account_email) return { action: "update", id: target.id, contactsSync: target.contacts_sync };
  return { action: "insert", contactsSync: !rows.some((r) => r.contacts_sync) };
}

/** The account that keeps contacts in sync (or null when none is flagged). */
export const contactsAccount = <T extends AccountRow>(rows: T[]): T | null => rows.find((r) => r.contacts_sync) ?? null;

/** Contacts account first, then oldest first: the order accounts are listed and searched in. */
export function orderAccounts<T extends AccountRow>(rows: T[]): T[] {
  return [...rows].sort((a, b) => Number(b.contacts_sync) - Number(a.contacts_sync) || (a.created_at ?? "").localeCompare(b.created_at ?? ""));
}

/** Can this account be disconnected? The contacts account can't while other accounts exist. */
export function disconnectRule(rows: AccountRow[], id: string): { ok: true } | { ok: false; error: string } {
  const row = rows.find((r) => r.id === id);
  if (!row) return { ok: false, error: "That account isn't connected." };
  if (row.contacts_sync && rows.length > 1) return { ok: false, error: "This account keeps your contacts in sync. Choose Use For Contacts on another account first." };
  return { ok: true };
}

/** Can this account become the contacts account? */
export function contactsSwitchRule(rows: AccountRow[], id: string): { ok: true; previous: string | null } | { ok: false; error: string } {
  const row = rows.find((r) => r.id === id);
  if (!row) return { ok: false, error: "That account isn't connected." };
  const prev = contactsAccount(rows);
  return { ok: true, previous: prev && prev.id !== id ? prev.id : null };
}

/* ---------- display ---------- */
export const domainOf = (email: string | null | undefined) => ((email ?? "").split("@")[1] ?? "").toLowerCase() || (email ?? "");

/** Two initials from a display name, else from the email's first part. */
export function initialsOf(name: string | null | undefined, email: string | null | undefined): string {
  const words = (name ?? "").replace(/[^\p{L}\p{N}\s]/gu, " ").split(/\s+/).filter(Boolean);
  if (words.length >= 2) return (words[0][0] + words[1][0]).toUpperCase();
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return ((email ?? "?").split("@")[0].replace(/[^a-z0-9]/gi, "").slice(0, 2) || "?").toUpperCase();
}

/** Theme colors for the initials tile, picked in order (or by the row's saved color name). */
export const ACCOUNT_COLORS = ["var(--sl-yellow)", "var(--sl-blue-soft)", "var(--sl-lime)", "var(--sl-violet)", "var(--sl-amber)", "var(--sl-champagne)"];
export function accountColor(index: number, saved?: string | null): string {
  if (saved && /^--sl-[a-z0-9-]+$/.test(saved)) return `var(${saved})`;
  return ACCOUNT_COLORS[((index % ACCOUNT_COLORS.length) + ACCOUNT_COLORS.length) % ACCOUNT_COLORS.length];
}

/** "Just Now" / "5 Min Ago" / "3 Hr Ago" / "2 Days Ago". */
export function agoText(at: string | null | undefined, now = Date.now()): string {
  if (!at) return "Not Yet";
  const t = new Date(at).getTime();
  if (isNaN(t)) return "Not Yet";
  const m = Math.max(0, Math.round((now - t) / 60000));
  if (m < 1) return "Just Now";
  if (m < 60) return `${m} Min Ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} Hr Ago`;
  const d = Math.round(h / 24);
  return `${d} ${d === 1 ? "Day" : "Days"} Ago`;
}
