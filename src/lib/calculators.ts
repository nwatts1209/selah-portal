/**
 * Tools page calculators (approved mockup: design/mockups/calculators.html). Pure functions, shared by server and client.
 * Each calculator: color-coded input groups (whose numbers they are), KPI tiles, a breakdown, an optional side-by-side
 * comparison, and a one-line summary used when the result is saved to a company as a Recommended Solution.
 */

export type CalcDefaults = { cardRate: number; feePerBill: number; share: number; months: number; upfrontDiscount: number; companyShort: string };
export type Vals = Record<string, number | string>;
export type CalcInput = {
  key: string; label: string; unit: "$" | "%" | "#" | string; def: number | string | ((d: CalcDefaults) => number);
  options?: string[]; help: string; show?: (v: Vals) => boolean; step?: string;
};
export type CalcGroup = { kind: GroupKind; inputs: CalcInput[] };
export type Kpi = { title: string; value: string; color: string; sub?: string; back: string; group?: GroupKind };
export type CompareCol = { name: string; head: string; sub?: string; rows: [string, string][]; total: number; best?: boolean; sel?: boolean; pick?: Vals };
export type Result = {
  kpis: Kpi[]; rows: [string, string, boolean?][]; bar?: [number, string, string][]; how: string;
  /** For saving: one-line summary and the yearly dollar opportunity. */
  summary: string; annualValue: number | null;
  compare?: { title: string; note?: string; cols: CompareCol[] };
  /** Monthly cost today and after the change (Today vs After chart, comparisons of saved options). */
  monthly?: { now: number; after: number };
};
export type Calculator = {
  id: string; cat: "Bill Audits" | "Operations" | "Pricing"; icon: string; color: string; name: string; blurb: string; example: string;
  /** Engagement type that would deliver this result (for Recommended Solutions). Null = internal only. */
  suggests: string | null;
  info: { what: string; where: string; read: string };
  /** One-line "How It's Figured" formula. */
  formula?: string;
  groups: CalcGroup[];
  run: (v: Vals, d: CalcDefaults) => Result;
  /** Keep dependent inputs sensible after an input changes. */
  fix?: (v: Vals, changed: string) => Vals;
  /** Inputs drawn by a calculator's own panel instead of the plain field list. */
  custom?: "telecom";
  /** Turns inputs saved by an older version of the calculator into today's inputs. */
  migrate?: (saved: Vals) => Vals;
};

export type GroupKind = "them" | "cmp" | "after" | "terms" | "task" | "est" | "inv" | "pay" | "job" | "rates" | "soft" | "emp" | "offer";
export const GROUPS: Record<GroupKind, { color: string; label: string; note: string }> = {
  them: { color: "var(--sl-blue-soft)", label: "What They Pay Now", note: "From the customer: statements, bills, payroll." },
  cmp: { color: "var(--sl-yellow)", label: "What We're Comparing To", note: "The national average or a new provider's quote." },
  after: { color: "var(--sl-lime)", label: "After The Audit", note: "The new rates and money recovered." },
  terms: { color: "var(--sl-violet)", label: "Your Fee Terms", note: "Your pricing for this client." },
  task: { color: "var(--sl-blue-soft)", label: "The Task Today", note: "From the customer: who does it and how long it takes." },
  est: { color: "var(--sl-lime)", label: "Your Estimate", note: "Your judgment on what can improve." },
  inv: { color: "var(--sl-amber)", label: "The Investment", note: "What it costs." },
  pay: { color: "var(--sl-lime)", label: "The Payoff", note: "What it saves or earns." },
  job: { color: "var(--sl-blue-soft)", label: "The Work", note: "Your estimate of the job." },
  rates: { color: "var(--sl-violet)", label: "Your Rates", note: "What you charge and what your time costs." },
  soft: { color: "var(--sl-blue-soft)", label: "Their Software", note: "From billing pages and admin user lists." },
  emp: { color: "var(--sl-blue-soft)", label: "Their Employee", note: "From payroll and benefits records." },
  offer: { color: "var(--sl-violet)", label: "The Offer", note: "The retainer you'd propose and your normal rate." },
};

