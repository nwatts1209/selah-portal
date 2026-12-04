"use client";
/** What each dashboard tile draws (built-in tiles and Custom Tile Builder tiles), plus the rows behind it for View Data / Export CSV. */
import { KpiTile } from "@/components/ui/KpiTile";
import { term, type TermKey } from "@/lib/terms";
import {
  builderOptions, CALCS, colorVar, daysBetween, fmtValue, runTile, shortDay, sourceRows, type DashData, type DashRaw, type Fmt, type SourceKey, type TileConfig,
} from "@/lib/engagement-v2/dashboardData";
import { catalogTile, type DashTile } from "@/lib/engagement-v2/dashboardState";
import { BarChart, CountUp, Donut, Empty, Funnel, GoalTracker, LineChart, NumberChart, Orbit, Ranked, Ring, Spark, TableChart } from "./charts";

export type Ctx = { raw: DashRaw; data: DashData; rows: ReturnType<typeof sourceRows> };
export type Body = { body: React.ReactNode; meta?: string; color?: string };

/** App words come from the terms file (Settings → App Terms), so renamed terms show up on every tile. */
const WORDS: [RegExp, TermKey, "singular" | "plural"][] = [
  [/\bFindings\b/g, "finding", "plural"], [/\bFinding\b/g, "finding", "singular"], [/\bInvoices\b/g, "invoice", "plural"], [/\bInvoice\b/g, "invoice", "singular"],
  [/\bQuestions\b/g, "question", "plural"], [/\bQuestion\b/g, "question", "singular"], [/\bDocuments\b/g, "document", "plural"], [/\bMeetings\b/g, "meeting", "plural"],
  [/\bMeeting\b/g, "meeting", "singular"], [/\bEngagement\b/g, "engagement", "singular"],
];
export const words = (s: string) => WORDS.reduce((a, [re, k, f]) => a.replace(re, term(k)[f]), s);
const lower = (k: TermKey, n: number) => (n === 1 ? term(k).inSentence : term(k).inSentencePlural);

const pill = (text: string) => text;
function Kpi({ title, value, fmt, sub, spark, back, color = "var(--sl-yellow-ink)" }: { title: string; value: number; fmt: Fmt; sub: string; spark?: number[]; back: string; color?: string }) {
  return <div className="edb-kpi"><KpiTile title={title} value={<CountUp value={value} fmt={fmt} />} sub={pill(sub)} spark={spark ? <Spark values={spark} color={color} /> : undefined} back={back} color={color} /></div>;
}

