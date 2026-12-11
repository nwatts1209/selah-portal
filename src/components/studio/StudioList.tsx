"use client";
import "./studio.css";
import Link from "next/link";
import { Icon } from "@/components/ui/Icon";
import type { Engagement } from "@/lib/types";

/**
 * iPad Studio list pieces (DESIGN.md section 11: "Glow Rail tables → card list plus preview pane").
 * Used by Companies, Contacts and Engagements in place of the table when the iPad Studio layout is on.
 */

export type StudioDoc = { id: string; doc_type: string; status: string; total: number | null; balance_due: number | null; amount_paid: number | null; company_id: string | null; engagement_id?: string | null; due_date?: string | null };
export type StudioFinding = { engagement_id: string; annual_impact: number | null; status: string };
/** What the Studio list pages load besides their own records. */
export type StudioData = { engagements: Engagement[]; docs: StudioDoc[]; findings: StudioFinding[] };

/** Money and work for one company: savings found, fees billed and paid, its main engagement. */
export function companyStats(companyId: string, d: StudioData) {
  const engs = d.engagements.filter((e) => e.company_id === companyId);
  const ids = new Set(engs.map((e) => e.id));
  const fs = d.findings.filter((f) => ids.has(f.engagement_id) && f.status !== "Declined");
  const inv = d.docs.filter((x) => x.company_id === companyId && x.doc_type === "invoice" && !["Void", "Draft"].includes(x.status));
  const main = engs.filter((e) => e.status === "Active").sort((a, b) => b.updated_at.localeCompare(a.updated_at))[0] ?? engs.sort((a, b) => b.updated_at.localeCompare(a.updated_at))[0];
  return {
    engagements: engs, main, findings: fs.length,
    savings: fs.reduce((a, f) => a + Number(f.annual_impact ?? 0), 0),
    billed: inv.reduce((a, x) => a + Number(x.total ?? 0), 0),
    paid: inv.reduce((a, x) => a + Number(x.amount_paid ?? 0), 0),
    owed: inv.reduce((a, x) => a + Number(x.balance_due ?? 0), 0),
    invoices: inv.length,
  };
}
export const kMoney = (n: number) => (n >= 1000 ? `$${(n / 1000).toFixed(n >= 100000 ? 0 : 1)}K` : `$${Math.round(n).toLocaleString("en-US")}`);

/** The card list: one big tappable row per record. */
export function StudioRows<T extends { id: string }>({ rows, picked, onPick, empty, label, row }: {
  rows: T[]; picked?: string; onPick: (r: T) => void; empty: string; label: string;
  row: (r: T) => { lead: React.ReactNode; title: React.ReactNode; sub?: React.ReactNode; pill?: React.ReactNode; num?: React.ReactNode; numSub?: string };
}) {
  return (
    <div className="srows" role="list" aria-label={label}>
      {rows.map((r) => { const x = row(r); return (
        <button key={r.id} type="button" role="listitem" className={`srow ${picked === r.id ? "on" : ""}`} aria-current={picked === r.id || undefined} onClick={() => onPick(r)}>
          {x.lead}
          <span className="tx"><b>{x.title}</b>{x.sub && <small>{x.sub}</small>}</span>
          {x.pill}
          {x.num != null && <span className="num"><b>{x.num}</b>{x.numSub && <small>{x.numSub}</small>}</span>}
        </button>
      ); })}
      {!rows.length && <div className="empty">{empty}</div>}
    </div>
  );
}

/** Three numbers side by side in the preview. */
export function Trio({ items }: { items: { label: string; value: string; color?: string }[] }) {
  return <div className="trio">{items.map((i) => <div key={i.label}><small>{i.label}</small><b style={i.color ? { color: i.color } : undefined}>{i.value}</b></div>)}</div>;
}

/** "Connected To" grid: each group links to where its list lives. */
export function Connected({ links }: { links: { icon: string; label: string; n: number | string; href: string }[] }) {
  return (
    <div><div className="st-eb">Connected To</div>
      <div className="links">{links.map((l) => <Link key={l.label} href={l.href} scroll={false}><Icon name={l.icon} size={18} /><span>{l.label}</span><b>{l.n}</b></Link>)}</div>
    </div>
  );
}

/** The next thing to do, with when. */
export function NextStep({ text, when, href }: { text: string; when?: string; href?: string }) {
  const body = <><Icon name="target" /><span className="grow"><span className="st-eb">Next Step</span><b>{text}</b></span>{when && <span className="st-meta">{when}</span>}</>;
  return href ? <Link className="next" href={href}>{body}</Link> : <div className="next">{body}</div>;
}