/* ---------- formatting ---------- */
const fin = (n: number) => (Number.isFinite(n) ? n : 0);
export const money = (n: number) => `${n < 0 ? "−" : ""}$${Math.abs(Math.round(fin(n))).toLocaleString("en-US")}`;
export const money2 = (n: number) => `${n < 0 ? "−" : ""}$${Math.abs(fin(n)).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
export const pct = (n: number, d = 2) => `${+fin(n).toFixed(d)}%`;
export const num = (n: number, d = 1) => (Number.isFinite(n) ? (+n.toFixed(d)).toLocaleString("en-US") : "—");
const N = (v: Vals, k: string) => { const x = Number(v[k]); return Number.isFinite(x) ? x : 0; };
const S = (v: Vals, k: string) => String(v[k] ?? "");
const lowestBest = (cols: CompareCol[]) => { const low = Math.min(...cols.map((c) => c.total)); cols.forEach((c) => (c.best = c.total === low && cols.some((o) => o.total > low))); return cols; };

export const BILL_AUDIT = "Bill & Vendor Cost Review";
export const OPS_AUDIT = "Operational Efficiency Audit";

export const CALCULATORS: Calculator[] = [
  /* ---------------- Bill audit savings & fee ---------------- */
  {
    id: "bill", cat: "Bill Audits", icon: "doc", color: "var(--sl-yellow)", name: "Bill Audit Savings & Fee", suggests: BILL_AUDIT,
    blurb: "What a client saves and what you earn under your fee terms.", example: "$964/mo saved → client keeps $14,332 over 24 months",
    info: {
      what: "Shows a prospect what a bill audit is worth to them and what you earn, using your fee terms.",
      where: "Monthly bill totals from their last few statements (before) and the new rates you negotiated or expect (after).",
      read: "Client Keeps is their savings after paying your share. Client ROI On Fees means: for every $1 they pay you, they save this many dollars.",
    },
    groups: [
      { kind: "them", inputs: [{ key: "was", label: "Current Monthly Bills", unit: "$", def: 3296, help: "What they pay per month today for the bills you're reviewing, added together." }] },
      { kind: "after", inputs: [
        { key: "now", label: "New Monthly Bills", unit: "$", def: 2332, help: "What those same bills will cost per month after the changes (or your best estimate)." },
        { key: "credits", label: "One-Time Refunds / Credits", unit: "$", def: 750, help: "One-time money recovered: refunds, billing-error credits, waived fees." },
      ] },
      { kind: "terms", inputs: [
        { key: "bills", label: "Bills Reviewed", unit: "#", def: 6, step: "1", help: "How many bills or services you review (phone, internet, merchant processing, waste…). Each one is charged the review fee." },
        { key: "feePer", label: "Review Fee Per Bill", unit: "$", def: (d) => d.feePerBill, help: "Your review fee for each bill or service reviewed. Default comes from Settings." },
        { key: "share", label: "Savings Share", unit: "%", def: (d) => d.share, help: "Your cut of the verified savings. Default comes from Settings (40%: the middle of the 30–50% other firms typically charge)." },
        { key: "months", label: "Share Period", unit: "months", def: (d) => d.months, step: "1", help: "How many months you collect your share. Default comes from Settings." },
        { key: "plan", label: "How They Pay", unit: "select", def: "monthly", options: ["monthly", "every 6 months", "up front"], help: "How often they pay your share: monthly, every 6 months, or all up front (gets the discount)." },
        { key: "pays", label: "Number Of Payments", unit: "#", def: (d) => d.months, step: "1", show: (v) => S(v, "plan") !== "up front",
          help: "How many payments to spread your share over. Fewer payments = bigger payments, paid off sooner. Monthly: up to the share period. Every 6 months: up to the number of 6-month periods." },
        { key: "disc", label: "Up-Front Discount", unit: "%", def: (d) => d.upfrontDiscount, show: (v) => S(v, "plan") === "up front", help: "Discount for paying the whole share up front." },
      ] },
    ],
    fix(v, k) {
      const months = Math.max(1, Math.round(N(v, "months"))), plan = S(v, "plan");
      const max = plan === "monthly" ? months : plan === "every 6 months" ? Math.ceil(months / 6) : 1;
      const pays = k === "plan" || k === "months" ? max : Math.min(max, Math.max(1, Math.round(N(v, "pays") || max)));
      return { ...v, pays };
    },
    run(v) {
      const mo = N(v, "was") - N(v, "now"), sh = N(v, "share") / 100, months = Math.max(1, Math.round(N(v, "months"))), plan = S(v, "plan");
      const base = mo * sh * months, cr = N(v, "credits") * sh, fee = Math.max(0, Math.round(N(v, "bills"))) * N(v, "feePer");
      const discOf = (p: string) => (p === "up front" ? base * N(v, "disc") / 100 : 0);
      const owedOf = (p: string) => base + cr - discOf(p);
      const maxOf = (p: string) => (p === "monthly" ? months : p === "every 6 months" ? Math.ceil(months / 6) : 1);
      const owed = owedOf(plan), disc = discOf(plan), max = maxOf(plan);
      const pays = plan === "up front" ? 1 : Math.min(max, Math.max(1, Math.round(N(v, "pays") || max))), each = owed / pays;
      const client = mo * months + N(v, "credits"), earn = owed + fee;
      const every = plan === "monthly" ? "month" : "6 months";
      const cols = lowestBest((["monthly", "every 6 months", "up front"] as const).map((p) => {
        const o = owedOf(p), n = p === plan && p !== "up front" ? pays : maxOf(p), saved = owedOf("monthly") - o;
        return { name: p === "monthly" ? "Monthly" : p === "every 6 months" ? "Every 6 Months" : "All Up Front", head: money(o + fee), sub: "total", total: o + fee, sel: p === plan, pick: { plan: p },
          rows: [["Payments", n === 1 ? `1 × ${money2(o)}` : `${n} × ${money2(o / n)}`], ["Savings share", money2(o)], ["Review fees", money2(fee)],
            ["Finished in", p === "up front" ? "Day one" : `${p === "monthly" ? n : n * 6} months`], ["Saves vs monthly", saved > 0.005 ? money2(saved) : "—"]] as [string, string][] };
      }));
      const up = cols[2], mon = cols[0];
      return {
        kpis: [
          { title: "Monthly Savings", value: money(mo), color: "var(--sl-lime)", sub: `${pct(mo / Math.max(1, N(v, "was")) * 100, 1)} lower`, back: "Current minus new monthly bills.", group: "after" },
          { title: `Client Keeps (${months} Mo)`, value: money(client - owed), color: "var(--sl-lime)", sub: `Of ${money(client)} saved`, back: "Total savings over the share period minus your savings share (before review fees)." },
          { title: "You Earn", value: money(earn), color: "var(--sl-yellow-ink)", sub: `Incl. ${money(fee)} review fees`, back: "Review fees (bills × fee per bill) + savings share for the period + share of credits − any up-front discount.", group: "terms" },
          { title: pays === 1 ? "One Payment" : "Each Payment", value: money2(each), color: "var(--sl-violet)", sub: pays === 1 ? (plan === "up front" ? "Paid up front" : "Single payment") : `${pays} payments, every ${every}`,
            back: `Savings share owed (${money2(owed)}) ÷ number of payments. Fewer payments means bigger payments, finished sooner.`, group: "terms" },
          { title: "Client ROI On Fees", value: `${num(client / Math.max(1, earn), 1)}×`, color: "var(--sl-blue-soft)", sub: "Savings ÷ fees", back: "For every $1 the client pays you, how many dollars they save over the period." },
        ],
        rows: [["Savings over " + months + " months", money2(mo * months)], ["One-time credits recovered", money2(N(v, "credits"))], [`Savings share (${pct(N(v, "share"), 1)} for ${months} months)`, money2(base)],
          ["Share of credits", money2(cr)], ...(disc ? [[`Up-front discount (${pct(N(v, "disc"), 1)})`, `−${money2(disc)}`] as [string, string]] : []), ["Savings share owed", money2(owed)],
          ["Paid as", pays === 1 ? "1 payment" : `${pays} payments of ${money2(each)}`], [`Review fees (${Math.round(N(v, "bills"))} bills × ${money2(N(v, "feePer"))})`, money2(fee)], ["Total you earn", money2(earn), true]],
        bar: [[client - owed, "var(--sl-lime)", "Client keeps"], [owed, "var(--sl-yellow)", "Your share"]],
        how: (pays < max && plan !== "up front" ? `Paying faster: ${pays} payments instead of ${max}. ` : "") + `After ${months} months the client keeps 100% of the savings: ${money(mo * 12)} every year.`,
        summary: `Bill audit: about ${money(mo)}/mo in savings (${money(mo * 12)}/yr)`, annualValue: mo * 12,
        compare: { title: "Compare Payment Options", note: up.total < mon.total ? `Paying up front saves them ${money2(mon.total - up.total)} (the ${pct(N(v, "disc"), 1)} discount) and it's done in one payment.` : "Set an up-front discount to reward paying in one payment.", cols },
      };
    },
  },

  /* ---------------- Merchant processing ---------------- */
  {
    id: "merchant", cat: "Bill Audits", icon: "money", color: "var(--sl-blue-soft)", name: "Merchant Processing Check", suggests: BILL_AUDIT,
    formula: "Fees Now − Fees At The Compare Rate (Sales × Rate + Per-Sale Fees + Monthly Fees)",
    blurb: "What a business really pays to take cards, compared with the national average or a processor's quote.", example: "3.41% effective vs 2.75% average → $1,188/yr",
    info: {
      what: "Shows what a business really pays to accept cards, and how much they'd save at the national average rate or with a specific processor's quote.",
      where: "One recent monthly merchant statement: total card sales, number of transactions, and either the total fees or their pricing (rate + per-sale fee + monthly fees). For a quote, the new processor's pricing sheet.",
      read: "Their Effective Rate is what they pay today, all fees included. The second tile is what you're comparing against. The difference, per month and per year, is the overpayment (or the savings from switching).",
    },
    groups: [
      { kind: "them", inputs: [
        { key: "vol", label: "Monthly Card Sales", unit: "$", def: 15000, help: "Total card sales for the month, before fees. On statements it's often 'Total Volume' or 'Amount Submitted'." },
        { key: "tx", label: "Transactions Per Month", unit: "#", def: 420, step: "1", help: "How many card sales they ran that month. Needed for per-sale fees." },
        { key: "curMode", label: "Their Current Cost", unit: "select", def: "statement total fees", options: ["statement total fees", "rate + per-sale fee"], help: "Pick 'statement total fees' if you have their statement (most accurate). Pick 'rate + per-sale fee' if you only know their pricing, like 2.9% + $0.30." },
        { key: "fees", label: "Total Monthly Fees", unit: "$", def: 511, show: (v) => S(v, "curMode") === "statement total fees", help: "Every fee on the statement added up: processing, monthly, PCI, gateway, equipment, statement fees." },
        { key: "curPct", label: "Their Rate", unit: "%", def: 2.9, show: (v) => S(v, "curMode") !== "statement total fees", help: "The percentage they pay on each sale (e.g. 2.9%)." },
        { key: "curPer", label: "Their Per-Sale Fee", unit: "$", def: 0.3, show: (v) => S(v, "curMode") !== "statement total fees", help: "The flat fee per sale on top of the percentage (e.g. $0.30). Enter 0 if none." },
        { key: "curMo", label: "Their Monthly Fees", unit: "$", def: 25, show: (v) => S(v, "curMode") !== "statement total fees", help: "Flat monthly fees: statement, PCI, gateway, terminal rental. Enter 0 if none." },
      ] },
      { kind: "cmp", inputs: [
        { key: "cmpMode", label: "Compare Against", unit: "select", def: "national average", options: ["national average", "a processor's quote"], help: "National average for a quick estimate. A processor's quote when you have real pricing from a new provider." },
        { key: "nat", label: "National Average Rate", unit: "%", def: (d) => d.cardRate, show: (v) => S(v, "cmpMode") === "national average", help: "A typical all-in rate for small businesses. It starts at your default from Settings; change it here for one-off comparisons." },
        { key: "qPct", label: "Quote: Rate", unit: "%", def: 2.6, show: (v) => S(v, "cmpMode") !== "national average", help: "The quote's percentage per sale." },
        { key: "qPer", label: "Quote: Per-Sale Fee", unit: "$", def: 0.1, show: (v) => S(v, "cmpMode") !== "national average", help: "The quote's flat fee per sale (e.g. $0.10). Enter 0 if none." },
        { key: "qMo", label: "Quote: Monthly Fees", unit: "$", def: 10, show: (v) => S(v, "cmpMode") !== "national average", help: "The quote's monthly fees (statement, PCI, gateway). Enter 0 if none." },
      ] },
    ],
    run(v) {
      const vol = N(v, "vol"), tx = N(v, "tx");
      const now = S(v, "curMode") === "statement total fees" ? N(v, "fees") : vol * N(v, "curPct") / 100 + tx * N(v, "curPer") + N(v, "curMo");
      const nat = vol * N(v, "nat") / 100, q = vol * N(v, "qPct") / 100 + tx * N(v, "qPer") + N(v, "qMo");
      const quote = S(v, "cmpMode") !== "national average", other = quote ? q : nat;
      const eff = now / Math.max(1, vol) * 100, eff2 = other / Math.max(1, vol) * 100, over = now - other, who = quote ? "the quote" : "the national average";
      const col = (name: string, cost: number, sub: string, pick: Vals | undefined, sel: boolean): CompareCol => ({ name, head: `${money(cost)}/mo`, sub, total: cost, pick, sel,
        rows: [["Effective rate", pct(cost / Math.max(1, vol) * 100)], ["Per year", money(cost * 12)], ["Per sale", money2(cost / Math.max(1, tx))],
          ["Vs today / yr", cost < now - 0.005 ? `Saves ${money((now - cost) * 12)}` : cost > now + 0.005 ? `Costs ${money((cost - now) * 12)} more` : "—"]] });
      return {
        kpis: [
          { title: "Their Effective Rate", value: pct(eff), color: eff > eff2 ? "var(--sl-red)" : "var(--sl-lime)", sub: `Vs ${pct(eff2)} ${quote ? "quote" : "average"}`, back: "Everything they pay ÷ card sales. This is the honest, all-in rate, not the advertised one.", group: "them" },
          { title: quote ? "Quote's Effective Rate" : "National Average", value: pct(eff2), color: "var(--sl-blue-soft)", sub: quote ? `${pct(N(v, "qPct"))} + ${money2(N(v, "qPer"))} + ${money(N(v, "qMo"))}/mo` : "Editable in Settings",
            back: quote ? "The quote's percentage, per-sale fee and monthly fees, all turned into one rate on their sales." : "A typical all-in rate for small businesses. Your default lives in Settings.", group: "cmp" },
          { title: over >= 0 ? "Overpaying / Mo" : "Already Below / Mo", value: money(Math.abs(over)), color: over >= 0 ? "var(--sl-amber)" : "var(--sl-lime)", sub: `Vs ${who}`, back: "What they pay now minus what they'd pay at the compare rate." },
          { title: over >= 0 ? "Overpaying / Yr" : "Already Below / Yr", value: money(Math.abs(over) * 12), color: over >= 0 ? "var(--sl-yellow-ink)" : "var(--sl-lime)", back: "Monthly difference × 12." },
          { title: "Cost Per Sale", value: money2(now / Math.max(1, tx)), color: "var(--sl-violet)", sub: `Avg sale ${money2(vol / Math.max(1, tx))}`, back: "What they pay ÷ number of transactions. Per-sale fees hit small tickets hardest.", group: "them" },
        ],
        rows: [["Card sales", money2(vol)],
          ...(S(v, "curMode") === "statement total fees" ? [["Fees they pay now (statement)", money2(now)]] as [string, string][]
            : [[`Their % (${pct(N(v, "curPct"))} of sales)`, money2(vol * N(v, "curPct") / 100)], [`Their per-sale fees (${tx} × ${money2(N(v, "curPer"))})`, money2(tx * N(v, "curPer"))], ["Their monthly fees", money2(N(v, "curMo"))], ["Fees they pay now", money2(now)]] as [string, string][]),
          ...(quote ? [[`Quote % (${pct(N(v, "qPct"))} of sales)`, money2(vol * N(v, "qPct") / 100)], [`Quote per-sale fees (${tx} × ${money2(N(v, "qPer"))})`, money2(tx * N(v, "qPer"))], ["Quote monthly fees", money2(N(v, "qMo"))]] as [string, string][] : []),
          [`Fees at ${who}`, money2(other)], ["Difference per month", money2(over)], ["Difference per year", money2(over * 12), true]],
        bar: over > 0 ? [[other, "var(--sl-blue-soft)", quote ? "Quote cost" : "Fair cost"], [over, "var(--sl-red)", "Overpaying"]] : undefined,
        how: quote ? "Comparing to a real quote, so the yearly difference is what switching would actually save (before any cancellation fee on their current contract)."
          : "Comparing to the national average gives a quick estimate. Got a quote from a new processor? Switch Compare Against to “a processor's quote” and enter its rate, per-sale fee and monthly fees.",
        summary: over > 0 ? `Card processing: ${pct(eff)} effective vs ${pct(eff2)} ${quote ? "quote" : "average"}, overpaying ≈ ${money(over * 12)}/yr` : `Card processing: ${pct(eff)} effective, already at or below ${quote ? "the quote" : "average"}`,
        annualValue: Math.max(0, over * 12), monthly: { now, after: Math.min(now, other) },
        compare: { title: "Compare Side By Side", note: "Click National Average or The Quote to compare against it in the results above.",
          cols: lowestBest([col("Today", now, "What they pay now", undefined, false), col("National Average", nat, `At ${pct(N(v, "nat"))}`, { cmpMode: "national average" }, !quote),
            col("The Quote", q, `${pct(N(v, "qPct"))} + ${money2(N(v, "qPer"))} + ${money(N(v, "qMo"))}/mo`, { cmpMode: "a processor's quote" }, quote)]) },
      };
    },
  },

  /* ---------------- Software seat waste ---------------- */
  {
    id: "seats", cat: "Bill Audits", icon: "layers", color: "var(--sl-violet)", name: "Software Seat Waste", suggests: BILL_AUDIT,
    formula: "(Seats Paid − Seats Used) × Price × Tools + Other Idle Licenses",
    blurb: "Licenses paid for but not used.", example: "25 seats, 18 used → $2,016/yr",
    info: { what: "Finds money spent on software licenses nobody uses.", where: "The software's billing page (seats paid) and its admin or user list (who logged in recently).", read: "Idle seats × price = waste. Removing them is usually the fastest win in an audit." },
    groups: [{ kind: "soft", inputs: [
      { key: "seats", label: "Seats Paid For", unit: "#", def: 25, step: "1", help: "How many licenses (users) they pay for." },
      { key: "used", label: "Seats Actually Used", unit: "#", def: 18, step: "1", help: "How many people actually use it. Count anyone who logged in within the last 60 days." },
      { key: "price", label: "Price Per Seat / Month", unit: "$", def: 24, help: "Cost per license per month." },
      { key: "tools", label: "Number Of Tools Like This", unit: "#", def: 1, step: "1", help: "If several tools have the same problem, enter how many to multiply the result." },
      { key: "other", label: "Other Idle Licenses / Mo", unit: "$", def: 0, help: "Monthly cost of other licenses nobody uses (e.g. 2 Adobe seats). Enter 0 if none." },
    ] }],
    run(v) {
      const idle = Math.max(0, N(v, "seats") - N(v, "used")), t = N(v, "tools"), oth = N(v, "other");
      const mo = idle * N(v, "price") * t + oth, now = N(v, "seats") * N(v, "price") * t + oth, rs = Math.min(now, N(v, "used") * N(v, "price") * t);
      return {
        kpis: [
          { title: "Idle Seats", value: num(idle * t, 0), color: "var(--sl-amber)", sub: `${pct(idle / Math.max(1, N(v, "seats")) * 100, 0)} unused`, back: "Seats paid minus seats used, across tools." },
          { title: "Waste / Mo", value: money(mo), color: "var(--sl-red)", back: "Idle seats × price." },
          { title: "Waste / Yr", value: money(mo * 12), color: "var(--sl-yellow-ink)", back: "Monthly waste × 12." },
        ],
        rows: [["Seats paid", num(N(v, "seats") * t, 0)], ["Seats used", num(N(v, "used") * t, 0)], ...(oth ? [["Other idle licenses / mo", money2(oth)]] as [string, string][] : []), ["Monthly cost now", money2(now)], ["Monthly cost right-sized", money2(rs)], ["Yearly savings", money2(mo * 12), true]],
        how: "Check admin consoles for last-login dates; anyone inactive 60+ days is usually safe to remove.",
        summary: `Software: ${num(idle * t, 0)} idle seats ≈ ${money(mo * 12)}/yr`, annualValue: mo * 12, monthly: { now, after: rs },
        compare: { title: "Today Vs Right-Sized", cols: lowestBest([
          { name: "Today", head: `${money(now)}/mo`, sub: `${num(N(v, "seats") * t, 0)} seats`, total: now, rows: [["Per year", money(now * 12)], ["Idle seats", num(idle * t, 0)]] },
          { name: "Right-Sized", head: `${money(rs)}/mo`, sub: `${num(N(v, "used") * t, 0)} seats`, total: rs, rows: [["Per year", money(rs * 12)], ["Saves / yr", money((now - rs) * 12)]] }]) },
      };
    },
  },

  /* ---------------- Telecom line audit ---------------- */
  // Approved mockup: design/mockups/telecom-line-audit.html. Current Plan (features with a Used check, one-time costs) →
  // New Rate (used features carry over, more can be added) → After The Audit summary. Lists are stored as JSON text.
  {
    id: "telecom", cat: "Bill Audits", icon: "phone", color: "var(--sl-yellow)", name: "Telecom Line Audit", suggests: BILL_AUDIT, custom: "telecom",
    blurb: "Today's lines and paid features vs. the new rate, with one-time costs.", example: "14 lines at $42 → 8 lines → $3,024/yr",
    formula: "Lines × Cost Per Line + Features (Per Line × Lines + Per Company)",
    info: { what: "Compares what the business pays for phone lines and add-ons today with the new rate after dropping unused lines and features.",
      where: "The phone bill (lines, cost per line, each paid feature) and the new quote or renegotiated plan.",
      read: "Check Used on features they actually use: those carry to the New Rate. Year One counts one-time costs (activation, buyouts, repairs, claims)." },
    groups: [
      { kind: "them", inputs: [
        { key: "paid", label: "Lines", unit: "#", def: 14, step: "1", help: "Lines on the bill today, including tablets, hotspots and old numbers." },
        { key: "cost", label: "Cost Per Line / Mo", unit: "$", def: 42, help: "Monthly cost of one line before add-ons." },
        { key: "curF", label: "Paid Features", unit: "list", def: "[]", help: "Add-ons on the bill. Check Used on the ones they use." },
        { key: "curO", label: "One-Time Costs", unit: "list", def: "[]", help: "One-time costs in the last 12 months: repairs, insurance claims, replacement phones." },
      ] },
      { kind: "cmp", inputs: [
        { key: "newLines", label: "Lines", unit: "#", def: 8, step: "1", help: "Lines on the new plan." },
        { key: "newCost", label: "Cost Per Line / Mo", unit: "$", def: 42, help: "Monthly cost of one line on the new plan." },
        { key: "newF", label: "Paid Features", unit: "list", def: "[]", help: "Features on the new plan. Used features from today carry over here." },
        { key: "newO", label: "One-Time Costs", unit: "list", def: "[]", help: "One-time costs to switch: activation, deposits, contract buyouts, phones." },
      ] },
    ],
    // Older version: { paid, used, cost, feat } → used lines become the New Rate; unused add-ons become an unused feature.
    migrate: (s) => ("curF" in s || !("used" in s || "feat" in s) ? s : {
      ...s, newLines: s.used ?? s.paid, newCost: s.cost,
      curF: JSON.stringify(Number(s.feat) > 0 ? [{ id: "legacy", title: "Unused Add-Ons", perLine: 0, perCo: Number(s.feat), used: false }] : []),
    }),
    fix: (v) => ({ ...v, newF: JSON.stringify(carryTelecom(telList<TelFeature>(v.curF), telList<TelFeature>(v.newF))) }),
    run(v) {
      const t = telecomTotals(v), mo = t.cur.mo - t.nw.mo, yr = mo * 12;
      const y1 = (t.cur.mo * 12 + t.cur.oneTime) - (t.nw.mo * 12 + t.nw.oneTime), pay = mo > 0 ? t.nw.oneTime / mo : null;
      return {
        kpis: [
          { title: "Monthly Savings", value: money(mo), color: mo >= 0 ? "var(--sl-lime)" : "var(--sl-red)", sub: `${money(t.cur.mo)} → ${money(t.nw.mo)}`, back: "Today's monthly total minus the new monthly total." },
          { title: "Year One", value: money(y1), color: "var(--sl-yellow-ink)", sub: `After ${money(t.nw.oneTime)} to switch`, back: "A year of savings, plus this year's one-time costs on the current plan, minus the one-time costs to switch." },
          { title: "Pays Back In", value: pay == null ? "—" : pay < 0.05 ? "Now" : `${num(pay, 1)} Mo`, color: "var(--sl-blue-soft)", back: "One-time costs to switch ÷ monthly savings." },
        ],
        rows: [["Today / mo", money2(t.cur.mo)], ["New / mo", money2(t.nw.mo)], ["One-time today (12 mo)", money2(t.cur.oneTime)], ["One-time to switch", money2(t.nw.oneTime)],
          ["Year one", money2(y1)], ["Yearly savings", money2(yr), true]],
        how: "Today counts every feature on the bill, used or not. The New Rate counts only what's in that box.",
        summary: `Telecom: ${num(t.cur.lines, 0)} → ${num(t.nw.lines, 0)} lines ≈ ${money(yr)}/yr`, annualValue: yr, monthly: { now: t.cur.mo, after: t.nw.mo },
      };
    },
  },

  /* ---------------- Vendor contract renewal ---------------- */
  {
    id: "renewal", cat: "Bill Audits", icon: "refresh", color: "var(--sl-amber)", name: "Vendor Contract Renewal", suggests: BILL_AUDIT,
    blurb: "Auto-renew price vs. a renegotiated market price.", example: "$9,600/yr + 8% vs $7,740 market → $2,628/yr",
    formula: "Current Cost × (1 + Renewal Increase) − Market Price",
    info: { what: "Shows what letting a contract auto-renew costs compared with renegotiating or switching at market price.", where: "The contract (current yearly cost, renewal increase, renewal date) and a competing quote or market price.",
      read: "The difference is what renegotiating saves each year. Decide By is when notice is usually due (about a month before renewal)." },
    groups: [
      { kind: "them", inputs: [
        { key: "cur", label: "Current Cost / Yr", unit: "$", def: 9600, help: "What the contract costs per year today." },
        { key: "inc", label: "Renewal Increase", unit: "%", def: 8, help: "The price increase written into the contract at renewal. Enter 0 if none." },
        { key: "mo", label: "Months Until Renewal", unit: "mo", def: 3, step: "1", help: "How many months until the contract renews on its own." },
      ] },
      { kind: "cmp", inputs: [{ key: "mkt", label: "Market Price / Yr", unit: "$", def: 7740, help: "A competing quote, or what similar businesses pay per year." }] },
    ],
    run(v) {
      const renew = N(v, "cur") * (1 + N(v, "inc") / 100), mkt = N(v, "mkt"), yr = Math.max(0, renew - mkt), m = Math.round(N(v, "mo"));
      return {
        kpis: [
          { title: "Auto-Renew Price", value: money(renew), color: "var(--sl-red)", sub: "Per year", back: "Current cost × (1 + renewal increase)." },
          { title: "Savings / Yr", value: money(yr), color: "var(--sl-yellow-ink)", sub: `Vs ${money(mkt)} market`, back: "Auto-renew price minus market price." },
          { title: "Decide By", value: m > 1 ? `${m - 1} Mo` : "Now", color: "var(--sl-amber)", sub: `Renews in ${m} months`, back: "Notice is usually due about a month before renewal." },
        ],
        rows: [["Auto-renew price", `${money(renew)}/yr`], ["Decide by", m > 1 ? `${m - 1} months` : "Now"], ["Per month", money2(yr / 12)], ["Yearly savings", money2(yr), true]],
        how: "Put the notice date on the calendar. Many contracts need written notice 30–90 days before they renew.",
        summary: `Contract renewal: ${money(renew)}/yr on auto-renew vs ${money(mkt)} market ≈ ${money(yr)}/yr`, annualValue: yr, monthly: { now: renew / 12, after: Math.min(renew, mkt) / 12 },
      };
    },
  },

  /* ---------------- True cost of an employee ---------------- */
  {
    id: "loaded", cat: "Operations", icon: "user", color: "var(--sl-lime)", name: "True Cost Of An Employee", suggests: null,
    blurb: "Fully loaded hourly cost: wages plus taxes, benefits and overhead.", example: "$22/hr wage → $31.82/hr true cost",
    info: { what: "Shows what an employee really costs per hour, beyond their wage.", where: "Payroll records: wage, employer tax %, benefits cost; plus a rough share of overhead (equipment, software, space).", read: "Use Loaded Cost / Hour in the other calculators (Time Lost, ROI). The wage alone understates the cost of wasted time." },
    groups: [{ kind: "emp", inputs: [
      { key: "wage", label: "Hourly Wage", unit: "$", def: 22, help: "What the employee earns per hour." },
      { key: "hrs", label: "Paid Hours Per Year", unit: "hrs", def: 2080, step: "1", help: "Paid hours per year. Full-time is about 2,080." },
      { key: "tax", label: "Payroll Taxes", unit: "%", def: 10, help: "Employer payroll taxes (Social Security, Medicare, unemployment). About 8–12% is typical." },
      { key: "ben", label: "Benefits Per Month", unit: "$", def: 450, help: "What the company pays per month for health insurance, retirement match and similar benefits for this person." },
      { key: "over", label: "Other Overhead Per Year", unit: "$", def: 2500, help: "Yearly cost of their equipment, software, phone, space and similar. A rough guess is fine." },
      { key: "prod", label: "Productive Hours Share", unit: "%", def: 85, help: "Share of paid hours actually spent working, after PTO, holidays, breaks and meetings. About 80–90% is typical." },
    ] }],
    run(v) {
      const base = N(v, "wage") * N(v, "hrs"), tax = base * N(v, "tax") / 100, ben = N(v, "ben") * 12, tot = base + tax + ben + N(v, "over");
      const hr = tot / Math.max(1, N(v, "hrs")), phr = tot / Math.max(1, N(v, "hrs") * N(v, "prod") / 100);
      return {
        kpis: [
          { title: "Loaded Cost / Hour", value: money2(hr), color: "var(--sl-yellow-ink)", sub: `${num(hr / Math.max(0.01, N(v, "wage")), 2)}× wage`, back: "Total yearly cost ÷ paid hours." },
          { title: "Cost / Productive Hour", value: money2(phr), color: "var(--sl-amber)", sub: `At ${pct(N(v, "prod"), 0)} productive`, back: "Total cost ÷ hours actually spent working (minus PTO, breaks, meetings)." },
          { title: "Total Yearly Cost", value: money(tot), color: "var(--sl-blue-soft)", back: "Wages + taxes + benefits + overhead." },
        ],
        rows: [["Wages", money2(base)], ["Payroll taxes", money2(tax)], ["Benefits", money2(ben)], ["Other overhead", money2(N(v, "over"))], ["Total", money2(tot), true]],
        bar: [[base, "var(--sl-blue-soft)", "Wages"], [tax, "var(--sl-violet)", "Taxes"], [ben, "var(--sl-lime)", "Benefits"], [N(v, "over"), "var(--sl-amber)", "Overhead"]],
        how: "Use the loaded cost (not the wage) in the time-waste and ROI calculators.",
        summary: `Loaded labor cost: ${money2(hr)}/hr (${money2(phr)} per productive hour)`, annualValue: null,
      };
    },
  },

  /* ---------------- Time lost to a process ---------------- */
  {
    id: "waste", cat: "Operations", icon: "clock", color: "var(--sl-amber)", name: "Time Lost To A Process", suggests: OPS_AUDIT,
    formula: "People × Hours / Week × Weeks × Loaded Cost × Time Cut",
    blurb: "What a slow or manual task really costs per year.", example: "6 people × 3 hrs/wk → $31,104/yr",
    info: { what: "Puts a dollar figure on a slow, manual or repeated task.", where: "Ask on the discovery call: who does this task, how many hours a week it takes, and how many people do it.", read: "Cost / Yr is what the task costs today. Savings If Fixed is what a better process would give back." },
    groups: [
      { kind: "task", inputs: [
        { key: "people", label: "People Doing It", unit: "#", def: 6, step: "1", help: "How many people spend time on this task." },
        { key: "hrs", label: "Hours Per Person Per Week", unit: "hrs", def: 3, help: "Hours each person spends on it per week." },
        { key: "rate", label: "Loaded Cost Per Hour", unit: "$", def: 36, help: "Loaded cost per hour. Get it from the True Cost Of An Employee calculator, not just the wage." },
        { key: "weeks", label: "Working Weeks Per Year", unit: "wks", def: 48, step: "1", help: "Weeks worked per year after vacation and holidays. About 48 is typical." },
      ] },
      { kind: "est", inputs: [
        { key: "cut", label: "Time We Can Cut", unit: "%", def: 60, help: "How much of that time a better process or tool would remove. Be conservative: 40–60%." },
        { key: "fixCost", label: "One-Time Cost To Fix", unit: "$", def: 0, help: "What the fix costs once (software setup, training). Used for payback. Enter 0 if none." },
      ] },
    ],
    run(v) {
      const hrs = N(v, "people") * N(v, "hrs") * N(v, "weeks"), cost = hrs * N(v, "rate"), sv = cost * N(v, "cut") / 100, after = cost - sv;
      return {
        kpis: [
          { title: "Hours Lost / Yr", value: num(hrs, 0), color: "var(--sl-amber)", sub: `${num(hrs / 2080, 1)} full-time people`, back: "People × hours/week × weeks.", group: "task" },
          { title: "Cost / Yr", value: money(cost), color: "var(--sl-red)", back: "Hours × loaded cost per hour.", group: "task" },
          { title: "Savings If Fixed", value: money(sv), color: "var(--sl-lime)", sub: `Cut ${pct(N(v, "cut"), 0)}`, back: "Cost × share of time a better process removes.", group: "est" },
          { title: "Hours Freed / Wk", value: num(N(v, "people") * N(v, "hrs") * N(v, "cut") / 100, 1), color: "var(--sl-blue-soft)", sub: "Across the team", back: "Weekly hours given back.", group: "est" },
        ],
        rows: [["Weekly hours", num(N(v, "people") * N(v, "hrs"), 1)], ["Yearly hours", num(hrs, 0)], ["Yearly cost", money2(cost)],
          ...(N(v, "fixCost") > 0 ? [["One-time cost to fix", money2(N(v, "fixCost"))], ["Payback", sv > 0 ? `${Math.max(1, Math.ceil(N(v, "fixCost") / (sv / 12)))} months` : "Never"], ["First-year net", money2(sv - N(v, "fixCost"))]] as [string, string][] : []),
          [`Savings at ${pct(N(v, "cut"), 0)} reduction`, money2(sv), true]],
        how: "Great for discovery calls: ask how long a task takes, how often, and who does it.",
        summary: `Manual process: ${num(hrs, 0)} hrs/yr (${money(cost)}/yr); fixing it ≈ ${money(sv)}/yr`, annualValue: sv, monthly: { now: cost / 12, after: after / 12 },
        compare: { title: "Today Vs After The Fix", cols: lowestBest([
          { name: "Today", head: `${money(cost)}/yr`, sub: `${num(hrs, 0)} hours a year`, total: cost, rows: [["Hours / week", num(N(v, "people") * N(v, "hrs"), 1)], ["Per month", money(cost / 12)]] },
          { name: "After The Fix", head: `${money(after)}/yr`, sub: `${num(hrs * (1 - N(v, "cut") / 100), 0)} hours a year`, total: after, rows: [["Hours / week", num(N(v, "people") * N(v, "hrs") * (1 - N(v, "cut") / 100), 1)], ["Saves / yr", money(sv)]] }]) },
      };
    },
  },

  /* ---------------- ROI & payback ---------------- */
  {
    id: "roi", cat: "Operations", icon: "target", color: "var(--sl-blue-soft)", name: "ROI & Payback", suggests: OPS_AUDIT,
    blurb: "Is a new tool, hire or project worth it? Payback and multi-year return.", example: "$8k + $300/mo vs $1,400/mo saved → 7.3 mo",
    info: { what: "Answers 'is this worth it?' for a new tool, hire or project.", where: "The quote for the new thing (one-time and monthly cost) and your estimate of what it saves or earns each month.", read: "Payback is how many months until it has paid for itself. Under 12 months is usually an easy yes." },
    groups: [
      { kind: "inv", inputs: [
        { key: "one", label: "One-Time Cost", unit: "$", def: 8000, help: "Upfront cost: setup, purchase price, training, implementation." },
        { key: "mcost", label: "Ongoing Cost Per Month", unit: "$", def: 300, help: "Ongoing monthly cost: subscription, maintenance, payroll for a hire." },
      ] },
      { kind: "pay", inputs: [
        { key: "msave", label: "Savings / New Profit Per Month", unit: "$", def: 1400, help: "Money saved or new profit per month because of it. Use Time Lost or other calculators to estimate." },
        { key: "years", label: "Years To Measure", unit: "yrs", def: 3, step: "1", help: "How many years to measure the total return over." },
      ] },
    ],
    run(v) {
      const net = N(v, "msave") - N(v, "mcost"), pay = net > 0 ? N(v, "one") / net : Infinity, yrs = Math.max(1, N(v, "years"));
      const tot = net * 12 * yrs - N(v, "one"), roi = tot / Math.max(1, N(v, "one") + N(v, "mcost") * 12 * yrs) * 100;
      return {
        kpis: [
          { title: "Payback", value: Number.isFinite(pay) ? `${num(pay, 1)} Mo` : "Never", color: "var(--sl-yellow-ink)", sub: "To earn back the cost", back: "One-time cost ÷ net monthly gain." },
          { title: "Net Gain / Mo", value: money(net), color: net > 0 ? "var(--sl-lime)" : "var(--sl-red)", back: "Savings minus ongoing cost.", group: "pay" },
          { title: `${yrs}-Year Return`, value: money(tot), color: tot > 0 ? "var(--sl-lime)" : "var(--sl-red)", sub: `ROI ${pct(roi, 0)}`, back: "Net gain over the period minus the one-time cost." },
        ],
        rows: [[`Gain over ${yrs} yrs`, money2(N(v, "msave") * 12 * yrs)], [`Ongoing cost over ${yrs} yrs`, money2(N(v, "mcost") * 12 * yrs)], ["One-time cost", money2(N(v, "one"))], ["Net return", money2(tot), true]],
        how: "Simple payback, no interest. Good enough for most small-business decisions.",
        summary: `ROI: payback ${Number.isFinite(pay) ? `${num(pay, 1)} months` : "never"}, ${yrs}-year return ${money(tot)}`, annualValue: net > 0 ? net * 12 : null,
      };
    },
  },

  /* ---------------- Engagement pricing (internal) ---------------- */
  {
    id: "price", cat: "Pricing", icon: "tag", color: "var(--sl-yellow)", name: "Engagement Pricing", suggests: null,
    blurb: "Price a fixed-fee engagement from hours and your target rate. Internal only.", example: "40 hrs × $150 + 15% buffer → $6,900",
    info: { what: "Helps you set a fixed fee for an engagement. Internal only; never shown to clients.", where: "Your estimate of the hours, your target rate, and any expenses (travel, software, subcontractors).", read: "Suggested Fee is what to put on the proposal. Margin shows how much of the fee is profit after your own cost." },
    groups: [
      { kind: "job", inputs: [
        { key: "hrs", label: "Estimated Hours", unit: "hrs", def: 40, help: "Your best estimate of hours to do the work." },
        { key: "buf", label: "Scope Buffer", unit: "%", def: 15, help: "Extra padding for surprises and scope creep. 10–20% is common for fixed fees." },
        { key: "exp", label: "Expenses", unit: "$", def: 0, help: "Costs you pass through: travel, tools, subcontractors." },
      ] },
      { kind: "rates", inputs: [
        { key: "rate", label: "Target Hourly Rate", unit: "$", def: 150, help: "What you want to earn per hour." },
        { key: "cost", label: "Your Cost Per Hour", unit: "$", def: 45, help: "What an hour of your time costs you (your own pay plus business overhead). Used only to show margin." },
      ] },
    ],
    run(v) {
      const fee = N(v, "hrs") * N(v, "rate") * (1 + N(v, "buf") / 100) + N(v, "exp"), c = N(v, "hrs") * N(v, "cost") + N(v, "exp"), mg = (fee - c) / Math.max(1, fee) * 100;
      return {
        kpis: [
          { title: "Suggested Fee", value: money(Math.round(fee / 50) * 50), color: "var(--sl-yellow-ink)", sub: "Rounded to $50", back: "Hours × rate × (1 + buffer) + expenses.", group: "rates" },
          { title: "Margin", value: pct(mg, 0), color: "var(--sl-lime)", sub: `${money(fee - c)} profit`, back: "(Fee − cost) ÷ fee. Internal only.", group: "rates" },
          { title: "Effective Rate", value: money2(fee / Math.max(1, N(v, "hrs") * (1 + N(v, "buf") / 100))), color: "var(--sl-blue-soft)", sub: "If buffer is used", back: "Fee ÷ hours including the buffer." },
        ],
        rows: [["Base (hours × rate)", money2(N(v, "hrs") * N(v, "rate"))], ["Buffer", money2(N(v, "hrs") * N(v, "rate") * N(v, "buf") / 100)], ["Expenses", money2(N(v, "exp"))], ["Fee", money2(fee), true]],
        how: "Never shown to clients. Use it to set the fee on a proposal.",
        summary: `Pricing: suggested fee ${money(Math.round(fee / 50) * 50)} (${pct(mg, 0)} margin)`, annualValue: null,
      };
    },
  },

  /* ---------------- Retainer vs hourly ---------------- */
  {
    id: "retainer", cat: "Pricing", icon: "refresh", color: "var(--sl-violet)", name: "Retainer Vs Hourly", suggests: null,
    blurb: "Compare a monthly retainer to billing by the hour.", example: "$2,000/mo for ~15 hrs = $133/hr",
    info: { what: "Compares a monthly retainer to billing the same work by the hour.", where: "The retainer amount you're considering and how many hours a month you expect the client to use.", read: "If Effective Rate is at or above your normal rate, the retainer pays at least as well as hourly." },
    groups: [
      { kind: "offer", inputs: [
        { key: "ret", label: "Monthly Retainer", unit: "$", def: 2000, help: "The flat monthly amount the client would pay." },
        { key: "rate", label: "Normal Hourly Rate", unit: "$", def: 150, help: "Your normal hourly rate." },
      ] },
      { kind: "est", inputs: [{ key: "hrs", label: "Expected Hours Per Month", unit: "hrs", def: 15, help: "Hours per month you expect the client to use." }] },
    ],
    run(v) {
      const eff = N(v, "ret") / Math.max(1, N(v, "hrs")), hourly = N(v, "hrs") * N(v, "rate"), diff = N(v, "ret") - hourly;
      return {
        kpis: [
          { title: "Effective Rate", value: money2(eff), color: eff >= N(v, "rate") ? "var(--sl-lime)" : "var(--sl-amber)", sub: `Vs ${money2(N(v, "rate"))} normal`, back: "Retainer ÷ expected hours." },
          { title: "Hourly Equivalent", value: money(hourly), color: "var(--sl-blue-soft)", sub: "Per month", back: "Expected hours × normal rate." },
          { title: "Difference", value: money(diff), color: diff >= 0 ? "var(--sl-lime)" : "var(--sl-red)", sub: diff >= 0 ? "Retainer earns more" : "Client saves", back: "Retainer minus hourly equivalent." },
        ],
        rows: [["Retainer", money2(N(v, "ret"))], ["Hourly equivalent", money2(hourly)], ["Break-even hours", num(N(v, "ret") / Math.max(1, N(v, "rate")), 1), true]],
        how: "Above break-even hours, the retainer is a discount for the client.",
        summary: `Retainer ${money(N(v, "ret"))}/mo ≈ ${money2(eff)}/hr at ${num(N(v, "hrs"), 1)} hrs`, annualValue: null,
        compare: { title: "Retainer Vs Hourly", note: N(v, "ret") >= hourly ? "The retainer earns you at least as much as hourly at these hours." : "At these hours the retainer is a discount for the client.", cols: [
          { name: "Retainer", head: `${money(N(v, "ret"))}/mo`, sub: `≈ ${money2(eff)}/hr`, total: N(v, "ret"), rows: [["Per year", money(N(v, "ret") * 12)], ["Predictable", "Same every month"]] },
          { name: "Hourly", head: `${money(hourly)}/mo`, sub: `${num(N(v, "hrs"), 1)} hrs × ${money2(N(v, "rate"))}`, total: hourly, rows: [["Per year", money(hourly * 12)], ["Predictable", "Varies with hours"]] }] },
      };
    },
  },
];

