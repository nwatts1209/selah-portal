"use client";
import { Fragment, useCallback, useEffect, useMemo, useState } from "react";
import { RearrangeButton } from "@/components/ui/Tiles";
import { KpiTile } from "@/components/ui/KpiTile";
import { KpiGroup, type DetailRow } from "@/components/ui/DetailsPanel";
import { Tiles } from "@/components/ui/Tiles";
import { Drawer } from "@/components/ui/Drawer";
import { Picker, type PickerOption } from "@/components/ui/Picker";
import { Icon } from "@/components/ui/Icon";
import { Help } from "@/components/ui/Help";
import { useToast } from "@/components/ui/Toast";
import { AttachmentCard, CommsAttachments, acctQ, type Attachment } from "@/components/crm/CommsAttachments";
import { DeleteConfirm } from "@/components/ui/DeleteConfirm";
import { term, withArticle } from "@/lib/terms";
import type { Folder } from "@/lib/types";
import {
  FILTERS, daysAgoText, emailFrameDoc, groupItems, itemKey, matchesFilter, matchesSearch, textToHtml, within,
  type CommItem, type CommsAccount, type CommsResponse, type Filter, type Person,
} from "@/lib/comms";
import { newPeopleAt, withInfo, type AttachmentRow, type DirectoryEntry, type WithInfo } from "@/lib/commsMatch";
import { domainOf } from "@/lib/emailAccounts";

export type CommsEngagement = { id: string; name: string; stage?: string | null; number?: string | null; status?: string | null; start_date?: string | null };
type FullMessage = CommItem & { bodyHtml: string; bodyType: "html" | "text"; attachments: Attachment[] };

const PAGE = 25;
const fmtDay = (iso: string) => new Date(iso).toLocaleDateString("en-US", { month: "short", day: "2-digit" });
const fmtWhen = (iso: string) => new Date(iso).toLocaleString("en-US", { weekday: "short", month: "short", day: "2-digit", year: "numeric", hour: "numeric", minute: "2-digit" });
const fmtTime = (iso: string) => new Date(iso).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
const minutes = (i: CommItem) => (i.end ? Math.round((new Date(i.end).getTime() - new Date(i.at).getTime()) / 60000) : null);
const personText = (p: Person | null | undefined) => (p ? (p.name && p.name !== p.email ? `${p.name} <${p.email}>` : p.email) : "");
const KIND_LABEL = { sent: "Sent", received: "Received", meeting: "Meeting" } as const;
const KIND_PILL = { sent: "p-gold", received: "p-info", meeting: "p-vio" } as const;
const KIND_ICON = { sent: "↗", received: "↙", meeting: "▦" } as const;
/** Short account label: its domain, or the full address when two accounts share a domain. */
function accountLabels(accounts: CommsAccount[]): Map<string, string> {
  const doms = accounts.map((a) => domainOf(a.email));
  return new Map(accounts.map((a, i) => [a.id, doms.filter((d) => d === doms[i]).length > 1 ? a.email ?? doms[i] : doms[i] || "Account"]));
}
const inAccount = (i: CommItem, id: string) => i.accountId === id || (i.seenIn ?? []).some((s) => s.accountId === id);
const accountIds = (i: CommItem) => (i.seenIn?.length ? i.seenIn.map((s) => s.accountId) : [i.accountId ?? ""]).filter(Boolean);

/**
 * One line: who it was with and which of your accounts. "Marcus Reyes ↔ You (selahimpact.com)".
 * Company contacts are highlighted on the company page. Cut off with "…"; the hover helper lists everyone with their address.
 */
