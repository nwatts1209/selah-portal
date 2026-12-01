import "server-only";
import crypto from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { formatPhone } from "@/lib/format";
import { SCOPES, refreshScopes, mailAndCalendarGranted, sendGranted } from "@/lib/comms";
import { SIGN_IN_AUTHORITY, authorityFromClaims, idTokenClaims, refreshAuthority } from "@/lib/emailAccounts";

/* ------------------------------------------------------------------ *
 * Microsoft 365 (Outlook) two-way contact sync.
 * Scope: the main Contacts folder of the connected mailbox (everything, both ways). Contacts the portal creates get a "Selah CRM" category.
 * Matching: Outlook id link first, then email. Latest edit wins.
 * Outlook delete → CRM contact marked "Former". CRM delete → removed from Outlook.
 * CRM-only fields (roles, reports-to, portal access, notes) never leave the CRM.
 * ------------------------------------------------------------------ */

export const FOLDER_NAME = "Selah CRM"; // old sub-folder; contacts are moved out of it once, then it's removed
export const CATEGORY = "Selah CRM";
const GRAPH = "https://graph.microsoft.com/v1.0";
// SCOPES (what Connect/Reconnect asks for) and the refresh rules live in lib/comms.ts.

export function msConfig() {
  const clientId = process.env.MICROSOFT_CLIENT_ID, tenant = process.env.MICROSOFT_TENANT_ID, secret = process.env.MICROSOFT_CLIENT_SECRET;
  return { clientId, tenant, secret, ok: !!(clientId && tenant && secret) };
}
export const redirectUri = (origin: string) => `${origin}/api/microsoft/callback`;

/** Sign-in page. Multi-tenant ("common"): any Microsoft 365 work account or personal Outlook.com account can connect. */
export function authorizeUrl(origin: string, state: string, opts: { loginHint?: string | null } = {}) {
  const { clientId } = msConfig();
  const q = new URLSearchParams({ client_id: clientId!, response_type: "code", redirect_uri: redirectUri(origin), response_mode: "query", scope: SCOPES, state, prompt: "select_account" });
  if (opts.loginHint) q.set("login_hint", opts.loginHint);
  return `https://login.microsoftonline.com/${SIGN_IN_AUTHORITY}/oauth2/v2.0/authorize?${q}`;
}
/** A stored account's token authority (null = the portal's own tenant, as for connections made before multi-account). */
export const authorityOf = (stored: string | null | undefined) => refreshAuthority(stored, msConfig().tenant);

/* ---------- token storage (AES-256-GCM, key derived from the client secret) ---------- */
/** scope = what Microsoft actually granted (missing on connections made before email/calendar were added). */
type Tokens = { access_token: string; refresh_token: string; expires_at: number; scope?: string };
const key = () => crypto.createHash("sha256").update(`selah-ms-tokens:${process.env.MICROSOFT_CLIENT_SECRET ?? ""}`).digest();
export function seal(t: Tokens): string {
  const iv = crypto.randomBytes(12), c = crypto.createCipheriv("aes-256-gcm", key(), iv);
  const body = Buffer.concat([c.update(JSON.stringify(t), "utf8"), c.final()]);
  return [iv, c.getAuthTag(), body].map((b) => b.toString("base64")).join(".");
}
export function unseal(s: string | null): Tokens | null {
  if (!s) return null;
  try {
    const [iv, tag, body] = s.split(".").map((p) => Buffer.from(p, "base64"));
    const d = crypto.createDecipheriv("aes-256-gcm", key(), iv); d.setAuthTag(tag);
    return JSON.parse(Buffer.concat([d.update(body), d.final()]).toString("utf8"));
  } catch { return null; }
}

