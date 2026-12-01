"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Icon } from "@/components/ui/Icon";
import { useToast } from "@/components/ui/Toast";
import { fmtDateTime } from "@/lib/types";

export type OutlookStatus = { configured: boolean; account_email: string | null; account_name: string | null; last_sync_at: string | null; last_result: string | null; mail_granted?: boolean; send_granted?: boolean } | null;
export type SyncLogRow = { id: number; at: string; direction: string; action: string; detail: string | null };

const ACT: Record<string, string> = { Created: "p-done", Updated: "p-info", Deleted: "p-mute", "Marked Former": "p-mute", "Needs Review": "p-att", Error: "p-bad" };

/** Settings → Outlook Contacts: connect, sync now, disconnect, recent activity. */
export function OutlookCard({ status, configured, log }: { status: OutlookStatus; configured: boolean; log: SyncLogRow[] }) {
  const router = useRouter(); const toast = useToast();
  const [busy, setBusy] = useState("");
  const [confirmOff, setConfirmOff] = useState(false);

  useEffect(() => { // result of the Microsoft sign-in round trip
    const q = new URLSearchParams(window.location.search);
    if (q.get("ms") === "connected") toast(`Outlook Connected · ${q.get("result") ?? ""}`);
    else if (q.get("ms") === "error") toast(q.get("why") ?? "Could not connect to Outlook.", true);
    else if (q.get("ms") === "missing-config") toast("Microsoft app details are missing in Vercel.", true);
    if (q.get("ms")) window.history.replaceState(null, "", window.location.pathname + "#integrations");
  }, [toast]);

  async function sync() {
    setBusy("sync");
    const r = await fetch("/api/microsoft/sync", { method: "POST" }).then((x) => x.json()).catch(() => ({ ok: false, error: "Network error." }));
    setBusy("");
    if (!r.ok) return toast(r.error ?? "Sync failed.", true);
    toast(`Synced · ${r.result.message}`); router.refresh();
  }
  async function disconnect() {
    setBusy("off");
    const r = await fetch("/api/microsoft/disconnect", { method: "POST" }).then((x) => x.json()).catch(() => ({ ok: false }));
    setBusy(""); setConfirmOff(false);
    if (!r.ok) return toast(r.error ?? "Could not disconnect.", true);
    toast("Outlook Disconnected"); router.refresh();
  }

  return (
    <section className="card size-xl" id="integrations" style={{ "--c": "var(--sl-blue-soft)" } as React.CSSProperties}>
      <div className="c-h"><span className="dot" /><h3>Outlook Contacts</h3>
        <span className="meta">{status ? "Connected" : "Not Connected"}</span>
        {status ? (
          <>
            <button className="btn sm primary" onClick={sync} disabled={!!busy}><Icon name="refresh" />{busy === "sync" ? "Syncing…" : "Sync Now"}</button>
            <a className="btn sm" href="/api/microsoft/connect">Reconnect</a>
            {confirmOff
              ? <button className="btn sm" style={{ color: "var(--sl-red)" }} onClick={disconnect} disabled={!!busy}>{busy === "off" ? "…" : "Yes, Disconnect"}</button>
              : <button className="btn sm" onClick={() => setConfirmOff(true)}>Disconnect</button>}
          </>
        ) : configured ? <a className="btn sm primary shimmer" href="/api/microsoft/connect"><Icon name="plus" />Connect Outlook</a> : null}
      </div>
      <div className="ol-body">
        {!configured && <p className="note">The Microsoft app details aren&apos;t set up in Vercel yet (Client ID, Tenant ID, Client Secret).</p>}
        {configured && !status && (
          <p className="note">Connect your Microsoft 365 account to keep your Outlook Contacts and the CRM in two-way sync. Matched by email, so nothing doubles up.
            Edits on either side carry over, matched by email. Deleting in Outlook marks the CRM contact Former. Roles, Reports To and internal notes stay in the CRM only. Example data is never sent.</p>
        )}
        {status && (
          <div className="ol-facts">
            <div><span>Account</span><b title={status.account_email ?? ""}>{status.account_name ?? status.account_email ?? "Microsoft 365"}</b></div>
            <div><span>Outlook Contacts</span><b>All (Main Contacts)</b></div>
            <div><span>Last Sync</span><b>{status.last_sync_at ? fmtDateTime(status.last_sync_at) : "Not Yet"}</b></div>
            <div className="wide"><span>Last Result</span><b className={status.last_result?.startsWith("Error") ? "bad" : ""} title={status.last_result ?? ""}>{status.last_result ?? "—"}</b></div>
          </div>
        )}
        {status && status.mail_granted && !status.send_granted && (
          <p className="note ol-perm"><Icon name="bolt" size={14} /> To email documents, signing links and lead alerts from your address, click <a href="/api/microsoft/connect">Reconnect</a> and allow the portal to <b>send email as you</b>.</p>
        )}
        {status && !status.mail_granted && (
          <p className="note ol-perm"><Icon name="bolt" size={14} /> To show emails and meetings under Recent Communications, click <a href="/api/microsoft/connect">Reconnect</a> and allow the portal to read your Outlook email and calendar. Contact sync keeps working either way.</p>
        )}
        {status && <p className="note">Syncs automatically every 10 minutes, right after a contact changes in the portal or in Outlook, and when you open the portal. Use Sync Now any time. Everything in your Outlook Contacts comes into the portal, and contacts you add here show up in Outlook (labeled <b>Selah CRM</b>).</p>}
        {log.length > 0 && (
          <div className="ol-log">
            <div className="ol-log-h">Recent Activity</div>
            {log.map((l) => (
              <div key={l.id} className="ol-row">
                <span className={`pill ${ACT[l.action] ?? "p-mute"}`}>{l.action}</span>
                <span className="ell grow" title={l.detail ?? ""}>{l.detail}</span>
                <span className="mono dim">{l.direction}</span>
                <span className="mono dim">{fmtDateTime(l.at)}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