function WithLine({ w }: { w: WithInfo }) {
  const max = 2, shown = w.people.slice(0, max), more = w.people.length - shown.length;
  const you = w.accounts.length ? `You (${w.accounts.join(", ")})` : "You";
  const title = [w.people.map((p) => `${p.name}${p.email && p.email !== p.name ? ` <${p.email}>` : ""}`).join(", "), you].filter(Boolean).join(" ↔ ");
  return (
    <span className="cm-who cm-with ell" title={title}>
      {w.people.length ? <>{shown.map((p, k) => <Fragment key={p.email || k}>{k ? ", " : ""}{p.companyContact ? <b className="cm-hit">{p.name}</b> : p.name}</Fragment>)}{more > 0 ? ` +${more}` : ""} ↔ {you}</> : `Only ${you}`}
    </span>
  );
}

/**
 * Recent Communications (contact and company pages): emails and Outlook meetings with these people, live from Outlook.
 * Preview in a drawer, save attachments to Files, and log emails/meetings to an engagement.
 */
export function CommunicationsPanel({ emails, domains = NONE, directory = NO_PEOPLE, highlightCompany = false, onAddContact, companyId, contactId, engagements, folders, who }: {
  emails: string[]; companyId: string | null; contactId?: string | null; engagements: CommsEngagement[]; folders: Folder[];
  /** Company domains (normalized) to search by too, e.g. ["payneplumbingco.net"]. Your own domains are skipped by the server. */
  domains?: string[];
  /** Portal contacts, to show their names and spot people who aren't contacts yet. */
  directory?: DirectoryEntry[];
  /** Highlight this company's contacts in the "with" line (company page). */
  highlightCompany?: boolean;
  /** Offered for people at the company's domains who aren't contacts yet. */
  onAddContact?: (p: { name: string; email: string }) => void;
  /** "this person" / "anyone at this company" — used in empty-state wording. */
  who: string;
}) {
  const toast = useToast();
  const [data, setData] = useState<CommsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState("");
  const [filter, setFilter] = useState<Filter>("All");
  const [acct, setAcct] = useState<string>("All");
  const [q, setQ] = useState("");
  const [shown, setShown] = useState(PAGE);
  const [open, setOpen] = useState<CommItem | null>(null);
  const [editing, setEditing] = useState(false);
  const [updatedAt, setUpdatedAt] = useState<Date | null>(null);
  const [view, setView] = useState<"comms" | "attachments">("comms");
  const [refreshN, setRefreshN] = useState(0);
  const eng = term("engagement"), comm = term("communication"), mt = term("meeting"), ct = term("contact");
  const key = emails.join(","), domKey = domains.join(",");

  const load = useCallback(async (quiet = false) => {
    if (!quiet) setLoading(true);
    setFailed("");
    try {
      const qs = new URLSearchParams({ emails: key, ...(domKey ? { domains: domKey } : {}), ...(companyId ? { companyId } : {}), ...(contactId ? { contactId } : {}) });
      const r = await fetch(`/api/microsoft/comms?${qs}`);
      if (!r.ok) throw new Error(r.status === 401 ? "Your session ended. Refresh the page and sign in again." : "Couldn't reach Outlook right now.");
      const j = (await r.json()) as CommsResponse;
      setData(j); setUpdatedAt(new Date());
      setOpen((o) => (o ? [...j.items, ...j.upcoming].find((x) => itemKey(x) === itemKey(o)) ?? o : o));
    } catch (e) { setFailed((e as Error).message); }
    setLoading(false);
  }, [key, domKey, companyId, contactId]);
  useEffect(() => { load(); }, [load]);

  const accounts = useMemo(() => data?.accounts ?? [], [data]);
  const multi = accounts.length > 1;
  const labels = useMemo(() => accountLabels(accounts), [accounts]);
  const acctOn = multi && acct !== "All" && accounts.some((a) => a.id === acct && !a.paused) ? acct : "All";
  const items = useMemo(() => (data?.items ?? []).filter((i) => acctOn === "All" || inAccount(i, acctOn)), [data, acctOn]);
  const rows = useMemo(() => items.filter((i) => matchesFilter(i, filter) && matchesSearch(i, q)), [items, filter, q]);
  const mailboxes = useMemo(() => accounts.map((a) => a.email), [accounts]);
  const withOf = useCallback((i: CommItem) => withInfo(i, {
    mailboxes, directory, companyId: highlightCompany ? companyId : null, accounts: accountIds(i).map((id) => labels.get(id) ?? "").filter(Boolean),
  }), [mailboxes, directory, highlightCompany, companyId, labels]);
  const counts = Object.fromEntries(FILTERS.map((f) => [f, items.filter((i) => matchesFilter(i, f)).length])) as Record<Filter, number>;

  if (loading && !data) return <CommsSkeleton />;
  if (failed && !data) return <div className="empty-state cm-state"><b>{failed}</b><button className="btn sm" onClick={() => load()}><Icon name="refresh" />Try Again</button></div>;
  if (!data?.connected) return (
    <div className="empty-state cm-state">
      <Icon name="globe" size={26} />
      <b>Connect Outlook to see emails and meetings here</b>
      <span>Your Outlook emails and calendar meetings with {who} will show here, live. Nothing is copied until you log it to {withA(eng.inSentence)}.</span>
      <a className="btn primary shimmer" href="/api/microsoft/connect?mode=add"><Icon name="plus" />Connect Outlook</a>
    </div>
  );
  if (!data.mailGranted) return (
    <div className="empty-state cm-state">
      <Icon name="eye" size={26} />
      <b>Allow the portal to read your Outlook email and calendar</b>
      <span>Outlook is connected for {ct.inSentence} sync only. Click Reconnect and approve the new permissions to see emails and meetings with {who} here. Contact sync keeps working the same.</span>
      <a className="btn primary shimmer" href={`/api/microsoft/connect${accounts[0] ? `?account=${encodeURIComponent(accounts[0].id)}` : ""}`}><Icon name="refresh" />Reconnect</a>
    </div>
  );
  if (!emails.length && !domains.length) return <div className="empty-state cm-state"><b>No email address yet</b><span>Add an email address to {who} to see their emails and meetings here.</span></div>;

  // KPIs
  const last = items[0];
  const mail90 = items.filter((i) => i.kind === "email" && within(i.at, 90));
  const meet90 = items.filter((i) => i.kind === "meeting" && within(i.at, 90));
  const upcomingRows = data.upcoming.filter((u) => acctOn === "All" || inAccount(u, acctOn));
  const next = upcomingRows[0];
  const troubled = accounts.filter((a) => !a.ok && !a.paused);
  const loggedCount = data.loggedByEngagement.reduce((a, x) => a + x.count, 0);
  const skipped = data.skippedDomains ?? [];
  const commRow = (i: CommItem): DetailRow => {
    const who = i.kind === "meeting" ? i.location ?? "" : i.direction === "sent" ? (i.to[0]?.name || i.to[0]?.email || "") : (i.from?.name || i.from?.email || "");
    return { id: itemKey(i), title: i.subject || "(No Subject)", sub: [who, `${fmtDay(i.at)}, ${fmtTime(i.at)}`].filter(Boolean).join(" · "), initials: i.kind === "meeting" ? "◷" : i.direction === "sent" ? "↗" : "↙",
      pill: i.logged.length ? { text: "Logged", tone: "lime" } : i.kind === "email" ? { text: i.direction === "sent" ? "Sent" : "Received", tone: i.direction === "sent" ? "blue" : "muted" } : undefined,
      group: i.kind === "email" ? (i.direction === "sent" ? "Sent" : "Received") : undefined, onClick: () => setOpen(i) };
  };
  /** Open the email an attachment came from: the list's copy when it's there (it knows what's logged). */
  const viewEmail = (r: AttachmentRow) => {
    const all = data.items;
    const hit = all.find((x) => itemKey(x) === r.itemKey) ?? all.find((x) => (x.seenIn ?? []).some((s) => s.accountId === r.accountId && s.itemId === r.msgId));
    setOpen(hit ?? { id: r.msgId, kind: "email", direction: "received", subject: r.subject, preview: "", at: r.at, from: r.from, to: [], cc: [], hasAttachments: true, webLink: null, logged: [], accountId: r.accountId, accountEmail: r.accountEmail });
  };
  const lastSub = last ? `${last.kind === "meeting" ? "Meeting" : last.direction === "sent" ? "You emailed" : "They emailed"} · ${fmtDay(last.at)}` : "Nothing in Outlook yet";

  const list = (
    <div className="cm-body">
      <div className="cm-bar">
        <div className="chips cm-chips" role="group" aria-label="Filter">
          {FILTERS.map((f) => <button key={f} className={`cm-chip ${f === filter ? "on" : ""}`} aria-pressed={f === filter} onClick={() => { setFilter(f); setShown(PAGE); }}>{f}<span>{counts[f]}</span></button>)}
        </div>
        <input className="inp cm-search" type="search" placeholder="Search Subject Or Text…" aria-label={`Search ${comm.plural}`} value={q} onChange={(e) => { setQ(e.target.value); setShown(PAGE); }} />
      </div>
      {multi && (
        <div className="cm-accts" role="group" aria-label="Filter By Account">
          {[{ id: "All", label: "All Accounts", email: null as string | null }, ...accounts.filter((a) => !a.paused).map((a) => ({ id: a.id, label: labels.get(a.id) ?? "Account", email: a.email }))].map((a) => (
            <button key={a.id} className={`cm-chip ${acctOn === a.id ? "on" : ""}`} aria-pressed={acctOn === a.id} title={a.email ?? undefined} onClick={() => { setAcct(a.id); setShown(PAGE); }}>{a.label}</button>
          ))}
        </div>
      )}
      {troubled.length > 0 && (
        <div className="cm-recon">
          {troubled.map((a) => (
            <span key={a.id} className="ell" title={a.error ?? undefined}>
              {a.needsReconnect ? <>{labels.get(a.id) ?? a.email}: <a href={`/api/microsoft/connect?account=${encodeURIComponent(a.id)}`}>Reconnect</a></> : <>Couldn&apos;t reach {labels.get(a.id) ?? a.email}</>}
            </span>
          ))}
        </div>
      )}
      {skipped.length > 0 && (
        <div className="cm-recon">
          <span className="ell" title={skipped.map((d) => d.domain).join(", ")}>Not Searched: {skipped.map((d) => d.domain).join(", ")}</span>
          <Help label="Why Some Domains Aren't Searched">{skipped.some((d) => d.reason === "own") ? "That's your own email domain, so every internal email would match. " : ""}{skipped.some((d) => d.reason === "public") ? "Free email providers (like gmail.com) would match everyone who uses them. " : ""}Emails with this {term("company").inSentence}&apos;s {ct.inSentencePlural} still show.</Help>
        </div>
      )}
      {data.error && <p className="err">{data.error}</p>}
      {rows.length === 0 ? <p className="note">{items.length ? "Nothing matches." : `No emails or meetings with ${who} in the last six months.`}</p> : (
        <div className="cm-list">
          {groupItems(rows.slice(0, shown)).map((g) => (
            <div key={g.group} className="cm-list">
              <div className="cm-grp">{g.group}</div>
              {g.items.map((i) => <ItemRow key={itemKey(i)} i={i} sel={!!open && itemKey(open) === itemKey(i)} onOpen={() => setOpen(i)} w={withOf(i)} />)}
            </div>
          ))}
        </div>
      )}
      {rows.length > shown && <button className="btn sm cm-more" onClick={() => setShown((s) => s + PAGE)}>Show Older</button>}
      {rows.length <= shown && data.truncated && <p className="note">Showing the newest {items.length}.</p>}
    </div>
  );
  const upcoming = (
    <div className="cm-list">
      {upcomingRows.length ? upcomingRows.slice(0, 8).map((u) => (
        <button key={itemKey(u)} className="cm-item cm-up" onClick={() => setOpen(u)}>
          <span className="cm-ico meeting" aria-hidden="true">▦</span>
          <span className="cm-it"><b className="ell" title={u.subject}>{u.subject}</b><span className="cm-who ell">{fmtWhen(u.at)}</span><span className="cm-prev ell">{[u.location, minutes(u) ? `${minutes(u)} Min` : null].filter(Boolean).join(" · ")}</span></span>
        </button>
      )) : <p className="note">Nothing on your calendar with {who} in the next 90 days.</p>}
      <p className="note">From your Outlook calendar: any event {who} is invited to.</p>
    </div>
  );
  const logged = (
    <div className="cm-list">
      {data.loggedByEngagement.length ? data.loggedByEngagement.map((l) => (
        <a key={l.engagementId} className="cm-row" href={`/engagements/${l.engagementId}?tab=activity`}><span className="ell" title={l.engagementName}>{l.engagementName}</span><b>{l.count}</b></a>
      )) : <p className="note">Nothing logged yet. Open an email or meeting and use Log To {eng.singular}.</p>}
      <p className="note">Logged emails and meetings stay on the {eng.inSentence} even if they&apos;re deleted from Outlook later.</p>
    </div>
  );

  return (
    <div className="cm">
      <KpiGroup>
        <KpiTile title="Last Contact" value={last ? daysAgoText(last.at) : "None"} sub={lastSub} back={`The most recent email or meeting with ${who} in your Outlook.`} />
        <KpiTile title="Emails (90 Days)" value={mail90.length} color="var(--sl-blue-soft)" sub={`${mail90.filter((i) => i.direction === "received").length} received · ${mail90.filter((i) => i.direction === "sent").length} sent`} back={`Emails to or from ${who} in the last 90 days (up to 50 per address).`}
          details={() => ({ rows: mail90.map(commRow), groups: ["Received", "Sent"], empty: "No emails in the last 90 days." })} />
        <KpiTile title={`${mt.plural} (90 Days)`} value={meet90.length} color="var(--sl-violet)" sub={next ? `Next: ${fmtDay(next.at)}, ${fmtTime(next.at)}` : "Nothing scheduled"} back={`Outlook calendar ${mt.inSentencePlural} with ${who} in the last 90 days.`}
          details={() => ({ rows: meet90.map(commRow), empty: `No ${mt.inSentencePlural} in the last 90 days.` })} />
        <KpiTile title={`Logged To ${eng.plural}`} value={loggedCount} color="var(--sl-lime)" sub={`Kept on the ${eng.inSentence}`} back={`Emails and ${mt.inSentencePlural} saved to ${eng.inSentencePlural}. They stay even if deleted from Outlook.`}
          details={() => ({ rows: data.loggedByEngagement.map((x) => ({ id: x.engagementId, title: x.engagementName, value: String(x.count), sub: `${x.count} saved`, href: `/engagements/${x.engagementId}?tab=activity` })), empty: `Nothing logged to ${withArticle(eng.inSentence)} yet.` })} />
      </KpiGroup>
      <div className="cm-tools">
        <div className="segbtns cm-seg" role="group" aria-label="Show">
          {([["comms", "Emails & Meetings"], ["attachments", "Attachments"]] as const).map(([k, l]) => <button key={k} type="button" className={view === k ? "on" : ""} aria-pressed={view === k} onClick={() => setView(k)}>{l}</button>)}
        </div>
        <span className="cm-sync"><b aria-hidden="true" />Live From Outlook{updatedAt ? ` · Updated ${fmtTime(updatedAt.toISOString())}` : ""}</span>
        <button className="btn sm" onClick={() => { load(true); setRefreshN((n) => n + 1); }} disabled={loading}><Icon name="refresh" />{loading ? "Refreshing…" : "Refresh"}</button>
        {!editing && view === "comms" && <RearrangeButton onClick={() => setEditing(true)} />}
      </div>
      {view === "comms" ? <Tiles pageKey="communications" editing={editing} setEditing={setEditing} tiles={[
        { id: "list", title: `Recent ${comm.plural}`, w: 16, body: list },
        { id: "upcoming", title: "Upcoming", w: 8, color: "var(--sl-violet)", meta: "Calendar", body: upcoming },
        { id: "logged", title: `Logged To ${eng.plural}`, w: 8, color: "var(--sl-lime)", body: logged },
      ]} /> : <CommsAttachments emails={key} domains={domKey} refresh={refreshN} labels={labels} multi={multi} companyId={companyId} folders={folders} toast={toast} onViewEmail={viewEmail} />}
      {open && <CommDrawer key={itemKey(open)} item={open} w={withOf(open)} newPeople={onAddContact ? newPeopleAt(withOf(open).people, data.searchedDomains ?? domains) : []} onAddContact={onAddContact}
        companyId={companyId} contactId={contactId ?? null} engagements={engagements} folders={folders}
        onClose={() => setOpen(null)} onChanged={() => load(true)} toast={toast} />}
    </div>
  );
}