/** Built-in tile bodies. Each one checks for data first and shows a calm empty state instead of a made-up number. */
export function builtinBody(key: string, ctx: Ctx): Body {
  const { data: d, raw } = ctx; const name = words(catalogTile(key)?.name ?? "");
  const nF = raw.findings.length;
  switch (key) {
    case "kpi-found":
      if (!nF) return { body: <Empty>No {lower("finding", 2)} logged yet.</Empty> };
      return { body: <Kpi title={name} value={d.savings.found} fmt="money" sub={d.savings.foundThisWeek ? `▲ ${d.savings.foundThisWeek} This Week` : `${nF} ${nF === 1 ? term("finding").singular : term("finding").plural}`} spark={d.sparks.found}
        back="Total yearly savings from every finding logged on this engagement (not declined), including ones the client hasn't approved yet." /> };
    case "kpi-verified":
      if (!raw.vendors.length) return { body: <Empty>No bills in the Savings Tracker yet.</Empty> };
      return { body: <Kpi title={name} value={d.savings.verified} fmt="money" color="var(--sl-lime)" spark={d.sparks.verified}
        sub={`${d.savings.verifiedVendors} Verified · ${raw.vendors.length - d.savings.verifiedVendors} Estimated`}
        back="Yearly savings confirmed on an actual bill or statement (Savings Tracker bills marked Verified). The savings share is billed on this number." /> };
    case "kpi-fee": {
      if (!d.fee.expected && !d.fee.billed) return { body: <Empty>No fee or {lower("invoice", 2)} yet.</Empty> };
      const pct = d.fee.expected ? Math.round((d.fee.collected / d.fee.expected) * 100) : null;
      return { body: <Kpi title={name} value={d.fee.collected} fmt="money" color="var(--sl-blue-soft)" spark={d.sparks.collected} sub={pct != null ? `${pct}% Of Expected` : `${fmtValue(d.fee.billed, "money")} Billed`}
        back={`Cash received so far vs. ${fmtValue(d.fee.expected, "money")} expected${d.fee.sharePct ? ` (the ${fmtValue(d.fee.fixed, "money")} fee plus ${d.fee.sharePct}% of approved savings for ${d.fee.shareMonths} months)` : ""}.`} /> };
    }
    case "kpi-days": {
      const t = d.time; if (t.daysLeft == null) return { body: <Empty>Set a target end date to start the countdown.</Empty> };
      const over = t.daysLeft < 0;
      return { body: <Kpi title={name} value={Math.abs(t.daysLeft)} fmt="num" color={over ? "var(--sl-red)" : "var(--sl-amber)"} sub={over ? "Days Past Target" : t.pctUsed != null ? `${t.pctUsed}% Of Time Used` : `Target ${shortDay(t.target)}`}
        back={`Days until the target finish date (${shortDay(t.target)})${t.start ? `. Started ${shortDay(t.start)}` : ""}.`} /> };
    }
    case "kpi-paydays":
      if (d.cycle.payDays == null) return { body: <Empty>No {lower("invoice", 2)} paid in full yet.</Empty> };
      return { body: <Kpi title={name} value={d.cycle.payDays} fmt="days" color="var(--sl-blue-soft)" sub={`${d.cycle.payCount} Paid In Full`} back="Average days from an invoice's issue date to its last payment, for invoices paid in full." /> };
    case "kpi-approval":
      if (d.cycle.approvalDays == null) return { body: <Empty>No client decisions yet.</Empty> };
      return { body: <Kpi title={name} value={d.cycle.approvalDays} fmt="days" color="var(--sl-violet)" sub={`${d.cycle.approvalCount} Decided`} back="Average days from logging a finding to the client approving or declining it in the Client Portal." /> };
    case "kpi-response":
      if (d.cycle.responseDays == null) return { body: <Empty>No answered {lower("question", 2)} yet.</Empty> };
      return { body: <Kpi title={name} value={d.cycle.responseDays} fmt="days" color="var(--sl-lime)" sub={`${d.cycle.responseCount} Answered`} back="Average days from sending a question to the client answering it." /> };
    case "orbit":
      if (!d.orbit.length) return { body: <Empty>Planets appear as {lower("finding", 2)} are logged.</Empty>, meta: "0 Planets" };
      return { body: <Orbit planets={d.orbit} verified={d.savings.verified} label="Savings orbit: each planet is a finding; inner ring verified, middle approved, outer found" />, meta: `${d.orbit.length} Planets` };
    case "funnel":
      if (!d.savings.found && !d.savings.verified) return { body: <Empty>Nothing found yet.</Empty> };
      return { body: <Funnel fmt="money" points={[{ label: "Found", value: d.savings.found }, { label: "Approved", value: d.savings.approved }, { label: "Verified", value: d.savings.verified }]} />, meta: "Per Year" };
    case "catbar":
      if (!d.categories.length) return { body: <Empty>No savings found yet.</Empty> };
      return { body: <Ranked points={d.categories.slice(0, 7)} fmt="money" />, meta: "Per Year" };
    case "monthly":
      if (!d.monthly.points.length) return { body: <Empty>Shows up once a bill is verified or a {term("finding").inSentence} is approved.</Empty> };
      return { body: <LineChart points={d.monthly.points} splitAt={d.monthly.splitAt} goal={d.monthly.goal} fmt="money" label="Monthly savings verified, then projected" />,
        meta: d.monthly.points.length - 1 > d.monthly.splitAt ? "Solid = Verified · Dashed = Projected" : "Verified Per Month" };
    case "goal":
      if (!d.savings.goal) return { body: <Empty>Add estimated savings to the {term("engagement").inSentence} to set a goal.</Empty> };
      return { body: <GoalTracker value={d.savings.approved} goal={d.savings.goal} fmt="money" nowLabel="Approved" label="Savings goal" /> };
    case "billed":
      if (!d.billedByMonth.length) return { body: <Empty>No {lower("invoice", 2)} sent yet.</Empty> };
      return { body: <>
        <BarChart fmt="money" label="Billed vs collected by month" series={[{ name: "Billed", color: "var(--sl-yellow)" }, { name: "Collected", color: "var(--sl-lime)" }]}
          points={d.billedByMonth.map((m) => ({ label: m.label, value: m.billed, parts: { Billed: m.billed, Collected: m.collected } }))} />
        <div className="edb-legend"><span><i style={{ background: "var(--sl-yellow)" }} />Billed</span><span><i style={{ background: "var(--sl-lime)" }} />Collected</span></div></>, meta: "By Month" };
    case "invdonut":
      if (!d.invoiceStatus.length) return { body: <Empty>No {lower("invoice", 2)} yet.</Empty> };
      return { body: <Donut points={d.invoiceStatus} fmt="money" center="Invoiced" label="Invoice dollars by status" /> };
    case "feering":
      if (!d.fee.expected) return { body: <Empty>Add a fee to the {term("engagement").inSentence} to track it.</Empty> };
      return { body: <GoalTracker value={d.fee.collected} goal={d.fee.expected} fmt="money" nowLabel="Collected" label="Fee realization" />, meta: "Expected Fee" };
    case "qring": {
      const q = d.questions; if (!q.total) return { body: <Empty>No {lower("question", 2)} added yet.</Empty> };
      return { body: <div className="edb-ringwrap"><Ring pct={q.answered / q.total} sub={`${q.answered} Of ${q.total}`} label="Questions answered" />
        <div className="edb-kvs"><div><span>Waiting</span><b>{q.waiting}</b></div><div><span>Not Sent</span><b>{q.notSent}</b></div>{q.notNeeded > 0 && <div><span>Not Needed</span><b>{q.notNeeded}</b></div>}</div></div>, meta: "Discovery" };
    }
    case "docs":
      if (!d.docsSigned.length) return { body: <Empty>Nothing sent for signature yet.</Empty> };
      return { body: <Donut points={d.docsSigned} fmt="num" center="Sent" label="Documents signed vs waiting" /> };
    case "fstatus":
      if (!nF) return { body: <Empty>No {lower("finding", 2)} logged yet.</Empty> };
      return { body: <BarChart points={d.findingsByStatus} fmt="num" label="Findings by status" /> };
    case "days": {
      const t = d.time; if (t.daysLeft == null) return { body: <Empty>Set a target end date to start the countdown.</Empty> };
      return { body: <div className="edb-days">
        <div className="edb-count"><span className="edb-big" style={{ "--c": t.daysLeft < 0 ? "var(--sl-red)" : "var(--sl-yellow-ink)" } as React.CSSProperties}><CountUp value={Math.abs(t.daysLeft)} /></span>
          <span className="note">{t.daysLeft < 0 ? "Days Past Target" : "Days Left"}<br /><span className="mono">Target {shortDay(t.target)}</span></span></div>
        {t.pctUsed != null && <><span className="edb-track-bar" title={`${t.pctUsed}% of the time used`}><i style={{ width: `${t.pctUsed}%` }} /></span>
          <div className="edb-tl mono"><span>{shortDay(t.start)}</span><span>{t.pctUsed}% Used</span><span>{shortDay(t.target)}</span></div></>}
      </div> };
    }
    case "activity":
      if (!d.activity.length) return { body: <Empty>Nothing from the client yet.</Empty>, meta: "Latest" };
      return { body: <div className="edb-tlist">{d.activity.slice(0, 5).map((a) => (
        <div key={a.id} className="edb-te" style={{ "--c": ACT_COLOR[a.kind] } as React.CSSProperties}><i aria-hidden="true" />
          <div><b title={a.title}>{a.title}</b><small className="ell" title={`${shortDay(a.when)} · ${a.sub}`}>{shortDay(a.when)}{a.sub ? ` · ${a.sub}` : ""}</small></div></div>))}</div>, meta: "Latest" };
    case "meetings":
      if (!d.meetings.length) return { body: <Empty>No {lower("meeting", 2)} yet.</Empty> };
      return { body: <div className="edb-mlist">{d.meetings.slice(0, 5).map((m) => (
        <div key={m.id} className="edb-mi"><span className="edb-dt mono">{shortDay(m.when).split(" ")[0]}<b>{shortDay(m.when).split(" ")[1] ?? ""}</b></span>
          <span className="edb-mt"><b className="ell" title={m.title}>{m.title}</b><small>{m.minutes ? `${m.minutes} Min` : ""}</small></span>
          <span className={`pill ${m.upcoming ? "p-info" : "p-done"}`}>{m.upcoming ? "Upcoming" : m.status}</span></div>))}</div>, meta: `${d.meetings.filter((m) => m.upcoming).length} Upcoming` };
  }
  return { body: <Empty>This tile is no longer available.</Empty> };
}
const ACT_COLOR: Record<string, string> = { answer: "var(--sl-lime)", message: "var(--sl-blue-soft)", decision: "var(--sl-yellow)", payment: "var(--sl-lime)", email: "var(--sl-violet)", meeting: "var(--sl-violet)" };

