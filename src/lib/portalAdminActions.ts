"use server";
import { revalidatePath } from "next/cache";
import { createClient } from "@supabase/supabase-js";
import { getSessionProfile } from "@/lib/supabase/server";
import { getCompanyInfo } from "@/lib/data";
import { appUrl } from "@/lib/company";

/** Admin side of the Client Portal: messages, file requests, sharing files, and who can log in. */
type Ok = { ok: true; id?: string; message?: string };
type Fail = { ok: false; error: string };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const NOPE: Fail = { ok: false, error: "Only admins can do that." };

async function admin() {
  const { sb, user, profile } = await getSessionProfile();
  if (!user || !profile || profile.role !== "admin") return null;
  return { sb, user, name: profile.full_name || profile.email || "Selah" };
}
const friendly = (m: string) => m.includes("row-level security") ? "Your account doesn't have permission to do that." : m.includes("check constraint") ? "That value isn't allowed here." : m;

/* ---------- Messages ---------- */

/** Sends a reply from Selah into the client's Messages. */
export async function sendPortalMessage(companyId: string, body: string, engagementId?: string | null): Promise<Ok | Fail> {
  const a = await admin(); if (!a) return NOPE;
  const text = String(body ?? "").trim();
  if (!text) return { ok: false, error: "Write a message first." };
  if (text.length > 5000) return { ok: false, error: "Keep messages under 5,000 characters." };
  if (!UUID.test(companyId)) return { ok: false, error: "That company could not be found." };
  const { data, error } = await a.sb.from("portal_messages").insert({
    company_id: companyId, engagement_id: engagementId && UUID.test(engagementId) ? engagementId : null, sender: "selah",
    author_id: a.user.id, author_name: a.name, body: text, admin_read_at: new Date().toISOString(),
  }).select("id").single();
  if (error) return { ok: false, error: friendly(error.message) };
  revalidatePath(`/companies/${companyId}`);
  if (engagementId) revalidatePath(`/engagements/${engagementId}`);
  return { ok: true, id: data.id as string };
}

/** Marks the client's messages as read (and clears their alerts in Notifications). */
export async function markPortalMessagesRead(companyId: string): Promise<Ok | Fail> {
  const a = await admin(); if (!a) return NOPE;
  const now = new Date().toISOString();
  const { data, error } = await a.sb.from("portal_messages").update({ admin_read_at: now }).eq("company_id", companyId).neq("sender", "selah").is("admin_read_at", null).select("id");
  if (error) return { ok: false, error: friendly(error.message) };
  if (data?.length) {
    await a.sb.from("notifications").update({ read_at: now }).eq("kind", "portal_message").eq("link", `/companies/${companyId}?tab=messages`).is("read_at", null);
    revalidatePath(`/companies/${companyId}`);
  }
  return { ok: true };
}

/* ---------- File requests and sharing ---------- */

/** Asks the client for a file (shows on their To-Do). */
export async function addFileRequest(companyId: string, engagementId: string | null, label: string, opts: { send?: boolean; contactId?: string | null } = {}): Promise<Ok | Fail> {
  const a = await admin(); if (!a) return NOPE;
  const text = String(label ?? "").trim();
  if (!text) return { ok: false, error: "Say what you need, e.g. \"Last 3 Verizon bills\"." };
  if (text.length > 200) return { ok: false, error: "Keep it under 200 characters." };
  const send = opts.send !== false;
  const contactId = opts.contactId && UUID.test(opts.contactId) ? opts.contactId : null;
  const { data: last } = await a.sb.from("file_requests").select("sort").eq("company_id", companyId).order("sort", { ascending: false }).limit(1).maybeSingle();
  const { data, error } = await a.sb.from("file_requests").insert({ company_id: companyId, engagement_id: engagementId, label: text, sort: (Number(last?.sort) || 0) + 10,
    contact_id: contactId, status: send ? "open" : "not_sent", sent_at: send ? new Date().toISOString() : null }).select("id").single();
  if (error) return { ok: false, error: friendly(error.message) };
  if (engagementId) revalidatePath(`/engagements/${engagementId}`);
  revalidatePath(`/companies/${companyId}`);
  return { ok: true, id: data.id as string };
}

/** Sends a saved request (it shows on the client's To-Do), cancels one, or opens a cancelled one again. Received requests can't change. */
export async function setFileRequestStatus(id: string, status: "open" | "cancelled"): Promise<Ok | Fail> {
  const a = await admin(); if (!a) return NOPE;
  if (!["open", "cancelled"].includes(status)) return { ok: false, error: "That status isn't allowed." };
  const { data: cur } = await a.sb.from("file_requests").select("sent_at").eq("id", id).maybeSingle();
  const patch: Record<string, unknown> = { status };
  if (status === "open" && !cur?.sent_at) patch.sent_at = new Date().toISOString();
  const { data, error } = await a.sb.from("file_requests").update(patch).eq("id", id).neq("status", "received").select("engagement_id, company_id").maybeSingle();
  if (error) return { ok: false, error: friendly(error.message) };
  if (!data) return { ok: false, error: "Received requests can't be changed." };
  if (data.engagement_id) revalidatePath(`/engagements/${data.engagement_id}`);
  revalidatePath(`/companies/${data.company_id}`);
  return { ok: true };
}

