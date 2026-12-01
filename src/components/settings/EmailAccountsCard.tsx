"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Icon } from "@/components/ui/Icon";
import { Help } from "@/components/ui/Help";
import { ActionMenu, type ActionItem } from "@/components/ui/ActionMenu";
import { useToast } from "@/components/ui/Toast";
import { fmtDateTime } from "@/lib/types";
import { term } from "@/lib/terms";
import { accountColor, agoText, disconnectRule, initialsOf } from "@/lib/emailAccounts";

/** One connected account as the browser sees it (tokens never leave the server; only what they allow). */
export type EmailAccountView = {
  id: string; email: string | null; name: string | null; displayName: string | null; color: string | null;
  contactsSync: boolean; commsEnabled: boolean; lastSyncAt: string | null; lastResult: string | null;
  mailGranted: boolean; calendarGranted: boolean; sendGranted: boolean;
};
export type SyncLogRow = { id: number; at: string; direction: string; action: string; detail: string | null };

const ACT: Record<string, string> = { Created: "p-done", Updated: "p-info", Deleted: "p-mute", "Marked Former": "p-mute", "Needs Review": "p-att", Error: "p-bad" };
const post = (url: string, body?: unknown) => fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : undefined })
  .then((x) => x.json()).catch(() => ({ ok: false, error: "Network error." }));

