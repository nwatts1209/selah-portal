"use client";
import "./engagement-v2.css";
import { useState } from "react";
import Link from "next/link";
import { KpiTrio } from "@/components/ui/KpiTile";
import { KpiGroup } from "@/components/ui/DetailsPanel";
import { docRow } from "@/lib/details";
import { isApproved } from "@/lib/engagementV2";
import type { DocRow } from "@/lib/docs/types";
import { StageFlow } from "@/components/ui/StageFlow";
import { Help } from "@/components/ui/Help";
import { Icon } from "@/components/ui/Icon";
import { Modal } from "@/components/ui/Modal";
import { NextStep, type NextStepCtx } from "@/components/engagement-flow/NextStep";
import { ClientStatusBox } from "@/components/portal-admin/PortalPanels";
import { company } from "@/lib/company";
import { term } from "@/lib/terms";
import { fullName, initials, money, type Contact, type Engagement, type Finding, type PickLists } from "@/lib/types";
import type { CheckRow, ProcessFacts, ProcessStep } from "@/lib/process";
import type { ActItem, KeyDate, MoneySummary, SavingsSummary, Timeline } from "@/lib/engagementV2";
import { ACT_ICON } from "./ActivityTab";

type Props = {
  e: Engagement; userName: string; primary: Contact | null; contacts: Contact[];
  money: MoneySummary; savings: SavingsSummary; timeline: Timeline;
  keyDates: KeyDate[]; recent: ActItem[];
  steps: { names: string[]; current: number };
  process?: { steps: ProcessStep[]; facts: ProcessFacts; checks: CheckRow[]; ctx: NextStepCtx };
  pickLists: PickLists;
  /** For the Money and Savings details (DESIGN rule 9b). */
  docs?: DocRow[]; findings?: Finding[]; today?: string;
};

const mon = (d: string) => new Date(d.length === 10 ? `${d}T12:00:00` : d);
const shortDay = (d: string) => mon(d).toLocaleDateString("en-US", { month: "short", day: "numeric" });
const dash = (n: number | null) => (n == null ? "—" : money(n));