const NONE: string[] = [], NO_PEOPLE: DirectoryEntry[] = [];
const withA = (w: string) => (/^[aeiou]/i.test(w) ? `an ${w}` : `a ${w}`);

function ItemRow({ i, sel, onOpen, w }: { i: CommItem; sel: boolean; onOpen: () => void; w: WithInfo }) {
  return (
    <button className={`cm-item ${sel ? "sel" : ""}`} onClick={onOpen}>
      <span className={`cm-ico ${i.direction}`} aria-label={KIND_LABEL[i.direction]} title={KIND_LABEL[i.direction]}>{KIND_ICON[i.direction]}</span>
      <span className="cm-it">
        <b className="ell" title={i.subject}>{i.subject}</b>
        <WithLine w={w} />
        {i.preview && <span className="cm-prev ell">{i.preview}</span>}
      </span>
      <span className="cm-ir">
        <span>{fmtDay(i.at)}</span>
        {i.hasAttachments && <span title="Has Attachments"><Icon name="doc" size={13} /></span>}
        {i.logged.length > 0 && <span className="pill p-done" title={`Logged to ${i.logged.map((l) => l.engagementName).join(", ")}`}>Logged</span>}
        {!i.logged.length && i.kind === "meeting" && minutes(i) ? <span>{minutes(i)} Min</span> : null}
      </span>
    </button>
  );
}