async function tokenRequest(body: Record<string, string>, scope: string, authority: string, prev?: Tokens): Promise<Tokens & { id_token?: string }> {
  const { clientId, secret } = msConfig();
  const r = await fetch(`https://login.microsoftonline.com/${encodeURIComponent(authority)}/oauth2/v2.0/token`, {
    method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ client_id: clientId!, client_secret: secret!, scope, ...body }),
  });
  const j = await r.json();
  if (!r.ok) throw new Error(j.error_description?.split("\r\n")[0] || j.error || `Microsoft sign-in failed (${r.status})`);
  return {
    access_token: j.access_token, refresh_token: j.refresh_token || prev?.refresh_token || "",
    expires_at: Date.now() + (Number(j.expires_in) - 120) * 1000, scope: j.scope || prev?.scope, id_token: j.id_token,
  };
}
/** Redeems a sign-in code at the multi-tenant endpoint; also says which tenant ("authority") the account belongs to. */
export async function exchangeCode(code: string, origin: string): Promise<{ tokens: Tokens; authority: string; claims: Record<string, unknown> }> {
  const { id_token: idToken, ...tokens } = await tokenRequest({ grant_type: "authorization_code", code, redirect_uri: redirectUri(origin) }, SCOPES, SIGN_IN_AUTHORITY);
  const claims = idTokenClaims(idToken);
  return { tokens, authority: authorityFromClaims(claims), claims };
}
/** Refresh asks for exactly the scopes that were granted (so older connections keep working), at the account's own tenant. */
async function refreshTokens(t: Tokens, authority: string | null | undefined): Promise<Tokens> {
  const next = await tokenRequest({ grant_type: "refresh_token", refresh_token: t.refresh_token }, refreshScopes(t.scope), authorityOf(authority), t);
  delete next.id_token;
  return next;
}
/** Can this connection read email and calendar? (False for connections made before those were added; Reconnect fixes it.) */
export const tokensAllowMail = (t: Tokens | null) => !!t && mailAndCalendarGranted(t.scope);
export const tokensAllowSend = (t: Tokens | null) => !!t && sendGranted(t.scope);

/* ---------- Graph helper ---------- */
export class Graph {
  constructor(private token: string) {}
  private async send(method: string, path: string, body?: unknown, headers?: Record<string, string>): Promise<Response> {
    const url = path.startsWith("http") ? path : `${GRAPH}${path}`;
    const prefer = ['IdType="ImmutableId", odata.maxpagesize=200', headers?.Prefer].filter(Boolean).join(", ");
    for (let attempt = 0; attempt < 3; attempt++) {
      const r = await fetch(url, { method, headers: { Authorization: `Bearer ${this.token}`, "Content-Type": "application/json", ...headers, Prefer: prefer }, body: body ? JSON.stringify(body) : undefined });
      if (r.status === 429 || r.status === 503) { await new Promise((ok) => setTimeout(ok, 1000 * Number(r.headers.get("Retry-After") ?? 1))); continue; }
      return r;
    }
    throw new Error("Outlook is busy right now. Try again in a minute.");
  }
  async req<T = Record<string, unknown>>(method: string, path: string, body?: unknown, headers?: Record<string, string>): Promise<T> {
    const r = await this.send(method, path, body, headers);
    if (r.status === 204) return {} as T;
    const j = await r.json().catch(() => ({}));
    if (!r.ok) { const e = new Error(j?.error?.message || `Outlook request failed (${r.status})`) as Error & { status?: number }; e.status = r.status; throw e; }
    return j as T;
  }
  /** Raw bytes (attachments). */
  async bytes(path: string): Promise<ArrayBuffer> {
    const r = await this.send("GET", path);
    if (!r.ok) { const e = new Error(`Outlook request failed (${r.status})`) as Error & { status?: number }; e.status = r.status; throw e; }
    return r.arrayBuffer();
  }
}

export async function ensureFolder(g: Graph): Promise<string> {
  const found = await g.req<{ value: { id: string }[] }>("GET", `/me/contactFolders?$filter=${encodeURIComponent(`displayName eq '${FOLDER_NAME}'`)}`);
  if (found.value?.[0]) return found.value[0].id;
  const made = await g.req<{ id: string }>("POST", "/me/contactFolders", { displayName: FOLDER_NAME });
  return made.id;
}

