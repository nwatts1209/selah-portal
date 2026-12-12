/**
 * Engagement Calculators tab: which calculators show, how their inputs are prefilled from the company profile,
 * Discovery answers and bills, and small display helpers. Pure (no database, no React). Formulas live in the shared
 * engine (src/lib/calculators.ts); nothing here re-does the math.
 */
import { allInputs, calcById, money, startValues, telList, type CalcDefaults, type CalcInput, type Calculator, type Vals } from "@/lib/calculators";

/** The calculators on an engagement, in the order of the approved mockup. */
export const ENGAGEMENT_CALCS = ["telecom", "merchant", "seats", "waste", "renewal"] as const;
/** Other names used in links (`?tab=calculators&calc=labor`, from the mockup / Discovery "Open Calculator"). */
export const CALC_ALIAS: Record<string, string> = { labor: "waste", time: "waste", roi_labor: "waste", seat: "seats", software: "seats", card: "merchant", phone: "telecom", contract: "renewal" };
/** A link's calc key → one of the engagement calculators (null when unknown). */
export function resolveCalcKey(k: string | null | undefined): string | null {
  if (!k) return null;
  const key = CALC_ALIAS[k.toLowerCase()] ?? k.toLowerCase();
  return (ENGAGEMENT_CALCS as readonly string[]).includes(key) ? key : null;
}
export const engagementCalcs = (): Calculator[] => ENGAGEMENT_CALCS.map((k) => calcById(k)).filter((c): c is Calculator => !!c);

/** Finding category for each calculator (Findings tab, Savings Found). */
export const CALC_CATEGORY: Record<string, string> = {
  telecom: "Telecom", merchant: "Merchant Processing", seats: "Software", waste: "Operations", renewal: "Vendor Contracts",
  bill: "Bills", roi: "Operations", loaded: "Operations",
};
/** What the client is picking ("Pick Your Phone Plan"). */
export const CALC_TOPIC: Record<string, string> = {
  telecom: "Phone Plan", merchant: "Card Processor", seats: "Software Plan", waste: "Process Option", renewal: "Contract Option",
};
export const topicOf = (calcKey: string) => CALC_TOPIC[calcKey] ?? "Option";

/* ---------- numbers ---------- */
/** Any stored answer → a number ("$1,200", "3.15%", 14, {value: 8}). NaN when it isn't one. */
export function toNum(v: unknown): number {
  if (typeof v === "number") return v;
  if (v && typeof v === "object" && "value" in (v as Record<string, unknown>)) return toNum((v as { value: unknown }).value);
  if (typeof v !== "string") return NaN;
  const s = v.replace(/[,$%\s]/g, "");
  return /^-?\d+(\.\d+)?$/.test(s) ? Number(s) : NaN;
}
const trim2 = (n: number) => (Number.isInteger(n) ? n.toLocaleString("en-US") : (+n.toFixed(2)).toLocaleString("en-US"));

