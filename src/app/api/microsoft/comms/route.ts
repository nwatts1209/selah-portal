import { NextResponse, type NextRequest } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { Graph, freshTokens, listAccounts, tokensAllowMail, unseal, type AccountRecord } from "@/lib/microsoft";
import { requireAdmin } from "@/lib/microsoftAuth";
import { cleanEmails, mergeAccounts, mergeMessages, splitEvents, tagAccount, type CommItem, type CommsAccount, type CommsResponse, type GEvent, type GMessage, type LoggedRef } from "@/lib/comms";

export const maxDuration = 60;

const MSG_SELECT = "id,subject,bodyPreview,from,toRecipients,ccRecipients,receivedDateTime,sentDateTime,hasAttachments,webLink,isDraft,conversationId,internetMessageId";
const EVT_SELECT = "id,subject,start,end,location,attendees,organizer,webLink,isOnlineMeeting,bodyPreview,isCancelled,iCalUId";
const empty = (x: Partial<CommsResponse>): CommsResponse => ({ connected: false, mailGranted: false, items: [], upcoming: [], loggedByEngagement: [], ...x });
const status = (e: unknown) => (e as { status?: number })?.status;

async function searchMail(g: Graph, address: string): Promise<GMessage[]> {
  const q = encodeURIComponent(`"participants:${address}"`);
  const r = await g.req<{ value: GMessage[] }>("GET", `/me/messages?$search=${q}&$top=50&$select=${MSG_SELECT}`, undefined, { ConsistencyLevel: "eventual" });
  return r.value ?? [];
}
async function calendar(g: Graph): Promise<GEvent[]> {
  const start = new Date(Date.now() - 180 * 86400000).toISOString(), end = new Date(Date.now() + 90 * 86400000).toISOString();
  // Times come back in UTC; the browser shows them in local time.
  let next: string | undefined = `/me/calendarView?startDateTime=${start}&endDateTime=${end}&$top=250&$select=${EVT_SELECT}`;
  const out: GEvent[] = [];
  for (let page = 0; next && page < 4; page++) {
    const r: { value: GEvent[]; "@odata.nextLink"?: string } = await g.req("GET", next, undefined, { Prefer: 'outlook.timezone="UTC"' });
    out.push(...(r.value ?? [])); next = r["@odata.nextLink"];
  }
  return out;
}

/** Attach "logged to engagement" info, and count what's logged for this company / contact. */
async function withLogged(sb: SupabaseClient, items: CommItem[], companyId: string | null, contactId: string | null) {
  // Every mailbox's own id for each item (the same email can be logged from either account).
  const idsOf = (i: CommItem) => Array.from(new Set([i.id, ...(i.seenIn ?? []).map((s) => s.itemId)]));
  const ids = Array.from(new Set(items.flatMap(idsOf)));
  type Row = { id: string; outlook_id: string; engagement_id: string; meeting_id: string | null; contact_id: string | null; company_id: string | null; engagements: { name: string } | null };
  const sel = "id, outlook_id, engagement_id, meeting_id, contact_id, company_id, engagements(name)";
  const rows: Row[] = [];
  for (let i = 0; i < ids.length; i += 100) {
    const { data } = await sb.from("logged_communications").select(sel).in("outlook_id", ids.slice(i, i + 100));
    rows.push(...((data ?? []) as unknown as Row[]));
  }
  if (companyId) {
    let q = sb.from("logged_communications").select(sel).eq("company_id", companyId);
    if (contactId) q = q.eq("contact_id", contactId);
    const { data } = await q;
    for (const r of (data ?? []) as unknown as Row[]) if (!rows.some((x) => x.id === r.id)) rows.push(r);
  }
  const byOutlook = new Map<string, LoggedRef[]>();
  for (const r of rows) {
    const l = byOutlook.get(r.outlook_id) ?? [];
    l.push({ id: r.id, engagementId: r.engagement_id, engagementName: r.engagements?.name ?? "Engagement", meetingId: r.meeting_id });
    byOutlook.set(r.outlook_id, l);
  }
  for (const it of items) {
    const seen = new Set<string>();
    it.logged = idsOf(it).flatMap((x) => byOutlook.get(x) ?? []).filter((l) => (seen.has(l.id) ? false : (seen.add(l.id), true)));
  }
  const counts = new Map<string, { engagementId: string; engagementName: string; count: number }>();
  for (const r of rows) {
    if (companyId && r.company_id !== companyId) continue;
    const c = counts.get(r.engagement_id) ?? { engagementId: r.engagement_id, engagementName: r.engagements?.name ?? "Engagement", count: 0 };
    c.count++; counts.set(r.engagement_id, c);
  }
  return [...counts.values()].sort((a, b) => b.count - a.count);
}