/* ---------- field mapping ---------- */
type Contact = {
  id: string; company_id: string | null; first_name: string; last_name: string | null; job_title: string | null; department: string | null;
  email: string | null; phone_mobile: string | null; phone_office: string | null; status: string; is_example: boolean;
  updated_at: string; outlook_id: string | null; outlook_change_key: string | null; outlook_synced_at: string | null;
};
type OContact = {
  id: string; changeKey?: string; lastModifiedDateTime?: string; givenName?: string | null; surname?: string | null; jobTitle?: string | null;
  department?: string | null; companyName?: string | null; emailAddresses?: { address?: string; name?: string }[]; businessPhones?: string[];
  mobilePhone?: string | null; categories?: string[]; parentFolderId?: string; "@removed"?: unknown;
};
type Company = { id: string; name: string; dba: string | null; aliases: string[] | null; is_example?: boolean; deleted_at?: string | null };

const clean = (s: string | null | undefined) => (s ?? "").trim() || null;
const lower = (s: string | null | undefined) => (s ?? "").trim().toLowerCase();

export function toOutlook(c: Contact, company: Company | undefined): Record<string, unknown> {
  return {
    givenName: c.first_name, surname: c.last_name ?? "", jobTitle: c.job_title ?? "", department: c.department ?? "",
    companyName: company?.name ?? "",
    emailAddresses: c.email ? [{ address: c.email, name: [c.first_name, c.last_name].filter(Boolean).join(" ") }] : [],
    businessPhones: c.phone_office ? [c.phone_office] : [], mobilePhone: c.phone_mobile ?? "",
  };
}
export function fromOutlook(o: OContact) {
  const first = clean(o.givenName) ?? clean(o.emailAddresses?.[0]?.name) ?? clean(o.emailAddresses?.[0]?.address) ?? "Unnamed";
  return {
    first_name: first, last_name: clean(o.surname), job_title: clean(o.jobTitle), department: clean(o.department),
    email: clean(o.emailAddresses?.[0]?.address)?.toLowerCase() ?? null,
    phone_office: o.businessPhones?.[0] ? formatPhone(o.businessPhones[0]) : null,
    phone_mobile: o.mobilePhone ? formatPhone(o.mobilePhone) : null,
  };
}
export function matchCompany(name: string | null | undefined, companies: Company[]): Company | undefined {
  const n = lower(name); if (!n) return undefined;
  return companies.find((c) => !c.deleted_at && (lower(c.name) === n || lower(c.dba) === n || (c.aliases ?? []).some((a) => lower(a) === n)));
}

/* ---------- the sync ---------- */
/** Not in this mailbox: deleted, or an id from the previous contacts account (Graph answers 404, or 400 "malformed id"). */
const goneFromMailbox = (e: unknown) => {
  const s = (e as { status?: number })?.status;
  return s === 404 || (s === 400 && /malformed|not found|invalid.*id/i.test((e as Error)?.message ?? ""));
};
export type SyncResult = { pulledNew: number; pulledUpdated: number; markedFormer: number; pushedNew: number; pushedUpdated: number; removed: number; review: number; errors: number; message: string; skipped?: boolean };
const SELECT = "givenName,surname,jobTitle,department,companyName,emailAddresses,businessPhones,mobilePhone,lastModifiedDateTime,changeKey,categories";

export async function freshTokens(sb: SupabaseClient, integ: { id: string; token_enc: string | null; authority?: string | null }): Promise<Tokens> {
  let tokens = unseal(integ.token_enc);
  if (!tokens) throw new Error("Outlook connection expired. Click Reconnect.");
  if (Date.now() > tokens.expires_at) {
    tokens = await refreshTokens(tokens, integ.authority);
    await sb.from("integrations").update({ token_enc: seal(tokens), updated_at: new Date().toISOString() }).eq("id", integ.id);
  }
  return tokens;
}

