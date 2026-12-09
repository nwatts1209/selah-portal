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
import { IdCard, RecordLayout } from "@/components/ui/RecordLayout";
import { useToast } from "@/components/ui/Toast";
import { saveRecord } from "@/lib/actions";
import { isDeleted } from "@/lib/companies";
import { sendPortalMessage } from "@/lib/portalAdminActions";
import { term } from "@/lib/terms";
import { STAGES, fmtDate, fullName, type Company, type Contact, type Engagement, type EngagementType } from "@/lib/types";
import type { Health } from "@/lib/engagementV2";

export type TabDef = { key: string; label: string; count?: number };

type Props = {
  e: Engagement; c: Company; logoUrl?: string; type?: EngagementType; services: string[]; primary: Contact | null; owner: string;
  health: Health; tabs: TabDef[]; tab: string;
  /** Step reached in your process (for the rail's ring). */
  steps?: { current: number; count: number; name?: string };
  /** Fee line for the rail (e.g. "$6,000"). */
  fee?: string;
  onAddFinding: () => void; onEdit: () => void; onMessage: () => void;
  /** Tab content (main column). */
  children?: React.ReactNode;
};

const HEALTH_C: Record<string, string> = { "p-done": "var(--sl-lime)", "p-att": "var(--sl-amber)", "p-bad": "var(--sl-red)", "p-info": "var(--sl-blue-soft)", "p-mute": "var(--sl-faint)" };
const day = (d: string | null | undefined) => (d ? fmtDate(d) : null);

/**
 * Engagement page frame (DESIGN 2b phase 2, design/mockups/command-center-pages.html): page bar with the main actions,
 * the identity rail on the left (company, services, health, people, dates) and the tab strip + tab content on the right.
 */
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
  const st = p.steps && p.steps.count ? p.steps : null;

  const rail = (
    <IdCard
      avatar={<CompanyLogo company={c} url={p.logoUrl} big />}
      name={<>{e.name}{e.number && <span className="rec-num" title={`${eng.singular} Number`}>{e.number}</span>}</>}
      sub={<><Link href={`/companies/${c.id}`}>{c.name}</Link>{isDeleted(c) && <DeletedPill />}</>}
      pills={<>
        {(p.services.length ? p.services : p.type ? [p.type.name] : []).map((s) => <span key={s} className="pill p-gold" title={s}>{s}</span>)}
        <span className={`pill ${p.health.pill}`} title={p.health.label}>● {p.health.label}</span>
        <Help label={`Why ${p.health.label}`}>{p.health.reasons.join(" ")}</Help>
        {e.status && !/active/i.test(e.status) && <span className="pill p-mute">{e.status}</span>}
        {e.is_example && <span className="pill p-mute">Example Data</span>}
      </>}
      actions={[
        { icon: "mail", label: "Message", onClick: p.onMessage },
        { icon: "plus", label: term("finding").singular, onClick: p.onAddFinding },
        { icon: "upload", label: term("file").plural, href: `/engagements/${e.id}?tab=files` },
        { icon: "edit", label: "Edit", onClick: p.onEdit },
      ]}
      score={st ? { value: (Math.min(st.current, st.count) / st.count) * 100, label: p.health.label, sub: `Step ${Math.min(st.current + 1, st.count)} Of ${st.count}`, color: HEALTH_C[p.health.pill] ?? "var(--sl-yellow)", title: st.name } : undefined}
      facts={[
        { icon: "layers", label: "Stage", value: e.stage },
        { icon: "money", label: "Fee", value: p.fee && p.fee !== "—" ? p.fee : null },
        { icon: "user", label: `Primary ${ct.singular}`, value: p.primary ? fullName(p.primary) : <button type="button" className="linkbtn" onClick={p.onEdit}>Choose One</button>, href: p.primary ? `/contacts/${p.primary.id}` : undefined, title: p.primary?.job_title ?? undefined },
        { icon: "idcard", label: "Owner", value: p.owner || null },
        { icon: "calendar", label: "Start", value: day(e.start_date) },
        { icon: "target", label: "Target End", value: day(e.target_end_date) },
      ]} />
  );

  return (
    <>
      <PageHeader crumb={<div className="crumb"><Link href="/engagements">{eng.plural}</Link><span>/</span><Link href={`/companies/${c.id}?tab=engagements`} className="ell" title={c.name}>{c.name}</Link></div>}
        actions={<>
          <button type="button" className="btn primary shimmer" onClick={p.onAddFinding}><Icon name="plus" />Add {term("finding").singular}</button>
          <ActionMenu label={`${eng.singular} Options`} items={[
            { label: "Message Client", icon: <Icon name="mail" />, onSelect: p.onMessage },
            { label: `Edit ${eng.singular}`, icon: <Icon name="edit" />, onSelect: p.onEdit },
            { label: "Change Stage", icon: <Icon name="layers" />, onSelect: () => setStagePick(true) },
            { label: `New ${doc.singular}`, icon: <Icon name="doc" />, onSelect: () => router.push(`/documents/new?company=${c.id}&engagement=${e.id}`) },
            { label: `Open ${co.singular}`, icon: <Icon name="building" />, onSelect: () => router.push(`/companies/${c.id}`) },
            { label: `All ${term("message").plural}`, icon: <Icon name="users" />, onSelect: () => router.push(`/companies/${c.id}?tab=messages`) },
            { label: "Copy Link", icon: <Icon name="copy" />, onSelect: copy },
          ]} />
        </>} />
      <RecordLayout rail={rail} label={`${eng.singular} Info`}>
        <nav className="ev-tabs" role="tablist" aria-label={`${eng.singular} Sections`}>
          {p.tabs.map((t) => <Link key={t.key} href={`/engagements/${e.id}?tab=${t.key}`} scroll={false} role="tab" aria-selected={p.tab === t.key} className={`ev-tab ${p.tab === t.key ? "on" : ""}`}>
            {t.label}{t.count !== undefined && <small>{t.count}</small>}</Link>)}
        </nav>
        {p.children}
      </RecordLayout>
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
