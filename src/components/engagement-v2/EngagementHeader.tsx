"use client";
import "./engagement-v2.css";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CompanyLogo } from "@/components/crm/CompanyLogo";
import { DeletedPill } from "@/components/crm/CompanyName";
import { ActionMenu } from "@/components/ui/ActionMenu";
import { Help } from "@/components/ui/Help";
import { Icon } from "@/components/ui/Icon";
import { Modal } from "@/components/ui/Modal";
import { PageHeader } from "@/components/ui/PageHeader";
import { useToast } from "@/components/ui/Toast";
import { saveRecord } from "@/lib/actions";
import { isDeleted } from "@/lib/companies";
import { sendPortalMessage } from "@/lib/portalAdminActions";
import { term } from "@/lib/terms";
import { STAGES, fullName, type Company, type Contact, type Engagement, type EngagementType } from "@/lib/types";
import type { Health } from "@/lib/engagementV2";

export type TabDef = { key: string; label: string; count?: number };

type Props = {
  e: Engagement; c: Company; logoUrl?: string; type?: EngagementType; services: string[]; primary: Contact | null; owner: string;
  health: Health; tabs: TabDef[]; tab: string;
  onAddFinding: () => void; onEdit: () => void; onMessage: () => void;
};

/** Engagement header (logo, name, company, service pills, health, people) + the tab strip. */
export function EngagementHeader(p: Props) {
  const { e, c } = p;
  const [stagePick, setStagePick] = useState(false);
  const [busy, setBusy] = useState(false);
  const router = useRouter(); const toast = useToast();
  const eng = term("engagement"), ct = term("contact"), doc = term("document"), co = term("company");
  async function setStage(s: string) {
    setBusy(true);
    const r = await saveRecord("engagements", e.id, { stage: s, ...(s === "Closed" && !e.closed_date ? { closed_date: new Date().toISOString().slice(0, 10) } : {}) } as Record<string, unknown>);
    setBusy(false);
    if (!r.ok) return toast(r.error, true);
    toast(`Moved To ${s}`); setStagePick(false); router.refresh();
  }
  const copy = () => navigator.clipboard?.writeText(location.href.split("?")[0]).then(() => toast("Link Copied"), () => toast("Couldn't copy the link", true));

  return (
    <>
      <PageHeader crumb={<div className="crumb"><Link href="/engagements">{eng.plural}</Link><span>/</span><Link href={`/companies/${c.id}?tab=engagements`} className="ell" title={c.name}>{c.name}</Link></div>} />
      <div className="ev-head">
        <div className="ev-co">
          <CompanyLogo company={c} url={p.logoUrl} big />
          <div style={{ minWidth: 0 }}>
            <h1>{e.name}{e.number && <span className="ev-num" title={`${eng.singular} Number`}>{e.number}</span>}</h1>
            <div className="ev-sub">
              <Link className="co" href={`/companies/${c.id}`}>{c.name}</Link>{isDeleted(c) && <DeletedPill />}
              {(p.services.length ? p.services : p.type ? [p.type.name] : []).map((s) => <span key={s} className="pill p-gold" title={s}>{s}</span>)}
              <span className={`pill ${p.health.pill}`} title={p.health.label}>● {p.health.label}</span>
              <Help label={`Why ${p.health.label}`}>{p.health.reasons.join(" ")}</Help>
              {e.status && !/active/i.test(e.status) && <span className="pill p-mute">{e.status}</span>}
              {e.is_example && <span className="pill p-mute">Example Data</span>}
            </div>
            <div className="ev-who">
              <span>Owner <b>{p.owner || "—"}</b></span>
              <span>Primary {ct.singular} {p.primary ? <Link href={`/contacts/${p.primary.id}`}><b>{fullName(p.primary)}</b>{p.primary.job_title ? ` · ${p.primary.job_title}` : ""}</Link> : <button type="button" className="linkbtn" onClick={p.onEdit}>Choose One</button>}</span>
              <span>Stage <b>{e.stage}</b></span>
            </div>
          </div>
        </div>
        <div className="ev-btns">
          <button type="button" className="btn" onClick={p.onMessage}><Icon name="mail" />Message Client</button>
          <button type="button" className="btn primary shimmer" onClick={p.onAddFinding}><Icon name="plus" />Add {term("finding").singular}</button>
          <ActionMenu label={`${eng.singular} Options`} items={[
            { label: `Edit ${eng.singular}`, icon: <Icon name="edit" />, onSelect: p.onEdit },
            { label: "Change Stage", icon: <Icon name="layers" />, onSelect: () => setStagePick(true) },
            { label: `New ${doc.singular}`, icon: <Icon name="doc" />, onSelect: () => router.push(`/documents/new?company=${c.id}&engagement=${e.id}`) },
            { label: `Open ${co.singular}`, icon: <Icon name="building" />, onSelect: () => router.push(`/companies/${c.id}`) },
            { label: `All ${term("message").plural}`, icon: <Icon name="users" />, onSelect: () => router.push(`/companies/${c.id}?tab=messages`) },
            { label: "Copy Link", icon: <Icon name="copy" />, onSelect: copy },
          ]} />
        </div>
      </div>
      <nav className="ev-tabs" role="tablist" aria-label={`${eng.singular} Sections`}>
        {p.tabs.map((t) => <Link key={t.key} href={`/engagements/${e.id}?tab=${t.key}`} scroll={false} role="tab" aria-selected={p.tab === t.key} className={`ev-tab ${p.tab === t.key ? "on" : ""}`}>
          {t.label}{t.count !== undefined && <small>{t.count}</small>}</Link>)}
      </nav>
      {stagePick && <Modal title="Change Stage" onClose={() => setStagePick(false)}>
        <div className="se-choice">{STAGES.map((s) => <button key={s} type="button" className={`se-opt ${s === e.stage ? "on" : ""}`} aria-pressed={s === e.stage} disabled={busy}
          onClick={() => (s === e.stage ? setStagePick(false) : setStage(s))}><b>{s}</b></button>)}</div>
      </Modal>}
    </>
  );
}

/** Message Client: writes into the client's portal Messages, tagged to this engagement. */
export function MessageClient({ e, c, primary, onClose }: { e: Engagement; c: Company; primary: Contact | null; onClose: () => void }) {
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);
  const router = useRouter(); const toast = useToast();
  const who = primary ? primary.first_name : c.name;
  async function send() {
    if (!body.trim()) return;
    setBusy(true);
    const r = await sendPortalMessage(c.id, body, e.id);
    setBusy(false);
    if (!r.ok) return toast(r.error, true);
    toast("Sent"); onClose(); router.refresh();
  }
  return (
    <Modal title="Message Client" onClose={onClose} initialFocus="#mc-body" footer={<>
      <Link className="btn" href={`/companies/${c.id}?tab=messages`}>Open Thread</Link>
      <button type="button" className="btn primary" disabled={!body.trim() || busy} onClick={send}><Icon name="mail" />{busy ? "Sending…" : "Send"}</button>
    </>}>
      <div className="field-row full">
        <label className="fl" htmlFor="mc-body">To {who}{primary && !primary.portal_access ? " (Not Invited To The Portal Yet)" : ""}</label>
        <textarea id="mc-body" className="inp" rows={5} maxLength={5000} value={body} onChange={(ev) => setBody(ev.target.value)} placeholder={`Write to ${who}…`}
          onKeyDown={(ev) => { if (ev.key === "Enter" && (ev.metaKey || ev.ctrlKey)) { ev.preventDefault(); send(); } }} />
      </div>
    </Modal>
  );
}