/* ---------- connected accounts ---------- */
export type AccountRecord = {
  id: string; user_id: string; account_email: string | null; account_name: string | null; display_name: string | null; color: string | null;
  token_enc: string | null; authority: string | null; contacts_sync: boolean; comms_enabled: boolean;
  last_sync_at: string | null; last_result: string | null; subscription_id: string | null; created_at: string; updated_at: string;
};
const ACCOUNT_COLS = "id, user_id, account_email, account_name, display_name, color, token_enc, authority, contacts_sync, comms_enabled, last_sync_at, last_result, subscription_id, created_at, updated_at";
/** Every Microsoft account this portal user connected: contacts account first, then oldest first. */
export async function listAccounts(sb: SupabaseClient, userId: string): Promise<AccountRecord[]> {
  const { data } = await sb.from("integrations").select(ACCOUNT_COLS).eq("provider", "microsoft").eq("user_id", userId)
    .order("contacts_sync", { ascending: false }).order("created_at", { ascending: true });
  return (data ?? []) as AccountRecord[];
}
/** The one account that keeps contacts in sync for this user (null when nothing is connected). */
export async function contactsAccountOf(sb: SupabaseClient, userId: string): Promise<{ id: string; last_sync_at: string | null } | null> {
  const { data } = await sb.from("integrations").select("id, last_sync_at").eq("provider", "microsoft").eq("user_id", userId).eq("contacts_sync", true).maybeSingle();
  return data ?? null;
}

/** One connected account's mailbox for Recent Communications. Never exposes tokens to the browser. */
export type Mailbox = { state: "not-connected" } | { state: "no-permission"; mailbox: string | null; accountId: string }
  | { state: "ok"; g: Graph; mailbox: string | null; accountId: string; mailboxes: string[] };
/** accountId picks the account; without it, the contacts account (as before multi-account). */
export async function openMailbox(sb: SupabaseClient, userId: string, accountId?: string | null): Promise<Mailbox> {
  const all = await listAccounts(sb, userId);
  const integ = accountId ? all.find((a) => a.id === accountId) : all[0];
  if (!integ) return { state: "not-connected" };
  const mailbox = integ.account_email ?? null;
  if (!tokensAllowMail(unseal(integ.token_enc))) return { state: "no-permission", mailbox, accountId: integ.id };
  const tokens = await freshTokens(sb, integ);
  return { state: "ok", g: new Graph(tokens.access_token), mailbox, accountId: integ.id, mailboxes: all.map((a) => a.account_email).filter(Boolean) as string[] };
}

/** One sync at a time per mailbox. If a sync is already running, ask it to run once more when it finishes. Only the contacts account syncs. */
export async function runSync(sb: SupabaseClient, userId: string): Promise<SyncResult> {
  const integ = await contactsAccountOf(sb, userId);
  if (!integ) throw new Error("Outlook isn't connected yet.");
  const lockUntil = new Date(Date.now() + 90_000).toISOString(), nowIso = new Date().toISOString();
  const { data: got } = await sb.from("integrations").update({ sync_lock_until: lockUntil, rerun: false })
    .eq("id", integ.id).or(`sync_lock_until.is.null,sync_lock_until.lt.${nowIso}`).select("id");
  if (!got?.length) {
    await sb.from("integrations").update({ rerun: true }).eq("id", integ.id);
    return { pulledNew: 0, pulledUpdated: 0, markedFormer: 0, pushedNew: 0, pushedUpdated: 0, removed: 0, review: 0, errors: 0, message: "A sync is already running; it will pick this up.", skipped: true };
  }
  try {
    let res = await syncOnce(sb, integ.id);
    const { data: again } = await sb.from("integrations").select("rerun").eq("id", integ.id).single();
    if (again?.rerun) { await sb.from("integrations").update({ rerun: false }).eq("id", integ.id); res = await syncOnce(sb, integ.id); }
    return res;
  } finally {
    await sb.from("integrations").update({ sync_lock_until: null }).eq("id", integ.id);
  }
}