/** Settings → Integrations: every connected Microsoft account. One (★) keeps contacts in sync; all of them feed Recent Communications. */
export function EmailAccountsCard({ accounts, configured, log }: { accounts: EmailAccountView[]; configured: boolean; log: SyncLogRow[] }) {
  const router = useRouter(); const toast = useToast();
  const [busy, setBusy] = useState("");
  const [confirm, setConfirm] = useState<{ id: string; kind: "off" | "contacts" } | null>(null);
  const ct = term("contact"), comm = term("communication");
  const rules = accounts.map((a) => ({ id: a.id, account_email: a.email, contacts_sync: a.contactsSync }));
  const main = accounts.find((a) => a.contactsSync) ?? null;

  useEffect(() => { // result of the Microsoft sign-in round trip
    const q = new URLSearchParams(window.location.search);
    if (q.get("ms") === "connected") toast(`Connected · ${q.get("result") ?? ""}`);
    else if (q.get("ms") === "error") toast(q.get("why") ?? "Could not connect to Microsoft.", true);
    else if (q.get("ms") === "missing-config") toast("Microsoft app details are missing in Vercel.", true);
    if (q.get("ms")) window.history.replaceState(null, "", `${window.location.pathname}?s=integrations`);
  }, [toast]);

  async function sync() {
    setBusy("sync");
    const r = await post("/api/microsoft/sync");
    setBusy("");
    if (!r.ok) return toast(r.error ?? "Sync failed.", true);
    toast(`Synced · ${r.result.message}`); router.refresh();
  }
  async function act(a: EmailAccountView, action: "pause" | "resume" | "contacts") {
    setBusy(`${action}-${a.id}`); setConfirm(null);
    const r = await post("/api/microsoft/account", { account: a.id, action });
    setBusy("");
    if (!r.ok) { toast(r.error ?? "That didn't work.", true); return router.refresh(); }
    toast(action === "contacts" ? `${ct.plural} Now Sync With ${a.email ?? "This Account"}` : action === "pause" ? "Email Paused" : "Email Resumed");
    router.refresh();
  }
  async function disconnect(a: EmailAccountView) {
    setBusy(`off-${a.id}`); setConfirm(null);
    const r = await post(`/api/microsoft/disconnect?account=${encodeURIComponent(a.id)}`);
    setBusy("");
    if (!r.ok) return toast(r.error ?? "Could not disconnect.", true);
    toast("Disconnected"); router.refresh();
  }

  const menu = (a: EmailAccountView): ActionItem[] => {
    const rule = disconnectRule(rules, a.id);
    return [
      ...(a.contactsSync ? [{ label: busy === "sync" ? "Syncing…" : "Sync Now", icon: <Icon name="refresh" size={15} />, onSelect: sync, disabled: !!busy }]
        : [{ label: `Use For ${ct.plural}`, icon: "★", onSelect: () => setConfirm({ id: a.id, kind: "contacts" }), disabled: !!busy }]),
      { label: a.commsEnabled ? "Pause Email" : "Resume Email", icon: a.commsEnabled ? "⏸" : "▶", onSelect: () => act(a, a.commsEnabled ? "pause" : "resume"), disabled: !!busy },
      { label: "Reconnect", icon: "↻", onSelect: () => { window.location.href = `/api/microsoft/connect?account=${encodeURIComponent(a.id)}`; } },
      { label: "Disconnect", icon: "✕", danger: true, disabled: !rule.ok || !!busy, title: rule.ok ? undefined : rule.error, onSelect: () => setConfirm({ id: a.id, kind: "off" }) },
    ];
  };

  return (
    <section className="card size-xl" id="integrations" style={{ "--c": "var(--sl-blue-soft)" } as React.CSSProperties}>
      <div className="c-h">
        <span className="dot" /><h3 className="fit">Email Accounts</h3>
        <Help label="About Email Accounts">Every account feeds Recent {comm.plural}. The ★ account also keeps your {ct.inSentencePlural} in two-way sync with Outlook and sends documents and signing links. The portal reads email and calendar; it never deletes them.</Help>
        <span className="c-spacer" /><span className="meta">{accounts.length ? `${accounts.length} Connected` : "Not Connected"}</span>
        {configured && <a className={`btn sm primary${accounts.length ? "" : " shimmer"}`} href="/api/microsoft/connect?mode=add"><Icon name="plus" />Add Account</a>}
      </div>
      <div className="ea-body">
        {!configured && <p className="note">The Microsoft app details aren&apos;t set up in Vercel yet (Client ID, Tenant ID, Client Secret).</p>}
        {configured && !accounts.length && <p className="note">No email accounts yet.</p>}
        {accounts.map((a, i) => {
          const err = a.lastResult?.startsWith("Error") ? a.lastResult.replace(/^Error:\s*/, "") : null;
          const status = !a.commsEnabled && !a.contactsSync ? "Paused" : a.contactsSync ? `Synced ${agoText(a.lastSyncAt)}` : `Checked ${agoText(a.lastSyncAt)}`;
          const c = confirm?.id === a.id ? confirm : null;
          return (
            <div key={a.id} className={`ea-acct${a.contactsSync ? " main" : ""}`}>
              <span className="ea-tile" style={{ "--ea-c": accountColor(i, a.color) } as React.CSSProperties} aria-hidden="true">{initialsOf(a.displayName ?? a.name, a.email)}</span>
              <div className="ea-main">
                <b className="ell" title={a.email ?? ""}>{a.email ?? a.displayName ?? a.name ?? "Microsoft Account"}</b>
                <small className={`ell${err ? " bad" : ""}`} title={err ?? (a.lastSyncAt ? fmtDateTime(a.lastSyncAt) : undefined)}>{err ? `Problem: ${err}` : status}</small>
                <div className="ea-pills">
                  {a.contactsSync && <span className="pill p-gold" title={`This account keeps your ${ct.inSentencePlural} in sync`}>★ {ct.plural}</span>}
                  {!a.mailGranted ? <span className="pill p-att" title="Reconnect and allow email and calendar access">No Email</span>
                    : <span className={`pill ${a.commsEnabled ? "p-done" : "p-mute"}`} title={a.commsEnabled ? `Feeding Recent ${comm.plural}` : "Not read while paused"}>{a.commsEnabled ? "Email On" : "Paused"}</span>}
                  {a.calendarGranted ? <span className="pill p-info">Calendar</span> : <span className="pill p-att" title="Reconnect and allow calendar access">No Calendar</span>}
                  {a.contactsSync && a.mailGranted && !a.sendGranted && <span className="pill p-att" title="Reconnect and allow sending to email documents, signing links and lead alerts from this address">No Sending</span>}
                </div>
              </div>
              <ActionMenu label={`Options For ${a.email ?? "This Account"}`} items={menu(a)} />
              {c && (
                <div className="ea-confirm" role="alertdialog" aria-label="Confirm">
                  <span className="grow">
                    {c.kind === "off" ? <>Disconnect <b>{a.email}</b>? Nothing is deleted.</>
                      : <>Sync {ct.inSentencePlural} with <b>{a.email}</b> instead of <b>{main?.email ?? "the current account"}</b>? Nothing is deleted.</>}
                  </span>
                  {c.kind === "off"
                    ? <button className="btn sm danger" onClick={() => disconnect(a)} disabled={!!busy}>{busy === `off-${a.id}` ? "…" : "Yes, Disconnect"}</button>
                    : <button className="btn sm primary" onClick={() => act(a, "contacts")} disabled={!!busy}>{busy === `contacts-${a.id}` ? "Switching…" : `Use For ${ct.plural}`}</button>}
                  <button className="btn sm" onClick={() => setConfirm(null)}>Cancel</button>
                </div>
              )}
            </div>
          );
        })}
        <div className="ea-foot">
          <span className="note">Microsoft 365 And Outlook.com</span>
          <Help label="About Account Types">Any Microsoft 365 work account or personal Outlook.com account. {ct.plural} sync every 10 minutes and right after a change on either side. Google (Gmail) accounts would need a separate connection.</Help>
          {log.length > 0 && (
            <details className="ea-log">
              <summary>Sync Activity</summary>
              {log.map((l) => (
                <div key={l.id} className="ol-row">
                  <span className={`pill ${ACT[l.action] ?? "p-mute"}`}>{l.action}</span>
                  <span className="ell grow" title={l.detail ?? ""}>{l.detail}</span>
                  <span className="mono dim">{l.direction}</span>
                  <span className="mono dim">{fmtDateTime(l.at)}</span>
                </div>
              ))}
            </details>
          )}
        </div>
      </div>
    </section>
  );
}
