import { NextResponse, type NextRequest } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { Graph, freshTokens, listAccounts, tokensAllowMail, unseal, type AccountRecord } from "@/lib/microsoft";
import { requireAdmin } from "@/lib/microsoftAuth";
import { cleanEmails, mergeAccounts, mergeMessages, splitEvents, tagAccount, type CommItem, type CommsAccount, type CommsResponse, type LoggedRef } from "@/lib/comms";
import { domainsToSearch } from "@/lib/commsMatch";
import { calendar, findMail } from "@/lib/commsSearch";

export const maxDuration = 60;

const empty = (x: Partial<CommsResponse>): CommsResponse => ({ connected: false, mailGranted: false, items: [], upcoming: [], loggedByEngagement: [], ...x });
const status = (e: unknown) => (e as { status?: number })?.status;
/** Newest emails and meetings kept in the list. */
const MAX_ITEMS = 100;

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
async function searchAccount(sb: SupabaseClient, a: AccountRecord, emails: string[], domains: string[], mailboxes: string[]):
  Promise<{ account: CommsAccount; items: CommItem[]; upcoming: CommItem[] }> {
  const base: CommsAccount = { id: a.id, email: a.account_email, ok: false };
  if (!tokensAllowMail(unseal(a.token_enc))) return { account: { ...base, needsReconnect: true, error: "Email and calendar access isn't allowed yet." }, items: [], upcoming: [] };
  try {
    const g = new Graph((await freshTokens(sb, a)).access_token);
    const [mail, events] = await Promise.all([findMail(g, emails, domains), calendar(g)]);
    const { past, upcoming } = splitEvents(events, new Set(emails), Date.now(), domains);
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
 * GET ?emails=a@x.com,b@y.com&domains=x.com&companyId=&contactId= → emails and calendar meetings with those people (and anyone at those
 * company domains), live from every connected account that isn't paused (searched in parallel). The same email seen in two mailboxes
 * shows once. A domain that's one of your own mailboxes' domains (or gmail.com etc.) is never searched: it would match everything.
 */
export async function GET(req: NextRequest) {
  const admin = await requireAdmin();
  if (!admin) return NextResponse.json({ error: "Not signed in." }, { status: 401 });
  const p = req.nextUrl.searchParams;
  const emails = cleanEmails((p.get("emails") ?? "").split(","), 200);
  const companyId = p.get("companyId") || null, contactId = p.get("contactId") || null;
  const all = await listAccounts(admin.sb, admin.user.id);
  if (!all.length) return NextResponse.json(empty({}));
  const mailboxes = all.map((a) => a.account_email).filter(Boolean) as string[];
  const { search: domains, skipped: skippedDomains } = domainsToSearch((p.get("domains") ?? "").split(","), mailboxes);
  const domainInfo = { searchedDomains: domains, skippedDomains };
  const active = all.filter((a) => a.comms_enabled);
  const paused: CommsAccount[] = all.filter((a) => !a.comms_enabled).map((a) => ({ id: a.id, email: a.account_email, ok: false, paused: true }));
  const granted = active.filter((a) => tokensAllowMail(unseal(a.token_enc)));
  const mailbox = all[0].account_email;
  const order = (x: CommsAccount) => all.findIndex((a) => a.id === x.id);
  const listed = (results: CommsAccount[]) => [...results, ...paused].sort((x, y) => order(x) - order(y));
  if (active.length && !granted.length) {
    return NextResponse.json(empty({ connected: true, mailbox, accounts: listed(active.map((a) => ({ id: a.id, email: a.account_email, ok: false, needsReconnect: true }))) }));
  }
  if ((!emails.length && !domains.length) || !active.length) {
    const loggedByEngagement = await withLogged(admin.sb, [], companyId, contactId);
    return NextResponse.json(empty({ connected: true, mailGranted: true, mailbox, loggedByEngagement, ...domainInfo, accounts: listed(active.map((a) => ({ id: a.id, email: a.account_email, ok: true }))) }));
  }
  const results = await Promise.all(active.map((a) => searchAccount(admin.sb, a, emails, domains, mailboxes)));
  const merged = mergeAccounts(results.map((r) => r.items));
  const items = merged.slice(0, MAX_ITEMS);
  const upcoming = mergeAccounts(results.map((r) => r.upcoming), true);
  const loggedByEngagement = await withLogged(admin.sb, [...items, ...upcoming], companyId, contactId);
  const anyOk = results.some((r) => r.account.ok);
  const error = anyOk ? undefined : results.find((r) => r.account.error && !r.account.needsReconnect)?.account.error;
  return NextResponse.json({
    connected: true, mailGranted: true, mailbox, items, upcoming, loggedByEngagement, error, accounts: listed(results.map((r) => r.account)),
    ...domainInfo, truncated: merged.length > MAX_ITEMS,
  } satisfies CommsResponse);
}
