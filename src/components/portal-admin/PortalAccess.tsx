"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Modal } from "@/components/ui/Modal";
import { Help } from "@/components/ui/Help";
import { Icon } from "@/components/ui/Icon";
import { useToast } from "@/components/ui/Toast";
import { inviteToPortal, removePortalAccess } from "@/lib/portalAdminActions";
import { company } from "@/lib/company";
import { term } from "@/lib/terms";
import "./portal-admin.css";

type Who = { id: string; name: string; email: string | null; company_id: string | null; portal_access: boolean };

/** Invite / Remove dialogs for Portal Access. Nothing is ever sent without Nathan pressing the button. */
export function usePortalAccess(c: Who, isExample = false) {
  const [dlg, setDlg] = useState<"invite" | "remove" | null>(null);
  const [busy, setBusy] = useState(false);
  const router = useRouter(); const toast = useToast();
  const why = !c.email ? "Add an email address first." : !c.company_id ? `Link a ${term("company").inSentence} first.` : "";
  async function invite() {
    setBusy(true);
    const r = await inviteToPortal(c.id);
    setBusy(false);
    router.refresh();
    if (!r.ok) return toast(r.error, true);
    toast(r.message ?? "Sign-in link sent."); setDlg(null);
  }
  async function remove() {
    setBusy(true);
    const r = await removePortalAccess(c.id);
    setBusy(false);
    if (!r.ok) return toast(r.error, true);
    toast("Portal Access Removed"); router.refresh(); setDlg(null);
  }
  const items = c.portal_access
    ? [{ label: "Send A New Sign-In Link", icon: <Icon name="mail" />, onSelect: () => setDlg("invite"), disabled: !!why, title: why || undefined },
       { label: "Remove Portal Access", icon: <Icon name="hide" />, danger: true, onSelect: () => setDlg("remove") }]
    : [{ label: "Invite To Portal", icon: <Icon name="mail" />, onSelect: () => setDlg("invite"), disabled: !!why, title: why || undefined }];
  const dialog = dlg === "invite" ? (
    <Modal title={c.portal_access ? "Send A New Sign-In Link?" : `Invite ${c.name} To The Portal?`} onClose={() => setDlg(null)} footer={<>
      <button type="button" className="btn" onClick={() => setDlg(null)}>Cancel</button>
      <button type="button" className="btn primary" onClick={invite} disabled={busy}><Icon name="mail" />{busy ? "Sending…" : "Send Sign-In Link"}</button></>}>
      <p style={{ margin: 0 }}>Emails a one-time sign-in link to <b>{c.email}</b>. They&apos;ll see only their own {term("company").inSentence}&apos;s portal at <span className="mono">{company().portalHost}</span>.</p>
      {isExample && <p className="ql-warn" role="note"><Icon name="bolt" size={15} />This is example data. Only send if the email is real.</p>}
    </Modal>
  ) : dlg === "remove" ? (
    <Modal title="Remove Portal Access?" tone="danger" onClose={() => setDlg(null)} footer={<>
      <button type="button" className="btn" onClick={() => setDlg(null)}>Cancel</button>
      <button type="button" className="btn danger solid" onClick={remove} disabled={busy}><Icon name="hide" />{busy ? "Removing…" : "Remove Access"}</button></>}>
      <p style={{ margin: 0 }}>{c.name} won&apos;t be able to see the portal anymore. Nothing they sent or answered is deleted.</p>
    </Modal>
  ) : null;
  return { items, dialog, open: setDlg, why };
}

/** Body of the contact's "Client Portal" tile. */
export function PortalAccessTile({ c, isExample }: { c: Who; isExample?: boolean }) {
  const { dialog, open, why } = usePortalAccess(c, isExample);
  return (
    <div className="cs-box">
      <div className="krow"><span>Access <Help label="About Portal Access">They sign in with their email at {company().portalHost}. No password needed.</Help></span>
        {c.portal_access ? <span className="pill p-done">Active</span> : <span className="pill p-mute">No Login</span>}</div>
      {c.portal_access
        ? <div className="ql-acts" style={{ justifyContent: "flex-start" }}><button type="button" className="btn sm" onClick={() => open("invite")} disabled={!!why}><Icon name="mail" />Send A New Link</button>
            <button type="button" className="btn sm ghost danger" onClick={() => open("remove")}>Remove Access</button></div>
        : <button type="button" className="btn sm primary" style={{ alignSelf: "flex-start" }} onClick={() => open("invite")} disabled={!!why} title={why || undefined}><Icon name="mail" />Invite To Portal</button>}
      {why && <span className="note">{why}</span>}
      {dialog}
    </div>
  );
}
