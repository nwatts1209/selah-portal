"use client";
/**
 * Money page (iPad Phase 3, design/mockups/ipad/Money.dc.html). Works in every layout.
 * Four flip KPI tiles, the invoice list with payment dots and a drag-bar preview of the payment plan
 * (what each payment opens when the invoice is an engagement's Release Gate invoice), and cash coming in over the next four weeks.
 */
import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Tiles, RearrangeButton, type TileDef } from "@/components/ui/Tiles";
import { KpiTile } from "@/components/ui/KpiTile";
import { KpiGroup } from "@/components/ui/DetailsPanel";
import { SplitList, useWide } from "@/components/ui/SplitList";
import { Icon } from "@/components/ui/Icon";
import { Mono, Ring, StudioHead, monoOf } from "@/components/studio/Studio";
import { docRow } from "@/lib/details";
import { cashWeeks, moneyKpis, moneyRows, type MbDoc, type MbEng, type MbFinding, type MbRow } from "@/lib/moneyBoard";
import { fmtDate, money } from "@/lib/types";
import { term } from "@/lib/terms";
import "./money.css";

const shortMoney = (n: number) => (Math.abs(n) >= 1000 ? `$${(n / 1000).toFixed(Math.abs(n) >= 100000 ? 0 : 1)}K` : money(n));
const STATE: Record<MbRow["state"], { pill: string; color: string }> = {
  late: { pill: "p-bad", color: "var(--sl-red)" }, partial: { pill: "p-att", color: "var(--sl-amber)" },
  sent: { pill: "p-info", color: "var(--sl-blue-soft)" }, paid: { pill: "p-done", color: "var(--sl-lime)" },
};
const stateText = (r: MbRow) => r.state === "late" ? `${r.daysLate} ${r.daysLate === 1 ? "Day" : "Days"} Late` : r.state === "paid" ? "Paid"
  : r.gate && r.steps.length > 1 ? `Plan · ${r.steps.filter((s) => s.paid).length} Of ${r.steps.length}` : r.state === "partial" ? "Partly Paid" : "Sent";