/** An input value as people read it: $1,200 · 3.15% · 14 · 3 mo. */
export function fmtInput(i: Pick<CalcInput, "unit">, v: unknown): string {
  if (i.unit === "select") return String(v ?? "—");
  if (i.unit === "list") { const n = telList(v).length; return n ? `${n} ${n === 1 ? "item" : "items"}` : "None"; }
  const n = toNum(v);
  if (!Number.isFinite(n)) return "—";
  if (i.unit === "$") return n % 1 ? `$${n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : money(n);
  if (i.unit === "%") return `${trim2(n)}%`;
  if (i.unit === "#") return trim2(n);
  return `${trim2(n)} ${i.unit}`;
}

/** Runs a calculator on saved or typed inputs (filling any missing input with its default). */
export function runCalc(calc: Calculator, inputs: Vals, d: CalcDefaults) {
  const v = startValues(calc, d, inputs);
  const r = calc.run(v, d);
  const now = r.monthly?.now ?? 0, after = r.monthly?.after ?? now;
  const yearly = r.annualValue ?? Math.max(0, now - after) * 12;
  return { values: v, result: r, now, after, monthlySavings: Math.max(0, now - after), yearly: Math.max(0, yearly) };
}

/** Internal-only "Your 25% Share" percent: the engagement's contingency %, else its savings terms, else Settings. */
export function sharePct(engagementPct: number | null | undefined, termsPct: number | null | undefined, fallback: number): number {
  for (const x of [engagementPct, termsPct]) if (x != null && Number.isFinite(Number(x)) && Number(x) > 0) return Number(x);
  return fallback;
}

/** A telecom quote's facts come from its New Rate (lines, cost per line); the Current plan's from today's. */
const telecomKey = (calcKey: string, k: string, inputs: Vals, isBase: boolean) =>
  calcKey !== "telecom" || isBase || !("newLines" in inputs) ? k : k === "paid" ? "newLines" : k === "cost" ? "newCost" : k;

/** Key facts shown on a client choice card ("8 lines · $35/line"). Client-safe: inputs only, never fees. */
export function clientFacts(calcKey: string, inputs: Vals, isBase = true): string {
  const n = (k: string) => toNum(inputs[telecomKey(calcKey, k, inputs, isBase)]);
  const ok = (x: number) => Number.isFinite(x);
  switch (calcKey) {
    case "telecom": return [ok(n("paid")) ? `${trim2(n("paid"))} ${n("paid") === 1 ? "line" : "lines"}` : "", ok(n("cost")) ? `${money(n("cost"))}/line` : ""].filter(Boolean).join(" · ");
    case "seats": return [ok(n("seats")) ? `${trim2(n("seats"))} seats` : "", ok(n("price")) ? `${money(n("price"))}/seat` : ""].filter(Boolean).join(" · ");
    case "merchant": return ok(n("qPct")) && inputs.cmpMode === "a processor's quote" ? `${trim2(n("qPct"))}% + ${money(n("qPer"))}/sale` : ok(n("curPct")) ? `${trim2(n("curPct"))}% per sale` : "";
    case "renewal": return ok(n("cur")) ? `${money(n("cur"))}/yr today` : "";
    default: {
      const c = calcById(calcKey);
      return c ? allInputs(c).slice(0, 2).map((i) => `${i.label}: ${fmtInput(i, inputs[i.key])}`).join(" · ") : "";
    }
  }
}

/* ---------- prefill ---------- */
export type DiscoveryAnswer = { prompt: string; saves_to: string | null; value: unknown; unit: string | null; field_type: string };
export type BillRow = { vendor: string; category: string | null; was_monthly: number };
export type PrefillCtx = { answers: DiscoveryAnswer[]; employeeCount?: number | null; bills?: BillRow[] };
export type PrefillHit = { value: number; source: string };
export type Prefill = Record<string, PrefillHit>;

/** Per calculator, per input (checked in this order): what a Discovery question about it looks like. */
const RULES: Record<string, [string, RegExp[]][]> = {
  telecom: [
    ["newLines", [/\blines?\b.*\b(in use|active|used|actually use)/i, /\b(active|in use|used)\b.*\blines?\b/i]],
    ["paid", [/\blines?\b.*\b(billed|paid|pay for|on the bill|total)\b/i, /\b(billed|paid|total)\b.*\blines?\b/i, /how many (phone |mobile |cell |wireless )?lines/i]],
    ["cost", [/(cost|price) per line/i, /per[- ]line/i]],
  ],
  merchant: [
    ["vol", [/(card|credit card) (sales|volume)/i, /(processing|monthly card|monthly) volume/i]],
    ["tx", [/transactions?/i]],
    ["curPct", [/effective rate/i, /processing rate/i]],
    ["fees", [/(processing|merchant|card|statement).*fees?/i, /total.*fees/i]],
  ],
  seats: [
    ["used", [/\b(seats?|licen[cs]es?|users?)\b.*\b(active|in use|used|sign|log)/i, /\b(active|in use)\b.*\b(seats?|licen[cs]es?|users?)/i]],
    ["seats", [/\b(seats?|licen[cs]es?)\b.*\b(paid|billed|purchased|total|pay for)\b/i, /\b(paid|billed|purchased)\b.*\b(seats?|licen)/i, /how many (seats|licen[cs]es)/i]],
    ["price", [/(cost|price) per (seat|licen|user)/i, /per[- ](seat|user|licen)/i]],
    ["other", [/idle licen|other licen|unused (software|subscriptions?)/i]],
  ],
  waste: [
    ["people", [/how many (people|staff|employees)/i, /\b(people|staff|employees)\b.*\b(affected|doing|involved|work on)/i]],
    ["hrs", [/hours?\b.*\b(week|lost|spent)/i]],
    ["rate", [/loaded|hourly (cost|rate|wage)|\bwage\b/i]],
  ],
  renewal: [
    ["inc", [/(renewal|price) increase|escalat/i]],
    ["mo", [/months? (until|to|before) (renewal|it renews)|renew(al|s)? in\b/i]],
    ["mkt", [/market price|competing quote|\bquote\b/i]],
    ["cur", [/(current|annual|yearly).*(cost|price|contract)/i, /contract (cost|value|price)/i]],
  ],
};

const TELECOM_BILL = /phone|telecom|wireless|mobile|cell|verizon|at&t|att\b|t-mobile|sprint/i;
const CARD_BILL = /merchant|card|processing|square|stripe|clover|heartland|worldpay|elavon|fiserv/i;

function answerText(a: DiscoveryAnswer, n: number): string {
  if (a.field_type === "money") return money(n);
  if (a.field_type === "percent") return `${trim2(n)}%`;
  return `${trim2(n)}${a.unit ? ` ${a.unit}` : ""}`;
}

/**
 * Starting values for one calculator from what we already know. Each hit says where it came from
 * ("From Discovery: 14 lines", "From Bills: Verizon $588/mo", "From Company Profile: 12 employees").
 */
export function prefillFor(calcKey: string, ctx: PrefillCtx): Prefill {
  const out: Prefill = {};
  const used = new Set<number>();
  const answers = ctx.answers.map((a, i) => ({ a, i, n: toNum(a.value), text: `${a.saves_to ?? ""} ${a.prompt}` })).filter((x) => Number.isFinite(x.n));
  for (const [key, pats] of RULES[calcKey] ?? []) {
    const hit = pats.map((re) => answers.find((x) => !used.has(x.i) && re.test(x.text))).find(Boolean);
    if (!hit) continue;
    used.add(hit.i);
    out[key] = { value: hit.n, source: `From Discovery: ${answerText(hit.a, hit.n)}` };
  }
  const bills = ctx.bills ?? [];
  if (calcKey === "telecom" && !out.cost) {
    const b = bills.find((x) => TELECOM_BILL.test(`${x.category ?? ""} ${x.vendor}`) && x.was_monthly > 0);
    const lines = out.paid?.value;
    if (b && lines && lines > 0) out.cost = { value: Math.round((b.was_monthly / lines) * 100) / 100, source: `From Bills: ${b.vendor} ${money(b.was_monthly)}/mo` };
  }
  if (calcKey === "merchant" && !out.fees) {
    const b = bills.find((x) => CARD_BILL.test(`${x.category ?? ""} ${x.vendor}`) && x.was_monthly > 0);
    if (b) out.fees = { value: b.was_monthly, source: `From Bills: ${b.vendor} ${money(b.was_monthly)}/mo` };
  }
  if (calcKey === "waste" && !out.people && ctx.employeeCount && ctx.employeeCount > 0) {
    out.people = { value: ctx.employeeCount, source: `From Company Profile: ${ctx.employeeCount} ${ctx.employeeCount === 1 ? "employee" : "employees"}` };
  }
  return out;
}

/** Calculator values with the prefill applied on top of the defaults. */
export function prefilledValues(calc: Calculator, d: CalcDefaults, p: Prefill): Vals {
  const v = startValues(calc, d);
  for (const [k, h] of Object.entries(p)) if (k in v) v[k] = h.value;
  return calc.fix ? calc.fix(v, "init") : v;
}

/** "Verizon · Business Unlimited Quote" → { name: "Verizon", sub: "Business Unlimited Quote" }. */
export function splitLabel(label: string): { name: string; sub: string } {
  const [name, ...rest] = label.split(/\s+[·|–—-]\s+/);
  return { name: (name ?? label).trim(), sub: rest.join(" · ").trim() };
}
