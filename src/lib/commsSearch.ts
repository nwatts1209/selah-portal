import "server-only";
import type { Graph } from "@/lib/microsoft";
import type { GEvent, GMessage } from "@/lib/comms";
import { atDomain, domainKql, notCoveredBy } from "@/lib/commsMatch";

/* ------------------------------------------------------------------ *
 * Outlook searches shared by Recent Communications and its Attachments view.
 * ------------------------------------------------------------------ */
export const MSG_SELECT = "id,subject,bodyPreview,from,toRecipients,ccRecipients,receivedDateTime,sentDateTime,hasAttachments,webLink,isDraft,conversationId,internetMessageId";
const EVT_SELECT = "id,subject,start,end,location,attendees,organizer,webLink,isOnlineMeeting,bodyPreview,isCancelled,iCalUId";
/** Most addresses searched one by one per account (domain searches cover the rest). */
export const MAX_ADDRESS_SEARCHES = 30;
/** Newest emails kept per domain search. */
const DOMAIN_TOP = 100;

const statusOf = (e: unknown) => (e as { status?: number })?.status;
const authError = (e: unknown) => statusOf(e) === 401 || statusOf(e) === 403;

export async function searchAddress(g: Graph, address: string): Promise<GMessage[]> {
  const q = encodeURIComponent(`"participants:${address}"`);
  const r = await g.req<{ value: GMessage[] }>("GET", `/me/messages?$search=${q}&$top=50&$select=${MSG_SELECT}`, undefined, { ConsistencyLevel: "eventual" });
  return r.value ?? [];
}

/**
 * Emails with anyone at a domain. Graph KQL "participants:domain" matches From/To/Cc/Bcc addresses at that domain;
 * results are double-checked so a loose word match (e.g. the domain in the subject) never sneaks in.
 */
export async function searchDomain(g: Graph, domain: string): Promise<GMessage[]> {
  const q = encodeURIComponent(domainKql(domain));
  const r = await g.req<{ value: GMessage[] }>("GET", `/me/messages?$search=${q}&$top=${DOMAIN_TOP}&$select=${MSG_SELECT}`, undefined, { ConsistencyLevel: "eventual" });
  return (r.value ?? []).filter((m) => [m.from, ...(m.toRecipients ?? []), ...(m.ccRecipients ?? [])].some((a) => atDomain(a?.emailAddress?.address, [domain])));
}

/**
 * Every email search for one account: each domain, plus contact addresses the domains don't cover.
 * If a domain search fails (other than a permission problem) or finds nothing, that domain's contact addresses are searched one by one instead.
 */
export async function findMail(g: Graph, emails: string[], domains: string[]): Promise<GMessage[][]> {
  const byDomain = await Promise.all(domains.map(async (d) => {
    try { return { d, list: await searchDomain(g, d), ok: true }; }
    catch (e) { if (authError(e)) throw e; return { d, list: [] as GMessage[], ok: false }; }
  }));
  const covered = byDomain.filter((x) => x.ok && x.list.length).map((x) => x.d);
  const addresses = notCoveredBy(emails, covered).slice(0, MAX_ADDRESS_SEARCHES);
  const byAddress = await Promise.all(addresses.map((a) => searchAddress(g, a)));
  return [...byDomain.map((x) => x.list), ...byAddress];
}

/** Calendar from 180 days ago to 90 days ahead (times in UTC; the browser shows local time). */
export async function calendar(g: Graph): Promise<GEvent[]> {
  const start = new Date(Date.now() - 180 * 86400000).toISOString(), end = new Date(Date.now() + 90 * 86400000).toISOString();
  let next: string | undefined = `/me/calendarView?startDateTime=${start}&endDateTime=${end}&$top=250&$select=${EVT_SELECT}`;
  const out: GEvent[] = [];
  for (let page = 0; next && page < 4; page++) {
    const r: { value: GEvent[]; "@odata.nextLink"?: string } = await g.req("GET", next, undefined, { Prefer: 'outlook.timezone="UTC"' });
    out.push(...(r.value ?? [])); next = r["@odata.nextLink"];
  }
  return out;
}
