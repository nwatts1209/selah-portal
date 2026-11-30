import { NextResponse, type NextRequest } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { openMailbox, type Graph } from "@/lib/microsoft";
import { requireAdmin } from "@/lib/microsoftAuth";
import { cleanEmails, mergeMessages, splitEvents, type CommItem, type CommsResponse, type GEvent, type GMessage, type LoggedRef } from "@/lib/comms";

export const maxDuration = 60;

const MSG_SELECT = "id,subject,bodyPreview,from,toRecipients,ccRecipients,receivedDateTime,sentDateTime,hasAttachments,webLink,isDraft,conversationId";
const EVT_SELECT = "id,subject,start,end,location,attendees,organizer,webLink,isOnlineMeeting,bodyPreview,isCancelled";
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
  const ids = items.map((i) => i.id);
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
  for (const it of items) it.logged = byOutlook.get(it.id) ?? [];
  const counts = new Map<string, { engagementId: string; engagementName: string; count: number }>();
  for (const r of rows) {
    if (companyId && r.company_id !== companyId) continue;
    const c = counts.get(r.engagement_id) ?? { engagementId: r.engagement_id, engagementName: r.engagements?.name ?? "Engagement", count: 0 };
    c.count++; counts.set(r.engagement_id, c);
  }
  return [...counts.values()].sort((a, b) => b.count - a.count);
}

/** GET ?emails=a@x.com,b@y.com&companyId=&contactId= → emails and calendar meetings with those people, live from Outlook. */
export async function GET(req: NextRequest) {
  const admin = await requireAdmin();
  if (!admin) return NextResponse.json({ error: "Not signed in." }, { status: 401 });
  const p = req.nextUrl.searchParams;
  const emails = cleanEmails((p.get("emails") ?? "").split(","));
  const companyId = p.get("companyId") || null, contactId = p.get("contactId") || null;
  let mb;
  try { mb = await openMailbox(admin.sb, admin.user.id); }
  catch (e) { return NextResponse.json(empty({ connected: true, mailGranted: true, error: (e as Error).message })); }
  if (mb.state === "not-connected") return NextResponse.json(empty({}));
  if (mb.state === "no-permission") return NextResponse.json(empty({ connected: true, mailbox: mb.mailbox }));
  if (!emails.length) {
    const loggedByEngagement = await withLogged(admin.sb, [], companyId, contactId);
    return NextResponse.json(empty({ connected: true, mailGranted: true, mailbox: mb.mailbox, loggedByEngagement }));
  }
  try {
    const mine = new Set(emails);
    const [mail, events] = await Promise.all([Promise.all(emails.map((a) => searchMail(mb.g, a))), calendar(mb.g)]);
    const { past, upcoming } = splitEvents(events, mine);
    const items = [...mergeMessages(mail, mb.mailbox), ...past].sort((a, b) => b.at.localeCompare(a.at));
    const loggedByEngagement = await withLogged(admin.sb, [...items, ...upcoming], companyId, contactId);
    return NextResponse.json({ connected: true, mailGranted: true, mailbox: mb.mailbox, items, upcoming, loggedByEngagement } satisfies CommsResponse);
  } catch (e) {
    if (status(e) === 403 || status(e) === 401) return NextResponse.json(empty({ connected: true, mailbox: mb.mailbox }));
    return NextResponse.json(empty({ connected: true, mailGranted: true, mailbox: mb.mailbox, error: (e as Error).message || "Outlook didn't answer. Try again in a minute." }));
  }
}
