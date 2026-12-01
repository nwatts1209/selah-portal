import { NextResponse, type NextRequest } from "next/server";
import { Graph, freshTokens, listAccounts, tokensAllowMail, unseal } from "@/lib/microsoft";
import { requireAdmin } from "@/lib/microsoftAuth";
import { cleanEmails, messageToItem, type GMessage } from "@/lib/comms";
import {
  attachmentKind, capAttachments, domainsToSearch, keepAttachment, mapLimit,
  type AttachmentRow, type AttachmentsResponse, type GAttachmentMeta,
} from "@/lib/commsMatch";
import { findMail } from "@/lib/commsSearch";

export const maxDuration = 60;

/** Emails with attachments looked into (newest first), and how many Outlook calls run at once. */
const MAX_MESSAGES = 150;
const CONCURRENCY = 6;
const status = (e: unknown) => (e as { status?: number })?.status;
const enc = encodeURIComponent;

type Account = NonNullable<AttachmentsResponse["accounts"]>[number];

/**
 * GET ?emails=&domains= → every real attachment (not inline pictures or signature logos) on the emails Recent Communications matches,
 * across every connected account that isn't paused. Newest first, up to 200. One account failing never hides the others.
 */
export async function GET(req: NextRequest) {
  const admin = await requireAdmin();
  if (!admin) return NextResponse.json({ error: "Not signed in." }, { status: 401 });
  const p = req.nextUrl.searchParams;
  const emails = cleanEmails((p.get("emails") ?? "").split(","), 200);
  const all = await listAccounts(admin.sb, admin.user.id);
  const none: AttachmentsResponse = { connected: false, mailGranted: false, attachments: [] };
  if (!all.length) return NextResponse.json(none);
  const mailboxes = all.map((a) => a.account_email).filter(Boolean) as string[];
  const { search: domains, skipped: skippedDomains } = domainsToSearch((p.get("domains") ?? "").split(","), mailboxes);
  const active = all.filter((a) => a.comms_enabled);
  const paused: Account[] = all.filter((a) => !a.comms_enabled).map((a) => ({ id: a.id, email: a.account_email, ok: false, paused: true }));
  const granted = active.filter((a) => tokensAllowMail(unseal(a.token_enc)));
  if (active.length && !granted.length) {
    return NextResponse.json({ ...none, connected: true, skippedDomains, accounts: [...active.map((a) => ({ id: a.id, email: a.account_email, ok: false, needsReconnect: true })), ...paused] } satisfies AttachmentsResponse);
  }
  if ((!emails.length && !domains.length) || !granted.length) {
    return NextResponse.json({ connected: true, mailGranted: true, attachments: [], skippedDomains, accounts: [...active.map((a) => ({ id: a.id, email: a.account_email, ok: true })), ...paused] } satisfies AttachmentsResponse);
  }

  // 1. Each account's matching emails that have attachments.
  const found = await Promise.all(active.map(async (a) => {
    const base: Account = { id: a.id, email: a.account_email, ok: false };
    if (!tokensAllowMail(unseal(a.token_enc))) return { account: { ...base, needsReconnect: true, error: "Email access isn't allowed yet." }, g: null, msgs: [] as GMessage[] };
    try {
      const g = new Graph((await freshTokens(admin.sb, a)).access_token);
      const lists = await findMail(g, emails, domains);
      const seen = new Set<string>();
      const msgs = lists.flat().filter((m) => m.hasAttachments && !m.isDraft && (seen.has(m.id) ? false : (seen.add(m.id), true)));
      return { account: { ...base, ok: true }, g, msgs };
    } catch (e) {
      const s = status(e), msg = (e as Error).message || "Outlook didn't answer.";
      const needsReconnect = s === 401 || s === 403 || /expired|reconnect|invalid_grant|AADSTS/i.test(msg);
      return { account: { ...base, needsReconnect, error: needsReconnect ? "This account needs to be reconnected." : msg }, g: null, msgs: [] as GMessage[] };
    }
  }));

  // 2. One copy of each email (the same email in two mailboxes counts once; the first account wins), newest first.
  type Job = { g: Graph; accountId: string; accountEmail: string | null; m: GMessage };
  const byGlobal = new Set<string>(), jobs: Job[] = [];
  for (const r of found) {
    if (!r.g) continue;
    for (const m of r.msgs) {
      const gid = m.internetMessageId?.trim().toLowerCase();
      if (gid && byGlobal.has(gid)) continue;
      if (gid) byGlobal.add(gid);
      jobs.push({ g: r.g, accountId: r.account.id, accountEmail: r.account.email, m });
    }
  }
  const at = (m: GMessage) => m.receivedDateTime ?? m.sentDateTime ?? "";
  jobs.sort((a, b) => at(b.m).localeCompare(at(a.m)));

  // 3. Their attachment lists, a few at a time. A failed email is skipped, not fatal.
  const failedAccounts = new Set<string>();
  const perMsg = await mapLimit(jobs.slice(0, MAX_MESSAGES), CONCURRENCY, async (j): Promise<AttachmentRow[]> => {
    try {
      const r = await j.g.req<{ value: GAttachmentMeta[] }>("GET", `/me/messages/${enc(j.m.id)}/attachments?$select=id,name,contentType,size,isInline`);
      const item = messageToItem(j.m, mailboxes);
      return (r.value ?? []).filter(keepAttachment).map((x) => ({
        id: `${j.accountId}:${j.m.id}:${x.id}`, attId: x.id, msgId: j.m.id, accountId: j.accountId, accountEmail: j.accountEmail,
        name: x.name?.trim() || "Attachment", contentType: x.contentType ?? null, size: Number(x.size ?? 0), kind: attachmentKind(x["@odata.type"]),
        subject: item.subject, from: item.from ?? null, at: item.at, itemKey: `${j.accountId}:${j.m.id}`,
      }));
    } catch { failedAccounts.add(j.accountId); return []; }
  });
  const { rows, truncated } = capAttachments(perMsg.flat());
  const accounts = [...found.map((r) => r.account), ...paused].sort((x, y) => all.findIndex((a) => a.id === x.id) - all.findIndex((a) => a.id === y.id));
  const anyOk = found.some((r) => r.account.ok);
  const error = !anyOk ? found.find((r) => r.account.error && !r.account.needsReconnect)?.account.error
    : failedAccounts.size ? "Some emails' attachments couldn't be read. Refresh to try again." : undefined;
  return NextResponse.json({ connected: true, mailGranted: true, attachments: rows, truncated: truncated || jobs.length > MAX_MESSAGES, skippedDomains, accounts, error } satisfies AttachmentsResponse);
}