function CommsSkeleton() {
  return (
    <div className="cm" aria-busy="true" aria-label="Loading">
      <div className="kpis">{[0, 1, 2, 3].map((k) => <div key={k} className="kpi cm-skel" style={{ height: 118 }} />)}</div>
      <div className="card"><div className="cm-list">{[0, 1, 2, 3, 4].map((k) => <div key={k} className="cm-skel" style={{ height: 64 }} />)}</div><p className="note">Reading Outlook…</p></div>
    </div>
  );
}

/* ---------- the preview drawer ---------- */
function CommDrawer({ item, w, newPeople, onAddContact, companyId, contactId, engagements, folders, onClose, onChanged, toast }: {
  item: CommItem; w: WithInfo; newPeople: { name: string; email: string }[]; onAddContact?: (p: { name: string; email: string }) => void;
  companyId: string | null; contactId: string | null; engagements: CommsEngagement[]; folders: Folder[];
  onClose: () => void; onChanged: () => void; toast: (t: string, bad?: boolean) => void;
}) {
  const isMeeting = item.kind === "meeting";
  const [msg, setMsg] = useState<FullMessage | null>(null);
  const [err, setErr] = useState("");
  const [engId, setEngId] = useState<string | null>(null);
  const [keepText, setKeepText] = useState(true);
  const [saveAtts, setSaveAtts] = useState(true);
  const [busy, setBusy] = useState("");
  const [showLog, setShowLog] = useState(false);
  const eng = term("engagement"), mt = term("meeting"), fl = term("file"), ct = term("contact");
  const close = useCallback(() => onClose(), [onClose]);

  const accountQ = acctQ(item);
  useEffect(() => {
    if (isMeeting) return;
    let cancel = false;
    fetch(`/api/microsoft/message?id=${encodeURIComponent(item.id)}${accountQ}`).then((r) => r.json()).then((j) => {
      if (cancel) return;
      if (!j.ok) setErr(j.error ?? "Couldn't open this email."); else setMsg(j.message);
    }).catch(() => !cancel && setErr("Couldn't reach Outlook right now."));
    return () => { cancel = true; };
  }, [item.id, accountQ, isMeeting]);

  const loggedIds = new Set(item.logged.map((l) => l.engagementId));
  const engOptions: PickerOption[] = engagements.filter((e) => !loggedIds.has(e.id)).map((e) => ({ value: e.id, label: e.name, sub: e.stage ?? undefined }));
  const atts = msg?.attachments ?? [];

  async function logIt() {
    if (!engId) return toast(`Pick ${withA(eng.inSentence)} first.`, true);
    setBusy("log");
    const r = await fetch("/api/microsoft/log", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({
      kind: item.kind, outlookId: item.id, account: item.accountId ?? null, engagementId: engId, contactId, keepText, saveAttachments: !isMeeting && saveAtts && atts.length > 0, createMeeting: keepText,
    }) }).then((x) => x.json()).catch(() => ({ ok: false, error: "Network error." }));
    setBusy("");
    if (!r.ok) return toast(r.error ?? "Couldn't log it.", true);
    (r.warnings ?? []).forEach((w: string) => toast(w, true));
    toast(`Logged To ${r.engagementName}`); setEngId(null); setShowLog(false); onChanged();
  }
  const [unlogging, setUnlogging] = useState<{ id: string; name: string } | null>(null);
  const unlog = (id: string) => fetch(`/api/microsoft/log?id=${encodeURIComponent(id)}`, { method: "DELETE" }).then((x) => x.json() as Promise<{ ok: boolean; error?: string }>).catch(() => ({ ok: false, error: "Network error." }));

  const pill = <span className={`pill ${KIND_PILL[item.direction]}`}>{KIND_LABEL[item.direction]}</span>;
  const m = msg ?? item;
  const footer = (
    <div className="cm-foot">
      {item.logged.map((l) => (
        <div key={l.id} className="cm-logbox ok">
          <b>✓ Logged to {l.engagementName}</b>
          <span className="note">{isMeeting ? (l.meetingId ? `Also a ${mt.singular} record under ${mt.plural} & Transcripts.` : "Kept on the engagement.") : `A copy is kept on the ${eng.inSentence}.`}</span>
          <div className="cm-acts">
            <a className="btn sm" href={`/engagements/${l.engagementId}?tab=activity`}>Open {eng.singular}</a>
            <button className="btn sm" onClick={() => setUnlogging({ id: l.id, name: l.engagementName })} disabled={!!busy}>{`Remove From ${eng.singular}`}</button>
          </div>
        </div>
      ))}
      {item.logged.length > 0 && !showLog && engOptions.length > 0 && <button className="linkbtn" style={{ alignSelf: "flex-start" }} onClick={() => setShowLog(true)}>Also Log To Another {eng.singular}</button>}
      {(item.logged.length === 0 || showLog) && (
        <div className="cm-logbox">
          <label className="fl" htmlFor={`eng-${item.id}`}>Log To {eng.singular}</label>
          {engOptions.length ? <Picker id={`eng-${item.id}`} value={engId} options={engOptions} onChange={setEngId} allowEmpty={false} placeholder={`Search ${eng.plural}…`} />
            : <p className="note">No {eng.inSentencePlural} for this {term("company").inSentence} yet{item.logged.length ? " (or it's logged to all of them)" : ""}.</p>}
          <div className="cm-opts">
            <label><input type="checkbox" checked={keepText} onChange={(e) => setKeepText(e.target.checked)} /> {isMeeting ? `Create a ${mt.singular} record` : "Keep a copy of the text"}</label>
            {!isMeeting && atts.length > 0 && <label><input type="checkbox" checked={saveAtts} onChange={(e) => setSaveAtts(e.target.checked)} /> Also save attachments to {fl.plural}</label>}
          </div>
          <button className="btn primary sm" style={{ alignSelf: "flex-start" }} onClick={logIt} disabled={!!busy || !engOptions.length}>{busy === "log" ? "Logging…" : "Log It"}</button>
        </div>
      )}
      <div className="cm-acts">
        {item.webLink && <a className="btn sm" href={item.webLink} target="_blank" rel="noreferrer">Open In Outlook ↗</a>}
        {item.webLink && !isMeeting && <a className="btn sm" href={item.webLink} target="_blank" rel="noreferrer">Reply In Outlook ↗</a>}
      </div>
    </div>
  );

  return (
    <Drawer title={item.subject} onClose={close} headerExtra={pill} footer={footer}>
      <div className="cm-withbar"><WithLine w={w} /></div>
      {newPeople.length > 0 && onAddContact && (
        <div className="cm-newppl" role="group" aria-label={`Not ${ct.plural} Yet`}>
          {newPeople.map((p) => (
            <span key={p.email} className="cm-newp">
              <span className="ell" title={`${p.name} <${p.email}>`}>{p.name}</span>
              <button type="button" className="linkbtn" onClick={() => onAddContact(p)}><Icon name="plus" size={13} />Add As {ct.singular}</button>
            </span>
          ))}
        </div>
      )}
      <div className="cm-meta">
        {isMeeting ? <>
          <span>When</span><b>{fmtWhen(item.at)}{minutes(item) ? ` · ${minutes(item)} Min` : ""}</b>
          <span>Where</span><b>{item.location || "Not Set"}</b>
          <span>Who</span><b>{[item.from, ...item.to].filter(Boolean).map((p) => p!.name || p!.email).join(", ") || "Just You"}</b>
        </> : <>
          <span>From</span><b>{personText(m.from) || "Unknown"}</b>
          <span>To</span><b>{m.to.map(personText).join(", ") || "—"}</b>
          {m.cc.length > 0 && <><span>Cc</span><b>{m.cc.map(personText).join(", ")}</b></>}
          <span>Date</span><b>{fmtWhen(item.at)}</b>
        </>}
      </div>
      {isMeeting ? (
        <div className="cm-text">
          {item.preview ? <p>{item.preview}</p> : <p className="note">No agenda or notes in the invite.</p>}
          <p className="note">Logging it with &quot;Create a {mt.singular} record&quot; adds it to the {eng.inSentence}&apos;s {mt.plural} &amp; Transcripts, where you can add notes and the transcript.</p>
        </div>
      ) : err ? <p className="err">{err}</p> : !msg ? <div className="cm-skel" style={{ height: 220 }} aria-label="Loading email" /> : (
        <>
          <EmailFrame html={msg.bodyType === "text" ? textToHtml(msg.bodyHtml) : msg.bodyHtml} title={msg.subject} />
          {atts.length > 0 && <div className="cm-atts">{atts.map((a) => <AttachmentCard key={a.id} msgId={msg.id} accountId={item.accountId ?? null} a={a} companyId={companyId} folders={folders} toast={toast} />)}</div>}
        </>
      )}
      {unlogging && <DeleteConfirm table="logged_communications" id={unlogging.id} name={`Copy On ${unlogging.name}`} verb="Remove"
        note={`It stays in Outlook. Only the copy kept on the ${eng.inSentence}${isMeeting ? ` (and its ${mt.inSentence} record)` : ""} is removed.`}
        onConfirm={() => unlog(unlogging.id)} onClose={() => setUnlogging(null)}
        onDeleted={() => { toast(`Removed From ${unlogging.name}`); setUnlogging(null); onChanged(); }} />}
    </Drawer>
  );
}

/** Email HTML in a sandboxed frame: no scripts, no access to the app; links open in a new tab. */
export function EmailFrame({ html, title }: { html: string; title: string }) {
  return <div className="paper cm-paper"><iframe title={title} sandbox="allow-popups allow-popups-to-escape-sandbox" srcDoc={emailFrameDoc(html)} referrerPolicy="no-referrer" /></div>;
}