/* ---------- Telecom lists (features and one-time costs) ---------- */
export type TelFeature = { id: string; title: string; desc?: string; perLine: number; perCo: number; used?: boolean; from?: string; priced?: boolean };
export type TelCost = { id: string; title: string; amt: number };
/** A list input (stored as JSON text) → its items. Bad or missing text → []. */
export function telList<T>(x: unknown): T[] {
  if (Array.isArray(x)) return x as T[];
  try { const a = JSON.parse(String(x ?? "[]")); return Array.isArray(a) ? a : []; } catch { return []; }
}
/**
 * Used features from today appear on the New Rate; dropped ones leave it. A carried feature keeps today's price until a
 * new price is typed on the New Rate (`priced`).
 */
export function carryTelecom(cur: TelFeature[], nw: TelFeature[]): TelFeature[] {
  const added = nw.filter((f) => !f.from);
  const carried = cur.filter((f) => f.used).map((k) => {
    const had = nw.find((f) => f.from === k.id);
    if (had) return had.priced ? { ...had, title: k.title, desc: k.desc } : { ...had, title: k.title, desc: k.desc, perLine: k.perLine, perCo: k.perCo };
    return { id: `n-${k.id}`, from: k.id, title: k.title, desc: k.desc, perLine: k.perLine, perCo: k.perCo };
  });
  return [...carried, ...added];
}
export const featureCost = (f: TelFeature, lines: number) => (Number(f.perLine) || 0) * lines + (Number(f.perCo) || 0);
/** Monthly and one-time totals for Today and the New Rate. */
export function telecomTotals(v: Vals) {
  const side = (lines: number, cost: number, f: TelFeature[], o: TelCost[]) => {
    const feats = f.reduce((a, x) => a + featureCost(x, lines), 0);
    return { lines, cost, base: lines * cost, feats, mo: lines * cost + feats, oneTime: o.reduce((a, x) => a + (Number(x.amt) || 0), 0), features: f, costs: o };
  };
  const curF = telList<TelFeature>(v.curF);
  return {
    cur: side(N(v, "paid"), N(v, "cost"), curF, telList<TelCost>(v.curO)),
    nw: side(N(v, "newLines"), N(v, "newCost"), carryTelecom(curF, telList<TelFeature>(v.newF)), telList<TelCost>(v.newO)),
  };
}
/** Inputs kept as text (picked options and lists), not parsed as numbers. */
export const isTextInput = (i: CalcInput) => i.unit === "select" || i.unit === "list";