/** Reminds the client about waiting requests: one portal message listing them, and the reminder date on each. */
export async function remindFileRequests(ids: string[]): Promise<{ ok: true; count: number } | Fail> {
  const a = await admin(); if (!a) return NOPE;
  const list = ids.filter((x) => UUID.test(x));
  if (!list.length) return { ok: false, error: "Pick at least one waiting request." };
  const { data: rows, error } = await a.sb.from("file_requests").select("id, label, company_id, engagement_id").in("id", list).eq("status", "open");
  if (error) return { ok: false, error: friendly(error.message) };
  if (!rows?.length) return { ok: false, error: "Only waiting requests can be reminded." };
  const byCo = new Map<string, typeof rows>();
  for (const r of rows) byCo.set(r.company_id as string, [...(byCo.get(r.company_id as string) ?? []), r]);
  const now = new Date().toISOString();
  for (const [companyId, rs] of byCo) {
    const body = `Friendly reminder: we're still waiting on ${rs.length === 1 ? "this" : "these"}:\n${rs.map((r) => `• ${r.label}`).join("\n")}\nYou can upload ${rs.length === 1 ? "it" : "them"} from your To-Do.`;
    const { error: me } = await a.sb.from("portal_messages").insert({ company_id: companyId, engagement_id: (rs[0].engagement_id as string) ?? null, sender: "selah",
      author_id: a.user.id, author_name: a.name, body, admin_read_at: now });
    if (me) return { ok: false, error: friendly(me.message) };
  }
  const { error: ue } = await a.sb.from("file_requests").update({ reminded_at: now }).in("id", rows.map((r) => r.id as string));
  if (ue) return { ok: false, error: friendly(ue.message) };
  for (const r of rows) if (r.engagement_id) revalidatePath(`/engagements/${r.engagement_id}`);
  for (const c of byCo.keys()) revalidatePath(`/companies/${c}`);
  return { ok: true, count: rows.length };
}

/** Shares a file with the client (or makes it internal again). */
export async function setFileShared(fileId: string, shared: boolean): Promise<Ok | Fail> {
  const a = await admin(); if (!a) return NOPE;
  const { data } = await a.sb.from("files").select("engagement_id, company_id").eq("id", fileId).maybeSingle();
  if (!data) return { ok: false, error: "That file could not be found." };
  if (shared && !data.company_id) return { ok: false, error: "Link the file to a company before sharing it." };
  const { error } = await a.sb.from("files").update({ visibility: shared ? "Shared With Client" : "Internal" }).eq("id", fileId);
  if (error) return { ok: false, error: friendly(error.message) };
  if (data.engagement_id) revalidatePath(`/engagements/${data.engagement_id}`);
  if (data.company_id) revalidatePath(`/companies/${data.company_id}`);
  return { ok: true };
}

/** Signed link for one file (10 minutes). */
export async function fileLink(fileId: string): Promise<{ ok: true; url: string } | Fail> {
  const a = await admin(); if (!a) return NOPE;
  const { data: f } = await a.sb.from("files").select("storage_path").eq("id", fileId).maybeSingle();
  if (!f?.storage_path) return { ok: false, error: "That file could not be found." };
  const { data } = await a.sb.storage.from("company-files").createSignedUrl(f.storage_path, 600);
  return data?.signedUrl ? { ok: true, url: data.signedUrl } : { ok: false, error: "Could not open the file." };
}

/* ---------- Portal access ---------- */

// A throwaway client so the sign-in link isn't tied to Nathan's own browser session (works on the client's device).
const detached = () => createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, {
  auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false, flowType: "implicit" },
});

/** Turns on Portal Access for a contact and emails them a sign-in link. Only ever runs when Nathan clicks Invite. */
export async function inviteToPortal(contactId: string): Promise<Ok | Fail> {
  const a = await admin(); if (!a) return NOPE;
  const { data: c } = await a.sb.from("contacts").select("id, email, company_id, first_name").eq("id", contactId).maybeSingle();
  if (!c) return { ok: false, error: "That contact could not be found." };
  const email = String(c.email ?? "").trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { ok: false, error: "Add an email address to this contact first." };
  if (!c.company_id) return { ok: false, error: "Link this contact to a company first." };
  const { error: e1 } = await a.sb.from("contacts").update({ portal_access: true }).eq("id", contactId);
  if (e1) return { ok: false, error: friendly(e1.message) };
  await getCompanyInfo();
  const { error } = await detached().auth.signInWithOtp({ email, options: { emailRedirectTo: `${appUrl()}/auth/callback?next=/portal`, shouldCreateUser: true } });
  revalidatePath(`/contacts/${contactId}`); revalidatePath(`/companies/${c.company_id}`);
  if (error) {
    const wait = /seconds|rate|too many|security purposes/i.test(error.message);
    return { ok: false, error: wait ? "Portal Access is on, but a link was just sent. Wait a minute, then use Send A New Link." : `Portal Access is on, but the email didn't send: ${error.message}` };
  }
  return { ok: true, message: `Sign-in link sent to ${email}.` };
}

/** Turns Portal Access off. They can't see the portal anymore, even if they're signed in. */
export async function removePortalAccess(contactId: string): Promise<Ok | Fail> {
  const a = await admin(); if (!a) return NOPE;
  const { data, error } = await a.sb.from("contacts").update({ portal_access: false }).eq("id", contactId).select("company_id").maybeSingle();
  if (error) return { ok: false, error: friendly(error.message) };
  revalidatePath(`/contacts/${contactId}`);
  if (data?.company_id) revalidatePath(`/companies/${data.company_id}`);
  return { ok: true };
}
