import "server-only";
import crypto from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { formatPhone } from "@/lib/format";

/* ------------------------------------------------------------------ *
 * Microsoft 365 (Outlook) two-way contact sync.
 * Scope: a dedicated "Selah CRM" contacts folder in the signed-in mailbox.
 * Matching: Outlook id link first, then email. Latest edit wins.
 * Outlook delete → CRM contact marked "Former". CRM delete → removed from Outlook.
 * CRM-only fields (roles, reports-to, portal access, notes) never leave the CRM.
 * ------------------------------------------------------------------ */

export const FOLDER_NAME = "Selah CRM";
const GRAPH = "https://graph.microsoft.com/v1.0";
const SCOPES = "offline_access User.Read Contacts.ReadWrite";

export function msConfig() {
  const clientId = process.env.MICROSOFT_CLIENT_ID, tenant = process.env.MICROSOFT_TENANT_ID, secret = process.env.MICROSOFT_CLIENT_SECRET;
  return { clientId, tenant, secret, ok: !!(clientId && tenant && secret) };
}
export const redirectUri = (origin: string) => `${origin}/api/microsoft/callback`;

export function authorizeUrl(origin: string, state: string) {
  const { clientId, tenant } = msConfig();
  const q = new URLSearchParams({ client_id: clientId!, response_type: "code", redirect_uri: redirectUri(origin), response_mode: "query", scope: SCOPES, state, prompt: "select_account" });
  return `https://login.microsoftonline.com/${tenant}/oauth2/v2.0/authorize?${q}`;
}

/* ---------- token storage (AES-256-GCM, key derived from the client secret) ---------- */
type Tokens = { access_token: string; refresh_token: string; expires_at: number };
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

async function tokenRequest(body: Record<string, string>): Promise<Tokens> {
  const { clientId, tenant, secret } = msConfig();
  const r = await fetch(`https://login.microsoftonline.com/${tenant}/oauth2/v2.0/token`, {
    method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ client_id: clientId!, client_secret: secret!, scope: SCOPES, ...body }),
  });
  const j = await r.json();
  if (!r.ok) throw new Error(j.error_description?.split("\r\n")[0] || j.error || `Microsoft sign-in failed (${r.status})`);
  return { access_token: j.access_token, refresh_token: j.refresh_token, expires_at: Date.now() + (Number(j.expires_in) - 120) * 1000 };
}
export const exchangeCode = (code: string, origin: string) => tokenRequest({ grant_type: "authorization_code", code, redirect_uri: redirectUri(origin) });

/* ---------- Graph helper ---------- */
export class Graph {
  constructor(private token: string) {}
  async req<T = Record<string, unknown>>(method: string, path: string, body?: unknown): Promise<T> {
    const url = path.startsWith("http") ? path : `${GRAPH}${path}`;
    for (let attempt = 0; attempt < 3; attempt++) {
      const r = await fetch(url, { method, headers: { Authorization: `Bearer ${this.token}`, "Content-Type": "application/json", Prefer: 'IdType="ImmutableId"' }, body: body ? JSON.stringify(body) : undefined });
      if (r.status === 429 || r.status === 503) { await new Promise((ok) => setTimeout(ok, 1000 * Number(r.headers.get("Retry-After") ?? 1))); continue; }
      if (r.status === 204) return {} as T;
      const j = await r.json().catch(() => ({}));
      if (!r.ok) { const e = new Error(j?.error?.message || `Outlook request failed (${r.status})`) as Error & { status?: number }; e.status = r.status; throw e; }
      return j as T;
    }
    throw new Error("Outlook is busy right now. Try again in a minute.");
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
  mobilePhone?: string | null; "@removed"?: unknown;
};
type Company = { id: string; name: string; dba: string | null; aliases: string[] | null; is_example?: boolean };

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
  return companies.find((c) => lower(c.name) === n || lower(c.dba) === n || (c.aliases ?? []).some((a) => lower(a) === n));
}

/* ---------- the sync ---------- */
export type SyncResult = { pulledNew: number; pulledUpdated: number; markedFormer: number; pushedNew: number; pushedUpdated: number; removed: number; review: number; errors: number; message: string };