export function MoneyView({ docs, engagements, findings, companies, today }: {
  docs: MbDoc[]; engagements: MbEng[]; findings: MbFinding[]; companies: { id: string; name: string }[]; today: string;
}) {
  const router = useRouter(); const wide = useWide();
  const inv = term("invoice"), fnd = term("finding"), eng = term("engagement");
  const [editing, setEditing] = useState(false);
  const [show, setShow] = useState<"open" | "all">("open");
  const [sel, setSel] = useState<string | null>(null);
  const coName = useMemo(() => new Map(companies.map((c) => [c.id, c.name])), [companies]);
  const engById = useMemo(() => new Map(engagements.map((e) => [e.id, e])), [engagements]);
  const all = useMemo(() => moneyRows(docs, engagements, findings, today), [docs, engagements, findings, today]);
  const k = useMemo(() => moneyKpis(all, today), [all, today]);
  const weeks = useMemo(() => cashWeeks(all, today), [all, today]);
  const rows = show === "open" ? all.filter((r) => r.state !== "paid") : all;
  const picked = rows.find((r) => r.doc.id === sel) ?? (wide ? rows[0] : undefined);
  const name = (r: MbRow) => coName.get(r.doc.company_id ?? "") ?? r.doc.title ?? inv.singular;
  const pct = (a: number, b: number) => (b > 0 ? Math.round((a / b) * 100) : 0);
  const dr = (r: MbRow, show2: "total" | "balance" | "paid" = "total") => docRow(r.doc, coName.get(r.doc.company_id ?? ""), show2, today);

  const preview = (r: MbRow) => {
    const e = r.doc.engagement_id ? engById.get(r.doc.engagement_id) : undefined;
    return (
      <section className="card mb-pv" aria-label={`${inv.singular} ${r.doc.number ?? ""}`}>
        <div className="mb-pvh"><Mono text={monoOf(name(r))} color={STATE[r.state].color} size={42} />
          <div className="tx"><b>{name(r)}</b><small>{r.doc.number} · {money(r.doc.total)}</small></div>
          <span className={`pill ${STATE[r.state].pill}`}>{stateText(r)}</span></div>
        <div className="st-eb">{r.gate ? `Payments Unlock The ${fnd.plural}` : "Payments"}</div>
        <ol className="mb-steps">
          {r.steps.map((s) => <li key={s.n} className={s.paid ? "done" : r.state === "late" ? "late" : ""}>
            <span className="n" aria-hidden>{s.paid ? "✓" : s.n}</span>
            <span className="t"><span className="l"><b>{s.label} · {money(s.amount)}</b><small>{s.paid ? `Paid ${fmtDate(s.when)}` : s.when ? `Due ${fmtDate(s.when)}` : "Not Paid Yet"}</small></span>
              {s.opens != null && <small className="o">Opens {s.opens} {s.opens === 1 ? fnd.singular : fnd.plural}</small>}</span>
          </li>)}
          {!r.steps.length && <li className="done"><span className="n" aria-hidden>✓</span><span className="t"><b>Nothing Owed</b></span></li>}
        </ol>
        {r.gate && <p className="note">{r.released ? `Released by hand. The client can open everything on this ${eng.inSentence}.`
          : r.locked ? `${r.locked} shared ${r.locked === 1 ? fnd.inSentence : fnd.inSentencePlural} still locked for the client.` : `Everything shared is open to the client.`}</p>}
        <div className="mb-acts">
          <Link className="btn" href={`/documents?doc=${r.doc.id}`}><Icon name="doc" />Open {inv.singular}</Link>
          {e && <Link className="btn primary" href={`/engagements/${e.id}?tab=findings`}>{r.gate ? "Release Gate" : `Open ${eng.singular}`}</Link>}
        </div>
      </section>
    );
  };

  const list = (
    <section className="card">
      <StudioHead title={inv.plural} color="var(--sl-champagne)">
        <div className="segbtns" role="radiogroup" aria-label="Show">
          {(["open", "all"] as const).map((v) => <button key={v} type="button" role="radio" aria-checked={show === v} className={show === v ? "on" : ""} onClick={() => setShow(v)}>{v === "open" ? "Open" : "All"}</button>)}
        </div>
      </StudioHead>
      <div className="srows" role="list" aria-label={inv.plural}>
        {rows.map((r) => <div key={r.doc.id} role="listitem" className="mb-item">
          <button type="button" className={`srow ${picked?.doc.id === r.doc.id ? "on" : ""}`} aria-current={picked?.doc.id === r.doc.id || undefined} aria-expanded={!wide ? sel === r.doc.id : undefined}
            onClick={() => setSel(!wide && sel === r.doc.id ? null : r.doc.id)}>
            <Mono text={monoOf(name(r))} color={STATE[r.state].color} size={38} />
            <span className="tx"><b>{name(r)}</b><small>{r.doc.number}{r.doc.title ? ` · ${r.doc.title}` : ""}</small></span>
            <span className="mb-dots" aria-label={`${r.steps.filter((s) => s.paid).length} Of ${r.steps.length} Paid`}>
              {r.steps.slice(0, 6).map((s) => <i key={s.n} className={s.paid ? "paid" : r.state === "late" ? "late" : ""} />)}
            </span>
            <span className="num"><b>{money(r.state === "paid" ? r.doc.total : r.doc.balance_due)}</b><small>{r.state === "paid" ? "Total" : "Owed"}</small></span>
            <span className={`pill ${STATE[r.state].pill}`}>{stateText(r)}</span>
          </button>
          {!wide && sel === r.doc.id && preview(r)}
        </div>)}
        {!rows.length && <div className="empty">{show === "open" ? `No open ${inv.inSentencePlural}. Nice.` : `No ${inv.inSentencePlural} sent yet.`}</div>}
      </div>
    </section>
  );

  const maxWeek = Math.max(1, ...weeks.map((w) => w.amount));
  const cash = (
    <section className="card">
      <StudioHead title="Cash Coming In · Next 4 Weeks" color="var(--sl-lime)"><span className="st-meta">{money(weeks.reduce((a, w) => a + w.amount, 0))}</span></StudioHead>
      <div className="mb-weeks" role="list" aria-label="By Week">
        {weeks.map((w, i) => <div key={w.start} role="listitem" className="mb-week">
          <small className="a">{shortMoney(w.amount)}</small>
          <span className="bar" style={{ height: `${Math.max(4, Math.round((w.amount / maxWeek) * 100))}%` }} />
          <small>{i === 0 ? "This Week" : fmtDate(w.start).replace(/, \d{4}$/, "")}</small>
        </div>)}
      </div>
      <p className="note">By due date. Anything already late counts in this week.</p>
    </section>
  );

  const ring = (v: number, c: string) => <Ring value={v} size={44} stroke={5} color={c} />;
  const open = all.filter((r) => r.state !== "paid");
  const tiles: TileDef[] = [
    { id: "billed", title: "Billed This Year", w: 6, bare: true, body: <KpiTile title="Billed This Year" value={shortMoney(k.billedYear)} color="var(--sl-champagne)" sub={`${all.filter((r) => (r.doc.issue_date ?? "").startsWith(today.slice(0, 4))).length} ${inv.plural}`}
      spark={ring(100, "var(--sl-champagne)")} back={`Every ${inv.inSentence} you've sent this year (drafts and voided ones left out).`}
      details={() => ({ rows: all.filter((r) => (r.doc.issue_date ?? "").startsWith(today.slice(0, 4))).map((r) => dr(r)), fullHref: "/documents", fullLabel: `Open ${term("document").plural}` })} /> },
    { id: "collected", title: "Collected", w: 6, bare: true, body: <KpiTile title="Collected" value={shortMoney(k.collectedYear)} color="var(--sl-lime)" sub={`${pct(k.collectedYear, k.billedYear)}% Of Billed`}
      spark={ring(pct(k.collectedYear, k.billedYear), "var(--sl-lime)")} back="Payments received this calendar year."
      details={() => ({ rows: all.filter((r) => r.doc.payments.some((p) => p.paid_on.startsWith(today.slice(0, 4)))).map((r) => dr(r, "paid")) })} /> },
    { id: "owed", title: "Owed To You", w: 6, bare: true, body: <KpiTile title="Owed To You" value={shortMoney(k.owed)} color="var(--sl-amber)" sub={k.overdue ? `${k.overdue} Overdue · ${shortMoney(k.overdueAmt)}` : "None Overdue"}
      spark={ring(pct(k.owed, k.owed + k.collectedYear), "var(--sl-amber)")} back={`What's still unpaid on sent ${inv.inSentencePlural}.`}
      details={() => ({ rows: open.map((r) => dr(r, "balance")), empty: "Nothing owed." })} /> },
    { id: "waiting", title: "Reports Waiting", w: 6, bare: true, body: <KpiTile title="Reports Waiting" value={k.waiting} color="var(--sl-yellow-ink)" sub="On A Payment"
      spark={ring(pct(k.waiting, Math.max(1, all.filter((r) => r.gate).length)), "var(--sl-yellow)")} back={`${eng.plural} whose shared ${fnd.inSentencePlural} stay locked until the client pays (Release Gate).`}
      details={() => ({ rows: all.filter((r) => r.gate && r.locked > 0).map((r) => ({ ...dr(r, "balance"), sub: `${r.locked} Locked · ${engById.get(r.doc.engagement_id ?? "")?.name ?? ""}`, href: `/engagements/${r.doc.engagement_id}?tab=findings` })), empty: "Nothing waiting on a payment." })} /> },
    { id: "invoices", title: inv.plural, w: 24, bare: true, body: <SplitList id="money" list={list} preview={wide && picked ? preview(picked) : null} /> },
    { id: "cash", title: "Cash Coming In", w: 12, bare: true, body: cash },
  ];

  return (
    <>
      <header className="sh-top">
        <div className="who"><div className="st-eb">{new Date(today + "T12:00:00").toLocaleDateString("en-US", { month: "long", year: "numeric" })} · {open.length} Open {open.length === 1 ? inv.singular : inv.plural}</div><h1>Money</h1></div>
        <button type="button" className="btn primary" onClick={() => router.push("/documents?new=invoice")}><Icon name="plus" />New {inv.singular}</button>
      </header>
      <KpiGroup className="mb">
        <div className="toolbar" style={{ justifyContent: "flex-end", marginBottom: 10 }}>{!editing && <RearrangeButton onClick={() => setEditing(true)} />}</div>
        <Tiles pageKey="money" tiles={tiles} editing={editing} setEditing={setEditing} className="mixboard" />
      </KpiGroup>
    </>
  );
}