async function syncOnce(sb: SupabaseClient, integId: string): Promise<SyncResult> {
  const res: SyncResult = { pulledNew: 0, pulledUpdated: 0, markedFormer: 0, pushedNew: 0, pushedUpdated: 0, removed: 0, review: 0, errors: 0, message: "" };
  const { data: integ } = await sb.from("integrations").select("*").eq("id", integId).single();
  const tokens = await freshTokens(sb, integ);
  const g = new Graph(tokens.access_token);
  const log: { direction: string; action: string; contact_id?: string | null; detail?: string }[] = [];

  const loadContacts = async () => ((await sb.from("contacts").select("id, company_id, first_name, last_name, job_title, department, email, phone_mobile, phone_office, status, is_example, updated_at, outlook_id, outlook_change_key, outlook_synced_at")).data ?? []) as Contact[];
  let contacts = await loadContacts();
  const companies = ((await sb.from("companies").select("id, name, dba, aliases, is_example, deleted_at")).data ?? []) as Company[];

  // One-time move out of the old "Selah CRM" sub-folder into the main Contacts folder.
  if (integ.folder_id) {
    for (const c of contacts.filter((x) => x.outlook_id)) {
      try {
        const made = await g.req<OContact>("POST", "/me/contacts", { ...toOutlook(c, companies.find((x) => x.id === c.company_id)), categories: [CATEGORY] });
        await g.req("DELETE", `/me/contacts/${c.outlook_id}`).catch(() => {});
        await sb.from("contacts").update({ outlook_id: made.id, outlook_change_key: made.changeKey ?? null, outlook_synced_at: new Date().toISOString() }).eq("id", c.id);
        log.push({ direction: "CRM → Outlook", action: "Updated", contact_id: c.id, detail: `${c.first_name} ${c.last_name ?? ""} moved to your main Contacts`.trim() });
      } catch (e) { res.errors++; log.push({ direction: "CRM → Outlook", action: "Error", contact_id: c.id, detail: (e as Error).message }); }
    }
    await g.req("DELETE", `/me/contactFolders/${integ.folder_id}`).catch(() => {});
    await sb.from("integrations").update({ folder_id: null, delta_link: null, subscription_id: null, subscription_expires: null }).eq("id", integ.id);
    integ.folder_id = null; integ.delta_link = null;
    contacts = await loadContacts();
  }

  const exampleCo = new Set(companies.filter((c) => c.is_example).map((c) => c.id));
  const byOutlook = new Map(contacts.filter((c) => c.outlook_id).map((c) => [c.outlook_id!, c]));
  const byEmail = new Map(contacts.filter((c) => c.email && !c.is_example).map((c) => [lower(c.email), c]));
  const touched = new Set<string>();

  // 1) Outlook → CRM: changes since last time in the main Contacts folder.
  const fresh = `/me/contacts/delta?$select=${SELECT}`;
  const newRows: { row: Record<string, unknown>; name: string; companyName: string | null; matched: boolean }[] = [];
  let next: string | undefined = integ.delta_link || fresh;
  let deltaLink: string | null = null;
  while (next) {
    let page: { value: OContact[]; "@odata.nextLink"?: string; "@odata.deltaLink"?: string };
    try { page = await g.req("GET", next); }
    catch (e) { if ((e as { status?: number }).status === 410 && integ.delta_link) { next = fresh; integ.delta_link = null; continue; } throw e; }
    for (const o of page.value ?? []) {
      try {
        const linked = byOutlook.get(o.id);
        if (o["@removed"]) {
          if (linked && linked.status !== "Former") {
            await sb.from("contacts").update({ status: "Former", outlook_id: null, outlook_change_key: null, outlook_synced_at: new Date().toISOString() }).eq("id", linked.id);
            res.markedFormer++; log.push({ direction: "Outlook → CRM", action: "Marked Former", contact_id: linked.id, detail: `${linked.first_name} ${linked.last_name ?? ""} was deleted in Outlook`.trim() });
          } else if (linked) await sb.from("contacts").update({ outlook_id: null, outlook_change_key: null, outlook_synced_at: new Date().toISOString() }).eq("id", linked.id);
          if (linked) touched.add(linked.id);
          continue;
        }
        if (linked && o.changeKey && linked.outlook_change_key === o.changeKey) continue; // our own change coming back
        const fields = fromOutlook(o);
        const match = linked ?? (fields.email ? byEmail.get(fields.email) : undefined);
        const co = matchCompany(o.companyName, companies);
        const now = new Date().toISOString();
        if (match && !match.id) continue; // same email already being added in this run
        if (match) {
          const crmChanged = !match.outlook_synced_at || new Date(match.updated_at) > new Date(match.outlook_synced_at);
          const outlookTime = o.lastModifiedDateTime ? new Date(o.lastModifiedDateTime) : new Date();
          if (crmChanged && new Date(match.updated_at) > outlookTime) { // CRM edit is newer: keep it, it's pushed below
            await sb.from("contacts").update({ outlook_id: o.id, outlook_synced_at: match.outlook_synced_at }).eq("id", match.id); match.outlook_id = o.id; continue;
          }
          const upd: Record<string, unknown> = { ...fields, outlook_id: o.id, outlook_change_key: o.changeKey ?? null, outlook_synced_at: now };
          if (co && !match.company_id) upd.company_id = co.id;
          if (match.status === "Former") upd.status = "Active";
          await sb.from("contacts").update(upd).eq("id", match.id);
          touched.add(match.id); res.pulledUpdated++;
          log.push({ direction: "Outlook → CRM", action: "Updated", contact_id: match.id, detail: `${fields.first_name} ${fields.last_name ?? ""}`.trim() });
        } else {
          // new contact: saved in bulk below (the first sync can bring in hundreds)
          newRows.push({ row: { ...fields, company_id: co?.id ?? null, status: "Active", outlook_id: o.id, outlook_change_key: o.changeKey ?? null, outlook_synced_at: now },
            name: `${fields.first_name} ${fields.last_name ?? ""}`.trim(), companyName: clean(o.companyName), matched: !!co });
          if (fields.email) byEmail.set(fields.email, { id: "", outlook_id: o.id } as Contact); // avoid doubles within this run
        }
      } catch (e) { res.errors++; log.push({ direction: "Outlook → CRM", action: "Error", detail: (e as Error).message }); }
    }
    next = page["@odata.nextLink"]; if (page["@odata.deltaLink"]) deltaLink = page["@odata.deltaLink"];
  }
  for (let i = 0; i < newRows.length; i += 200) {
    const chunk = newRows.slice(i, i + 200);
    const { data: made, error } = await sb.from("contacts").insert(chunk.map((n) => n.row)).select("id, outlook_id");
    if (error) { res.errors += chunk.length; log.push({ direction: "Outlook → CRM", action: "Error", detail: error.message }); continue; }
    const idOf = new Map((made ?? []).map((m) => [m.outlook_id, m.id]));
    for (const n of chunk) {
      const id = idOf.get(n.row.outlook_id as string) ?? null; if (id) touched.add(id);
      res.pulledNew++;
      if (newRows.length <= 50) log.push({ direction: "Outlook → CRM", action: "Created", contact_id: id, detail: n.name });
      if (n.companyName && !n.matched) { res.review++; if (res.review <= 50) log.push({ direction: "Info", action: "Needs Review", contact_id: id, detail: `${n.name}: no company named "${n.companyName}" in the CRM yet` }); }
    }
  }
  if (newRows.length > 50) log.push({ direction: "Outlook → CRM", action: "Created", detail: `${newRows.length} contacts brought in from Outlook` });

  // 2) CRM deletes → remove from Outlook
  const { data: dels } = await sb.from("outlook_pending_deletes").select("outlook_id");
  for (const d of dels ?? []) {
    try { await g.req("DELETE", `/me/contacts/${d.outlook_id}`); res.removed++; log.push({ direction: "CRM → Outlook", action: "Deleted", detail: "Contact deleted in the CRM" }); }
    catch (e) { if (!goneFromMailbox(e)) { res.errors++; log.push({ direction: "CRM → Outlook", action: "Error", detail: (e as Error).message }); continue; } }
    await sb.from("outlook_pending_deletes").delete().eq("outlook_id", d.outlook_id);
  }

  // 3) CRM → Outlook (new or edited since last sync). Example data never goes to Outlook; Former contacts are removed.
  const create = async (c: Contact, company: Company | undefined) => {
    const made = await g.req<OContact>("POST", "/me/contacts", { ...toOutlook(c, company), categories: [CATEGORY] });
    await sb.from("contacts").update({ outlook_id: made.id, outlook_change_key: made.changeKey ?? null, outlook_synced_at: new Date().toISOString() }).eq("id", c.id);
  };
  for (const c of contacts) {
    if (touched.has(c.id) || c.is_example || (c.company_id && exampleCo.has(c.company_id))) continue;
    const company = companies.find((x) => x.id === c.company_id);
    try {
      if (c.status === "Former") {
        if (c.outlook_id) { await g.req("DELETE", `/me/contacts/${c.outlook_id}`).catch(() => {}); await sb.from("contacts").update({ outlook_id: null, outlook_change_key: null, outlook_synced_at: new Date().toISOString() }).eq("id", c.id); res.removed++; log.push({ direction: "CRM → Outlook", action: "Deleted", contact_id: c.id, detail: "Marked Former in the CRM" }); }
        continue;
      }
      if (!c.outlook_id) {
        await create(c, company);
        res.pushedNew++; log.push({ direction: "CRM → Outlook", action: "Created", contact_id: c.id, detail: `${c.first_name} ${c.last_name ?? ""}`.trim() });
      } else if (!c.outlook_synced_at || new Date(c.updated_at) > new Date(c.outlook_synced_at)) {
        try {
          const upd = await g.req<OContact>("PATCH", `/me/contacts/${c.outlook_id}`, toOutlook(c, company));
          await sb.from("contacts").update({ outlook_change_key: upd.changeKey ?? null, outlook_synced_at: new Date().toISOString() }).eq("id", c.id);
          res.pushedUpdated++; log.push({ direction: "CRM → Outlook", action: "Updated", contact_id: c.id, detail: `${c.first_name} ${c.last_name ?? ""}`.trim() });
        } catch (e) {
          if (!goneFromMailbox(e)) throw e;
          await create(c, company); res.pushedNew++; // gone from Outlook without a delete event (or linked to a previous contacts account): re-create
        }
      }
    } catch (e) { res.errors++; log.push({ direction: "CRM → Outlook", action: "Error", contact_id: c.id, detail: (e as Error).message }); }
  }

  const parts = [
    res.pulledNew && `${res.pulledNew} new from Outlook`, res.pulledUpdated && `${res.pulledUpdated} updated from Outlook`, res.markedFormer && `${res.markedFormer} marked Former`,
    res.pushedNew && `${res.pushedNew} added to Outlook`, res.pushedUpdated && `${res.pushedUpdated} updated in Outlook`, res.removed && `${res.removed} removed from Outlook`,
    res.review && `${res.review} need review`, res.errors && `${res.errors} errors`,
  ].filter(Boolean);
  res.message = parts.length ? parts.join(" · ") : "Everything already matches";
  await sb.from("integrations").update({ delta_link: deltaLink ?? integ.delta_link, last_sync_at: new Date().toISOString(), last_result: res.message, updated_at: new Date().toISOString() }).eq("id", integ.id);
  if (log.length) await sb.from("sync_log").insert(log.slice(0, 500).map((l) => ({ provider: "microsoft", ...l })));
  return res;
}