export async function runSync(sb: SupabaseClient, userId: string): Promise<SyncResult> {
  const res: SyncResult = { pulledNew: 0, pulledUpdated: 0, markedFormer: 0, pushedNew: 0, pushedUpdated: 0, removed: 0, review: 0, errors: 0, message: "" };
  const { data: integ } = await sb.from("integrations").select("*").eq("provider", "microsoft").eq("user_id", userId).maybeSingle();
  if (!integ) throw new Error("Outlook isn't connected yet.");
  let tokens = unseal(integ.token_enc);
  if (!tokens) throw new Error("Outlook connection expired. Click Reconnect.");
  if (Date.now() > tokens.expires_at) {
    tokens = await tokenRequest({ grant_type: "refresh_token", refresh_token: tokens.refresh_token });
    await sb.from("integrations").update({ token_enc: seal(tokens), updated_at: new Date().toISOString() }).eq("id", integ.id);
  }
  const g = new Graph(tokens.access_token);
  const folderId: string = integ.folder_id || await ensureFolder(g);
  const log: { direction: string; action: string; contact_id?: string | null; detail?: string }[] = [];

  const [{ data: contactRows }, { data: companyRows }] = await Promise.all([
    sb.from("contacts").select("id, company_id, first_name, last_name, job_title, department, email, phone_mobile, phone_office, status, is_example, updated_at, outlook_id, outlook_change_key, outlook_synced_at"),
    sb.from("companies").select("id, name, dba, aliases, is_example"),
  ]);
  const contacts = (contactRows ?? []) as Contact[]; const companies = (companyRows ?? []) as Company[];
  const exampleCo = new Set(companies.filter((c) => c.is_example).map((c) => c.id));
  const byOutlook = new Map(contacts.filter((c) => c.outlook_id).map((c) => [c.outlook_id!, c]));
  const byEmail = new Map(contacts.filter((c) => c.email).map((c) => [lower(c.email), c]));
  const touched = new Set<string>();

  // 1) Outlook → CRM (delta: only what changed since last time)
  let next: string | undefined = integ.delta_link && integ.folder_id === folderId ? integ.delta_link
    : `/me/contactFolders/${folderId}/contacts/delta?$select=givenName,surname,jobTitle,department,companyName,emailAddresses,businessPhones,mobilePhone,lastModifiedDateTime,changeKey`;
  let deltaLink: string | null = null;
  while (next) {
    const page: { value: OContact[]; "@odata.nextLink"?: string; "@odata.deltaLink"?: string } = await g.req("GET", next);
    for (const o of page.value ?? []) {
      try {
        const linked = byOutlook.get(o.id);
        if (o["@removed"]) {
          if (linked && linked.status !== "Former") {
            await sb.from("contacts").update({ status: "Former", outlook_id: null, outlook_change_key: null, outlook_synced_at: new Date().toISOString() }).eq("id", linked.id);
            res.markedFormer++; log.push({ direction: "Outlook → CRM", action: "Marked Former", contact_id: linked.id, detail: `${linked.first_name} ${linked.last_name ?? ""} was deleted in Outlook` });
          } else if (linked) await sb.from("contacts").update({ outlook_id: null, outlook_change_key: null }).eq("id", linked.id);
          if (linked) touched.add(linked.id);
          continue;
        }
        if (linked && o.changeKey && linked.outlook_change_key === o.changeKey) continue; // our own change coming back
        const fields = fromOutlook(o);
        const match = linked ?? (fields.email ? byEmail.get(fields.email) : undefined);
        const co = matchCompany(o.companyName, companies);
        const now = new Date().toISOString();
        if (match) {
          const crmChanged = !match.outlook_synced_at || new Date(match.updated_at) > new Date(match.outlook_synced_at);
          const outlookTime = o.lastModifiedDateTime ? new Date(o.lastModifiedDateTime) : new Date();
          if (crmChanged && new Date(match.updated_at) > outlookTime) { // CRM edit is newer: keep it, it gets pushed below
            await sb.from("contacts").update({ outlook_id: o.id }).eq("id", match.id); match.outlook_id = o.id; continue;
          }
          const upd: Record<string, unknown> = { ...fields, outlook_id: o.id, outlook_change_key: o.changeKey ?? null, outlook_synced_at: now };
          if (co && !match.company_id) upd.company_id = co.id;
          if (match.status === "Former") upd.status = "Active";
          await sb.from("contacts").update(upd).eq("id", match.id);
          touched.add(match.id); res.pulledUpdated++;
          log.push({ direction: "Outlook → CRM", action: "Updated", contact_id: match.id, detail: `${fields.first_name} ${fields.last_name ?? ""}`.trim() });
        } else {
          const { data: made, error } = await sb.from("contacts").insert({ ...fields, company_id: co?.id ?? null, status: "Active", outlook_id: o.id, outlook_change_key: o.changeKey ?? null, outlook_synced_at: now }).select("id").single();
          if (error) throw error;
          touched.add(made.id); res.pulledNew++;
          log.push({ direction: "Outlook → CRM", action: "Created", contact_id: made.id, detail: `${fields.first_name} ${fields.last_name ?? ""}`.trim() });
          if (o.companyName && !co) { res.review++; log.push({ direction: "Info", action: "Needs Review", contact_id: made.id, detail: `No company named "${o.companyName}" in the CRM. Link it on the contact.` }); }
        }
      } catch (e) { res.errors++; log.push({ direction: "Outlook → CRM", action: "Error", detail: (e as Error).message }); }
    }
    next = page["@odata.nextLink"]; if (page["@odata.deltaLink"]) deltaLink = page["@odata.deltaLink"];
  }

  // 2) CRM deletes → remove from Outlook
  const { data: dels } = await sb.from("outlook_pending_deletes").select("outlook_id");
  for (const d of dels ?? []) {
    try { await g.req("DELETE", `/me/contacts/${d.outlook_id}`); res.removed++; log.push({ direction: "CRM → Outlook", action: "Deleted", detail: "Contact deleted in the CRM" }); }
    catch (e) { if ((e as { status?: number }).status !== 404) { res.errors++; log.push({ direction: "CRM → Outlook", action: "Error", detail: (e as Error).message }); continue; } }
    await sb.from("outlook_pending_deletes").delete().eq("outlook_id", d.outlook_id);
  }

  // 3) CRM → Outlook (new or edited since last sync). Example/demo data and Former contacts stay out of Outlook.
  for (const c of contacts) {
    if (touched.has(c.id) || c.is_example || (c.company_id && exampleCo.has(c.company_id))) continue;
    const company = companies.find((x) => x.id === c.company_id);
    try {
      if (c.status === "Former") {
        if (c.outlook_id) { await g.req("DELETE", `/me/contacts/${c.outlook_id}`).catch(() => {}); await sb.from("contacts").update({ outlook_id: null, outlook_change_key: null, outlook_synced_at: new Date().toISOString() }).eq("id", c.id); res.removed++; log.push({ direction: "CRM → Outlook", action: "Deleted", contact_id: c.id, detail: "Marked Former in the CRM" }); }
        continue;
      }
      if (!c.outlook_id) {
        const made = await g.req<OContact>("POST", `/me/contactFolders/${folderId}/contacts`, toOutlook(c, company));
        await sb.from("contacts").update({ outlook_id: made.id, outlook_change_key: made.changeKey ?? null, outlook_synced_at: new Date().toISOString() }).eq("id", c.id);
        res.pushedNew++; log.push({ direction: "CRM → Outlook", action: "Created", contact_id: c.id, detail: `${c.first_name} ${c.last_name ?? ""}`.trim() });
      } else if (!c.outlook_synced_at || new Date(c.updated_at) > new Date(c.outlook_synced_at)) {
        try {
          const upd = await g.req<OContact>("PATCH", `/me/contacts/${c.outlook_id}`, toOutlook(c, company));
          await sb.from("contacts").update({ outlook_change_key: upd.changeKey ?? null, outlook_synced_at: new Date().toISOString() }).eq("id", c.id);
          res.pushedUpdated++; log.push({ direction: "CRM → Outlook", action: "Updated", contact_id: c.id, detail: `${c.first_name} ${c.last_name ?? ""}`.trim() });
        } catch (e) {
          if ((e as { status?: number }).status !== 404) throw e;
          // Gone from Outlook without a delta event (e.g. folder changed): re-create it.
          const made = await g.req<OContact>("POST", `/me/contactFolders/${folderId}/contacts`, toOutlook(c, company));
          await sb.from("contacts").update({ outlook_id: made.id, outlook_change_key: made.changeKey ?? null, outlook_synced_at: new Date().toISOString() }).eq("id", c.id);
          res.pushedNew++;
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
  await sb.from("integrations").update({ folder_id: folderId, delta_link: deltaLink ?? integ.delta_link, last_sync_at: new Date().toISOString(), last_result: res.message, updated_at: new Date().toISOString() }).eq("id", integ.id);
  if (log.length) await sb.from("sync_log").insert(log.slice(0, 500).map((l) => ({ provider: "microsoft", ...l })));
  return res;
}