export const CALC_CATS = ["Bill Audits", "Operations", "Pricing"] as const;
export const calcById = (id: string) => CALCULATORS.find((c) => c.id === id);
export const allInputs = (c: Calculator) => c.groups.flatMap((g) => g.inputs);

/** How a number input is drawn (NumberField): $ in a tab on the left, other units on the right, box sized for the figure. */
export function inputBox(i: CalcInput, ofMax?: number | null): { prefix?: "$"; suffix?: string; size: "count" | "pct" | "money" | "big" } {
  const def = typeof i.def === "number" ? i.def : 0;
  if (i.unit === "$") return { prefix: "$", size: def >= 10000 || /^(vol|cur|mkt|one|over|was|now|fees)$/.test(i.key) ? "big" : "money" };
  if (i.unit === "%") return { suffix: "%", size: "pct" };
  if (ofMax) return { suffix: `of ${ofMax}`, size: "count" };
  if (i.unit === "#") return { size: "count" };
  return { suffix: i.unit, size: "count" };
}

/** Starting values for a calculator, using the company defaults from Settings. */
export function startValues(c: Calculator, d: CalcDefaults, saved?: Vals | null): Vals {
  const v: Vals = {};
  for (const i of allInputs(c)) v[i.key] = typeof i.def === "function" ? i.def(d) : i.def;
  const s = saved && c.migrate ? c.migrate(saved) : saved;
  if (s) for (const [k, x] of Object.entries(s)) if (k in v) v[k] = x;
  return c.fix ? c.fix(v, "init") : v;
}