/* ---------- instant updates from Outlook (Microsoft Graph change notifications) ---------- */
export async function ensureSubscription(sb: SupabaseClient, integId: string, origin: string) {
  const secret = process.env.SYNC_SECRET; if (!secret) return;
  const { data: row } = await sb.from("integrations").select("id, token_enc, authority, contacts_sync, folder_id, subscription_id, subscription_expires").eq("id", integId).single();
  if (!row || row.folder_id || !row.contacts_sync) return; // only the contacts account listens for contact changes; old sub-folder moves first
  const integ = row as { id: string; token_enc: string | null; authority: string | null; subscription_id: string | null; subscription_expires: string | null };
  if (integ.subscription_expires && new Date(integ.subscription_expires).getTime() - Date.now() > 24 * 3600 * 1000) return;
  const g = new Graph((await freshTokens(sb, integ)).access_token);
  const expires = new Date(Date.now() + 4000 * 60 * 1000).toISOString(); // Graph allows up to ~3 days for contacts
  try {
    if (integ.subscription_id) {
      await g.req("PATCH", `/subscriptions/${integ.subscription_id}`, { expirationDateTime: expires });
    } else throw Object.assign(new Error("none"), { status: 404 });
  } catch (e) {
    if ((e as { status?: number }).status !== 404) throw e;
    const sub = await g.req<{ id: string }>("POST", "/subscriptions", {
      changeType: "created,updated,deleted", notificationUrl: `${origin}/api/microsoft/notify`, resource: "me/contacts", expirationDateTime: expires, clientState: secret,
    });
    integ.subscription_id = sub.id;
  }
  await sb.from("integrations").update({ subscription_id: integ.subscription_id, subscription_expires: expires }).eq("id", integ.id);
}