/** Custom Tile Builder tile body. */
export function customBody(cfg: TileConfig, ctx: Ctx, tableKey: string): Body {
  const r = runTile(cfg, ctx.rows, ctx.raw.today); const c = colorVar(cfg.color);
  const meta = cfg.sources.map((s) => words(s)).join(" + ");
  if (r.error) return { body: <Empty>Formula problem: {r.error}</Empty>, meta };
  if (!r.rows || !r.points.length) return { body: <Empty>No rows match these settings yet.</Empty>, meta };
  const o = builderOptions(cfg.sources);
  const series = r.series.map((s, i) => ({ name: words(s), color: i ? ["var(--sl-blue-soft)", "var(--sl-lime)", "var(--sl-violet)", "var(--sl-amber)", "var(--sl-faint)"][(i - 1) % 5] : c }));
  const parts = (p: (typeof r.points)[number]) => (p.parts ? Object.fromEntries(Object.entries(p.parts).map(([k, v]) => [words(k), v])) : undefined);
  const pts = r.points.map((p) => ({ ...p, label: words(p.label), parts: parts(p) }));
  const calcName = CALCS.find((x) => x[0] === cfg.calc)![1];
  const legend = series.length ? <div className="edb-legend">{series.map((s) => <span key={s.name} title={s.name}><i style={{ background: s.color }} />{s.name}</span>)}</div> : null;
  switch (cfg.show) {
    case "number": return { body: <NumberChart value={r.total} fmt={r.fmt} color={c} sub={`${calcName} of ${r.rows} ${r.rows === 1 ? "Row" : "Rows"}`} />, meta };
    case "bar": return { body: <><BarChart points={pts.slice(0, 12)} fmt={r.fmt} color={c} series={series.length ? series : undefined} stacked={cfg.combine === "stack"} goal={cfg.goal} showValues={cfg.showValues} label={cfg.title} />{legend}</>, meta };
    case "line": case "area": return { body: <><LineChart points={pts} fmt={r.fmt} color={c} area={cfg.show === "area"} goal={cfg.goal} series={series.length ? series : undefined} label={cfg.title} />{legend}</>, meta };
    case "donut": return { body: <Donut points={pts.slice(0, 7)} fmt={r.fmt} center={calcName} label={cfg.title} />, meta };
    case "ring": case "goal":
      if (!cfg.goal) return { body: <Empty>Set a goal in Edit to fill this {cfg.show === "ring" ? "ring" : "tracker"}.</Empty>, meta };
      return { body: cfg.show === "ring" ? <div className="edb-ringwrap"><Ring pct={r.total / cfg.goal} sub={`Of ${fmtValue(cfg.goal, r.fmt, true)}`} color={c} label={cfg.title} />
        <div className="edb-kvs"><div><span>Now</span><b>{fmtValue(r.total, r.fmt)}</b></div><div><span>Goal</span><b>{fmtValue(cfg.goal, r.fmt)}</b></div></div></div>
        : <GoalTracker value={r.total} goal={cfg.goal} fmt={r.fmt} label={cfg.title} />, meta };
    case "funnel": return { body: <Funnel points={pts.slice(0, 5)} fmt={r.fmt} />, meta };
    case "table": return { body: <TableChart tableKey={tableKey} points={pts} fmt={r.fmt} groupLabel={o.groups.find((g) => g.key === cfg.group)?.label ?? "Group"} valueLabel={calcName} series={series.map((s) => s.name)} />, meta };
    case "ranked": return { body: <Ranked points={pts.slice(0, cfg.top || 8)} fmt={r.fmt} color={`linear-gradient(90deg, ${c}, var(--sl-champagne))`} />, meta };
  }
  return { body: <Empty>Pick a chart type.</Empty>, meta };
}