/** One account's emails and meetings with these people (errors are returned per account, never thrown). */
async function searchAccount(sb: SupabaseClient, a: AccountRecord, emails: string[], mailboxes: string[]):
  Promise<{ account: CommsAccount; items: CommItem[]; upcoming: CommItem[] }> {
  const base: CommsAccount = { id: a.id, email: a.account_email, ok: false };
  if (!tokensAllowMail(unseal(a.token_enc))) return { account: { ...base, needsReconnect: true, error: "Email and calendar access isn't allowed yet." }, items: [], upcoming: [] };
  try {
    const g = new Graph((await freshTokens(sb, a)).access_token);
    const [mail, events] = await Promise.all([Promise.all(emails.map((x) => searchMail(g, x))), calendar(g)]);
    const { past, upcoming } = splitEvents(events, new Set(emails));
    const items = tagAccount([...mergeMessages(mail, mailboxes), ...past], a.id, a.account_email);
    // "Checked N min ago" in Settings for accounts that don't sync contacts.
    if (!a.contacts_sync) await sb.from("integrations").update({ last_sync_at: new Date().toISOString(), last_result: "OK" }).eq("id", a.id);
    return { account: { ...base, ok: true }, items, upcoming: tagAccount(upcoming, a.id, a.account_email) };
  } catch (e) {
    const s = status(e), msg = (e as Error).message || "Outlook didn't answer. Try again in a minute.";
    const needsReconnect = s === 401 || s === 403 || /expired|reconnect|invalid_grant|AADSTS/i.test(msg);
    if (!a.contacts_sync) await sb.from("integrations").update({ last_result: `Error: ${needsReconnect ? "Needs Reconnect" : msg}` }).eq("id", a.id);
    return { account: { ...base, needsReconnect, error: needsReconnect ? "This account needs to be reconnected." : msg }, items: [], upcoming: [] };
  }
}

/**
 * GET ?emails=a@x.com,b@y.com&companyId=&contactId= → emails and calendar meetings with those people, live from every connected
 * account that isn't paused (searched in parallel). The same email seen in two mailboxes shows once.
 */
export async function GET(req: NextRequest) {
  const admin = await requireAdmin();
  if (!admin) return NextResponse.json({ error: "Not signed in." }, { status: 401 });
  const p = req.nextUrl.searchParams;
  const emails = cleanEmails((p.get("emails") ?? "").split(","));
  const companyId = p.get("companyId") || null, contactId = p.get("contactId") || null;
  const all = await listAccounts(admin.sb, admin.user.id);
  if (!all.length) return NextResponse.json(empty({}));
  const mailboxes = all.map((a) => a.account_email).filter(Boolean) as string[];
  const active = all.filter((a) => a.comms_enabled);
  const paused: CommsAccount[] = all.filter((a) => !a.comms_enabled).map((a) => ({ id: a.id, email: a.account_email, ok: false, paused: true }));
  const granted = active.filter((a) => tokensAllowMail(unseal(a.token_enc)));
  const mailbox = all[0].account_email;
  const order = (x: CommsAccount) => all.findIndex((a) => a.id === x.id);
  const listed = (results: CommsAccount[]) => [...results, ...paused].sort((x, y) => order(x) - order(y));
  if (active.length && !granted.length) {
    return NextResponse.json(empty({ connected: true, mailbox, accounts: listed(active.map((a) => ({ id: a.id, email: a.account_email, ok: false, needsReconnect: true }))) }));
  }
  if (!emails.length || !active.length) {
    const loggedByEngagement = await withLogged(admin.sb, [], companyId, contactId);
    return NextResponse.json(empty({ connected: true, mailGranted: true, mailbox, loggedByEngagement, accounts: listed(active.map((a) => ({ id: a.id, email: a.account_email, ok: true }))) }));
  }
  const results = await Promise.all(active.map((a) => searchAccount(admin.sb, a, emails, mailboxes)));
  const items = mergeAccounts(results.map((r) => r.items));
  const upcoming = mergeAccounts(results.map((r) => r.upcoming), true);
  const loggedByEngagement = await withLogged(admin.sb, [...items, ...upcoming], companyId, contactId);
  const anyOk = results.some((r) => r.account.ok);
  const error = anyOk ? undefined : results.find((r) => r.account.error && !r.account.needsReconnect)?.account.error;
  return NextResponse.json({
    connected: true, mailGranted: true, mailbox, items, upcoming, loggedByEngagement, error, accounts: listed(results.map((r) => r.account)),
  } satisfies CommsResponse);
}