/** Stop listening for contact changes on an account (best effort: Microsoft also expires it within 3 days). */
export async function dropSubscription(sb: SupabaseClient, integ: { id: string; token_enc: string | null; authority: string | null; subscription_id: string | null }) {
  if (integ.subscription_id) {
    try { const g = new Graph((await freshTokens(sb, integ)).access_token); await g.req("DELETE", `/subscriptions/${encodeURIComponent(integ.subscription_id)}`); } catch { /* already gone or token expired */ }
  }
  await sb.from("integrations").update({ subscription_id: null, subscription_expires: null, delta_link: null, sync_lock_until: null, rerun: false }).eq("id", integ.id);
}

/**
 * "Use For Contacts": move contact sync to another connected account. Nothing is deleted in the CRM or either Outlook;
 * the new account starts a fresh full sync (matched by email), and the old account stops listening for contact changes.
 */
export async function switchContactsAccount(sb: SupabaseClient, userId: string, newId: string): Promise<SyncResult | null> {
  const all = await listAccounts(sb, userId);
  const next = all.find((a) => a.id === newId);
  if (!next) throw new Error("That account isn't connected.");
  const prev = all.find((a) => a.contacts_sync && a.id !== newId);
  if (!prev && next.contacts_sync) return null;
  if (prev) await dropSubscription(sb, prev);
  const { error } = await sb.rpc("set_contacts_account", { p_integration: newId });
  if (error) throw new Error(error.message);
  return runSync(sb, userId);
}