/** Overview: a fixed summary (no tile board). The customizable tiles live on the Dashboard tab. */
export function OverviewTab(p: Props) {
  const { e, money: m, savings: s, timeline: t } = p;
  const [sees, setSees] = useState(false);
  const fnd = term("finding"), inv = term("invoice"), eng = term("engagement"), ct = term("contact");
  const pctOf = (a: number | null, b: number | null) => (a != null && b ? (a / b) * 100 : 0);

  const feeLine = e.contingency_pct ? `+ ${e.contingency_pct}% of verified savings` : m.overdueCount ? `${money(m.overdue)} overdue` : m.outstanding > 0 ? `${money(m.outstanding)} still open` : m.fee == null ? `No fee or ${inv.inSentencePlural} yet` : m.collected != null && m.collected >= (m.fee ?? 0) ? "Paid in full" : "";
  const goal = Number(e.estimated_savings ?? 0);
  const n = p.steps.names.length, cur = Math.min(p.steps.current, n - 1);
  const daysEyebrow = e.stage === "Closed" ? "Closed" : t.daysLeft == null ? undefined : t.daysLeft < 0 ? `${-t.daysLeft} Days Past Target` : `${t.daysLeft} Days Left`;

  return (
    <div className="ev">
      <section className="ov-track" style={{ "--sf-n": n } as React.CSSProperties} aria-label={`Where this ${eng.inSentence} is in your process`}>
        <StageFlow mode="track" stages={p.steps.names} current={p.steps.current} label={`${eng.singular} Steps`}
          titleOf={(s, i) => `${i + 1}. ${s}${i < p.steps.current ? " · Done" : i === p.steps.current ? " · Now" : ""}`} />
      </section>
      <div className="ov-grid">
        <div className="ov-col">
          <KpiGroup className="ov-keys ov-o1">
            <KpiTrio title="Money" eyebrow={m.feeFromDocs ? "From Documents" : "Fee"}
              items={[{ label: "Fee", value: dash(m.fee), strong: true }, { label: "Billed", value: dash(m.billed) }, { label: "Collected", value: dash(m.collected), color: "var(--sl-lime)" }]}
              bar={m.fee ? [{ w: pctOf(m.collected, m.fee), color: "var(--sl-lime)", label: `Collected ${dash(m.collected)}` }, { w: pctOf((m.billed ?? 0) - (m.collected ?? 0), m.fee), color: "var(--sl-yellow)", label: `Billed ${dash(m.billed)}` }] : undefined}
              foot={feeLine ? <span style={m.overdueCount ? { color: "var(--sl-red)" } : undefined}>{feeLine}</span> : undefined}
              back={<span><b>Fee</b> is the agreed fee (accepted {term("proposal").inSentencePlural} and signed {term("contract").inSentencePlural}, or the fee on the {eng.inSentence}). <b>Billed</b> counts {inv.inSentencePlural} sent. <b>Collected</b> is payments received.</span>}
              details={p.docs ? () => { const ds = p.docs!.filter((d) => d.status !== "Void" && d.status !== "Draft").sort((a, b) => (b.issue_date ?? "").localeCompare(a.issue_date ?? ""));
                return { number: dash(m.fee), sub: `${dash(m.billed)} Billed · ${dash(m.collected)} Collected`, rows: ds.map((d) => ({ ...docRow(d, undefined, d.doc_type === "invoice" ? (d.balance_due > 0 ? "balance" : "total") : "total", p.today), group: term(d.doc_type === "change_order" ? "changeOrder" : (d.doc_type as "invoice")).plural })), empty: `No ${term("document").inSentencePlural} sent yet.`, fullHref: `/engagements/${e.id}?tab=documents`, fullLabel: `Open ${term("document").plural}` }; } : undefined} />
            <KpiTrio title="Savings" eyebrow="Per Year" color="var(--sl-lime)"
              help={<Help label="What Found, Approved And Verified Mean"><b>Found</b>: every {fnd.inSentence} logged (not declined). <b>Approved</b>: the client said yes. <b>Verified</b>: confirmed on a real bill in the Savings tracker.</Help>}
              items={[{ label: "Found", value: dash(s.found), strong: true }, { label: "Approved", value: dash(s.approved) }, { label: "Verified", value: dash(s.verified), color: "var(--sl-lime)" }]}
              bar={s.found ? [{ w: pctOf(s.verified, s.found), color: "var(--sl-lime)", label: `Verified ${dash(s.verified)}` }, { w: pctOf((s.approved ?? 0) - (s.verified ?? 0), s.found), color: "var(--sl-yellow)", label: `Approved ${dash(s.approved)}` }, { w: pctOf(s.found - (s.approved ?? 0), s.found), color: "var(--sl-blue)", label: `Found ${dash(s.found)}` }] : undefined}
              foot={goal > 0 && s.approved != null ? `${Math.round((s.approved / goal) * 100)}% of the ${money(goal)} estimate approved` : s.found == null ? `No ${fnd.inSentencePlural} yet` : `${s.foundCount} ${s.foundCount === 1 ? fnd.inSentence : fnd.inSentencePlural} · ${s.approvedCount} approved`}
              back={<span><b>Found</b>: every {fnd.inSentence} logged. <b>Approved</b>: the client said yes. <b>Verified</b>: confirmed on a real bill, which is what a savings share is billed on.</span>}
              details={p.findings ? () => { const fs = p.findings!.filter((f) => f.status !== "Declined").sort((a, b) => Number(b.annual_impact ?? 0) - Number(a.annual_impact ?? 0)); const max = Math.max(1, ...fs.map((f) => Number(f.annual_impact ?? 0)));
                return { number: `${dash(s.found)}/Yr`, sub: `${s.foundCount} Found · ${s.approvedCount} Approved`, rows: fs.map((f) => ({ id: f.id, title: f.title, sub: [f.category, f.priority].filter(Boolean).join(" · "), value: f.annual_impact ? `${money(f.annual_impact)}/Yr` : undefined, valueColor: "var(--sl-lime)", progress: (Number(f.annual_impact ?? 0) / max) * 100, pill: isApproved(f) ? { text: "Approved", tone: "lime" as const } : { text: f.status }, group: isApproved(f) ? "Approved" : "Not Yet Approved", href: `/engagements/${e.id}?tab=findings` })),
                  groups: ["Approved", "Not Yet Approved"], empty: `No ${fnd.inSentencePlural} yet.`, fullHref: `/engagements/${e.id}?tab=findings`, fullLabel: `Open ${fnd.plural}` }; } : undefined} />
            <KpiTrio title="Timeline" color="var(--sl-amber)" eyebrow={daysEyebrow}
              items={[{ label: "Start", value: t.start ? shortDay(t.start) : "—" }, { label: "Target", value: t.target ? shortDay(t.target) : "—" }, { label: "Elapsed", value: t.pct == null ? "—" : `${t.pct}%`, strong: true }]}
              bar={t.pct != null ? [{ w: t.pct, color: "var(--sl-yellow)", label: `${t.pct}% of the time used` }] : undefined}
              foot={`Step ${cur + 1} of ${n} · ${p.steps.names[cur] ?? ""}`}
              back={<span>{t.daysTotal != null ? `${t.daysTotal} days from start to target finish. ${t.daysUsed} days used.` : "Add a start date and a target finish date to see how much time is used."} Compare it with the steps reached to see if it&apos;s on pace.</span>}
              details={() => ({ number: t.pct == null ? "—" : `${t.pct}%`, sub: daysEyebrow, description: "Key dates on this " + eng.inSentence + ", soonest first.", rows: p.keyDates.map((k) => ({ id: k.key, title: k.title, sub: [shortDay(k.date), k.sub].filter(Boolean).join(" · "), initials: String(mon(k.date).getDate()), pill: { text: k.pill || k.label }, href: k.href })), empty: "No key dates yet." })} />
          </KpiGroup>

          {p.process && <div className="ov-o2"><NextStep steps={p.process.steps} facts={p.process.facts} checks={p.process.checks} ctx={p.process.ctx} pickLists={p.pickLists} hideTrack /></div>}

          <div className="ov-sees ov-o3">
            <span className="ev-ico" style={{ "--c": "var(--sl-blue-soft)" } as React.CSSProperties}><Icon name="eye" /></span>
            <div className="q">
              <div className="lab">What The Client Sees <Help label="About What The Client Sees">These two lines show at the top of the client&apos;s portal. Keep them short and friendly.</Help></div>
              {e.client_now || e.client_next ? <p>{e.client_now && <><b>Now:</b> {e.client_now}</>}{e.client_now && e.client_next && <br />}{e.client_next && <><b>Next:</b> {e.client_next}</>}</p>
                : <p className="note">Nothing written yet.</p>}
            </div>
            <button type="button" className="btn sm" onClick={() => setSees(true)}><Icon name="edit" />Edit</button>
          </div>

          <section className="card ev-card ov-o6"><div className="c-h"><span className="dot" /><h3>People</h3></div>
            <div className="ov-ppl">
              <div className="ov-person"><span className="ov-av">{p.userName.split(/\s+/).map((w) => w[0]).join("").slice(0, 2).toUpperCase() || "—"}</span>
                <div><b className="ell" title={p.userName}>{p.userName || "—"}</b><small className="ell" title={`Owner · ${company().name}`}>Owner · {company().name}</small></div></div>
              {[...(p.primary ? [p.primary] : []), ...p.contacts.filter((x) => x.id !== p.primary?.id)].slice(0, 7).map((x) => {
                const role = [x.id === p.primary?.id ? `Primary ${ct.singular}` : x.job_title, x.portal_access ? "Portal ✓" : null].filter(Boolean).join(" · ") || ct.singular;
                return <Link key={x.id} href={`/contacts/${x.id}`} className="ov-person"><span className="ov-av">{initials(x)}</span>
                  <div><b className="ell" title={fullName(x)}>{fullName(x)}</b><small className="ell" title={role}>{role}</small></div></Link>;
              })}
            </div>
          </section>
        </div>

        <div className="ov-col">
          <section className="card ev-card ov-o4" style={{ "--c": "var(--sl-blue-soft)" } as React.CSSProperties}>
            <div className="c-h"><span className="dot" /><h3>Key Dates</h3><span className="meta">Next 60 Days</span></div>
            {p.keyDates.length ? <div className="ov-list">{p.keyDates.map((k) => {
              const d = mon(k.date);
              const inner = <>
                <span className="ov-dt">{d.toLocaleDateString("en-US", { month: "short" })}<b>{d.getDate()}</b></span>
                <span className="ov-t"><b className="ell" title={k.title}>{k.title}</b>{k.sub && <small className="ell" title={k.sub}>{k.sub}</small>}</span>
                <span className={`pill ${k.pill}`}>{k.label}</span>
              </>;
              return k.href ? <Link key={k.key} href={k.href} className="ov-li">{inner}</Link> : <div key={k.key} className="ov-li">{inner}</div>;
            })}</div> : <p className="ev-empty">Nothing in the next 60 days.</p>}
          </section>

          <section className="card ev-card ov-o5" style={{ "--c": "var(--sl-lime)" } as React.CSSProperties}>
            <div className="c-h"><span className="dot" /><h3>Recent Activity</h3><Link className="btn sm ghost" href={`/engagements/${e.id}?tab=activity`} scroll={false}>See All</Link></div>
            {p.recent.length ? <div className="ov-list">{p.recent.map((a) => {
              const ic = ACT_ICON[a.source];
              return <Link key={a.key} href={`/engagements/${e.id}?tab=activity&f=${a.kind === "doc" ? "all" : a.kind}`} scroll={false} className="ov-li">
                <span className="ev-ico" style={{ "--c": ic.c } as React.CSSProperties}><Icon name={ic.icon} /></span>
                <span className="ov-t"><b className="ell" title={a.title}>{a.title}</b>{a.sub && <small className="ell" title={a.sub}>{a.sub}</small>}</span>
                <span className="ov-when">{shortDay(a.at)}</span>
              </Link>;
            })}</div> : <p className="ev-empty">Nothing yet.</p>}
          </section>
        </div>
      </div>
      {sees && <Modal title="What The Client Sees" onClose={() => setSees(false)}><ClientStatusBox engagementId={e.id} now={e.client_now ?? null} next={e.client_next ?? null} /></Modal>}
    </div>
  );
}