/* ---------------------------------------------------------------- View Data + Export CSV */

export type Dataset = { head: string[]; rows: (string | number)[][]; numeric: boolean[] };
const m = (n: number | null | undefined) => (n == null ? "" : Math.round(Number(n) * 100) / 100);

/** The rows behind a tile, as a plain table (what View Data shows and Export CSV downloads). */
export function tileDataset(t: DashTile, ctx: Ctx): Dataset {
  const { raw, data: d } = ctx;
  const ds = (head: string[], rows: (string | number)[][], numeric: boolean[]): Dataset => ({ head, rows, numeric });
  if (t.kind === "custom") {
    const r = runTile(t.cfg, ctx.rows, raw.today); const o = builderOptions(t.cfg.sources);
    const g = o.groups.find((x) => x.key === t.cfg.group)?.label ?? "Group"; const calc = CALCS.find((x) => x[0] === t.cfg.calc)![1];
    return ds([g, ...r.series.map(words), calc], r.points.map((p) => [words(p.label), ...r.series.map((s) => m(p.parts?.[s] ?? 0)), m(p.value)]), [false, ...r.series.map(() => true), true]);
  }
  const findings = () => ds(["Title", "Category", "Status", "Client Decision", "Annual Savings"], raw.findings.map((f) => [f.title, f.category ?? "", f.status, f.client_decision ?? "", m(f.annual_impact)]), [false, false, false, false, true]);
  const vendors = () => ds(["Vendor", "Category", "Status", "Before / Mo", "After / Mo", "Savings / Yr", "Verified On"],
    raw.vendors.map((v) => [v.vendor, v.category ?? "", v.status, m(v.was_monthly), m(v.now_monthly), m(Math.max(0, (Number(v.was_monthly) - Number(v.now_monthly)) * 12)), v.verified_on ?? ""]), [false, false, false, true, true, true, false]);
  const invoices = () => ds(["Number", "Status", "Issued", "Due", "Total", "Paid", "Balance"],
    raw.documents.filter((x) => x.doc_type === "invoice" && x.status !== "Void").map((x) => [x.number ?? "", x.status, x.issue_date ?? "", x.due_date ?? "", m(x.total), m(x.amount_paid), m(x.balance_due)]),
    [false, false, false, false, true, true, true]);
  switch (t.key) {
    case "kpi-found": case "orbit": case "funnel": case "catbar": case "goal": return findings();
    case "kpi-verified": case "monthly": return vendors();
    case "kpi-fee": case "invdonut": case "feering": return invoices();
    case "billed": return ds(["Month", "Billed", "Collected"], d.billedByMonth.map((x) => [x.label, m(x.billed), m(x.collected)]), [false, true, true]);
    case "kpi-paydays": return invoices();
    case "kpi-days": case "days": return ds(["Start", "Target", "Days Left", "% Of Time Used"], [[d.time.start ?? "", d.time.target ?? "", d.time.daysLeft ?? "", d.time.pctUsed ?? ""]], [false, false, true, true]);
    case "qring": case "kpi-response": return ds(["Question", "Topic", "Status", "Sent", "Answered", "Days To Answer"], raw.questions.map((q) => [q.prompt ?? "", q.section ?? "", q.status, dayStr(q.sent_at), dayStr(q.answered_at),
      q.sent_at && q.answered_at ? daysBetween(q.sent_at.slice(0, 10), q.answered_at.slice(0, 10)) : ""]), [false, false, false, false, false, true]);
    case "docs": return ds(["Number", "Type", "Status", "Total"], raw.documents.filter((x) => x.doc_type !== "invoice").map((x) => [x.number ?? "", x.doc_type, x.status, m(x.total)]), [false, false, false, true]);
    case "fstatus": return ds(["Status", "Count"], d.findingsByStatus.map((p) => [p.label, p.value]), [false, true]);
    case "kpi-approval": return ds(["Finding", "Logged", "Decided", "Decision", "Days"], raw.findings.filter((f) => f.client_decided_at).map((f) => [f.title, dayStr(f.created_at), dayStr(f.client_decided_at), f.client_decision ?? "",
      f.created_at ? daysBetween(f.created_at.slice(0, 10), f.client_decided_at!.slice(0, 10)) : ""]), [false, false, false, false, true]);
    case "activity": return ds(["Date", "What", "Who"], d.activity.map((a) => [dayStr(a.when), a.title, a.sub]), [false, false, false]);
    case "meetings": return ds(["Date", "Meeting", "Minutes", "Status"], d.meetings.map((x) => [dayStr(x.when), x.title, x.minutes ?? "", x.status]), [false, false, true, false]);
  }
  return ds([], [], []);
}
const dayStr = (s: string | null | undefined) => (s ? s.slice(0, 10) : "");

/** A source's plain-language name for the builder (with app terms applied). */
export const sourceName = (s: SourceKey) => words(s);