/* ---------- Sending email (documents, signing links, lead alerts) ---------- */
export type OutMail = {
  to: { name?: string; email: string }[]; cc?: { name?: string; email: string }[]; subject: string; html: string;
  attachments?: { name: string; contentType: string; bytes: Uint8Array }[]; replyTo?: string;
};
/** Sends from the connected Microsoft 365 mailbox and keeps a copy in Sent Items. */
export async function sendMail(g: Graph, m: OutMail) {
  const rcpt = (l: OutMail["to"] = []) => l.filter((x) => x.email).map((x) => ({ emailAddress: { address: x.email, name: x.name || x.email } }));
  await g.req("POST", "/me/sendMail", {
    message: {
      subject: m.subject, body: { contentType: "HTML", content: m.html },
      toRecipients: rcpt(m.to), ccRecipients: rcpt(m.cc),
      ...(m.replyTo ? { replyTo: [{ emailAddress: { address: m.replyTo } }] } : {}),
      attachments: (m.attachments ?? []).map((a) => ({ "@odata.type": "#microsoft.graph.fileAttachment", name: a.name, contentType: a.contentType, contentBytes: Buffer.from(a.bytes).toString("base64") })),
    },
    saveToSentItems: true,
  });
}

/** The business mailbox (the admin's ★ contacts account) for sending, from any server context with an admin-level client. */
export type SendBox = { ok: true; g: Graph; email: string | null; name: string | null } | { ok: false; error: string; needsReconnect?: boolean };
export async function sendBox(sb: SupabaseClient, userId?: string): Promise<SendBox> {
  let q = sb.from("integrations").select("id, token_enc, authority, account_email, account_name").eq("provider", "microsoft");
  if (userId) q = q.eq("user_id", userId);
  const { data: integ } = await q.order("contacts_sync", { ascending: false }).order("created_at", { ascending: true }).limit(1).maybeSingle();
  if (!integ) return { ok: false, error: "Outlook isn't connected. Connect it in Settings → Integrations." };
  if (!tokensAllowSend(unseal(integ.token_enc))) return { ok: false, error: "Allow the portal to send email as you first: Settings → Integrations → Reconnect.", needsReconnect: true };
  try {
    const t = await freshTokens(sb, integ);
    return { ok: true, g: new Graph(t.access_token), email: (integ.account_email as string) ?? null, name: (integ.account_name as string) ?? null };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}
