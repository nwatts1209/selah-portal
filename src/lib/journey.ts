import { STAGES } from "@/lib/types";

/**
 * Engagement Journey + Telemetry Blade math (DESIGN 5, design/mockups/engagement-progress-round2.html option 1).
 * Plan: the days each stage should take. With a start and target date the working stages (Discovery → Implementation)
 * share that span by their default weights; Lead and Proposal keep their defaults. Actual: when each stage was entered
 * (engagement_stage_history), so a stage that ran past its plan shows red "+Nd".
 */

export type StageKey = (typeof STAGES)[number];
/** Default days per stage (Closed has none). */
export const DEFAULT_PLAN: Record<StageKey, number> = { Lead: 7, Proposal: 10, Discovery: 14, Audit: 21, Recommendations: 14, Implementation: 21, Closed: 0 };
const WORK: StageKey[] = ["Discovery", "Audit", "Recommendations", "Implementation"];

const DAY = 86_400_000;
const ms = (d: string) => new Date(d.length === 10 ? `${d}T12:00:00` : d).getTime();
export const daysBetween = (a: string, b: string) => Math.round((ms(b.slice(0, 10)) - ms(a.slice(0, 10))) / DAY);

export function stagePlan(start?: string | null, target?: string | null): Record<StageKey, number> {
  const plan = { ...DEFAULT_PLAN };
  if (start && target) {
    const span = daysBetween(start, target);
    const w = WORK.reduce((a, s) => a + DEFAULT_PLAN[s], 0);
    if (span > WORK.length) for (const s of WORK) plan[s] = Math.max(1, Math.round((span * DEFAULT_PLAN[s]) / w));
  }
  return plan;
}

export type JourneyStage = {
  stage: StageKey; state: "done" | "current" | "todo";
  /** When it was entered (history), or planned start for later stages. */
  date: string | null;
  planDays: number; actualDays: number | null;
  /** Days past plan (done or current stages only). */
  lateDays: number;
};
export type Journey = { stages: JourneyStage[]; current: number; daysInStage: number | null; overrun: number; totalPlan: number; dayNumber: number | null };

/** Where an engagement is on its journey. `history` = rows of engagement_stage_history (any order). */
export function journey(stage: string, history: { stage: string; entered_at: string }[], today: string, plan: Record<StageKey, number> = DEFAULT_PLAN): Journey {
  const cur = Math.max(0, STAGES.indexOf(stage as StageKey));
  const sorted = [...history].sort((a, b) => ms(a.entered_at) - ms(b.entered_at));
  // First time each stage was entered.
  const entered = new Map<string, string>();
  for (const h of sorted) if (!entered.has(h.stage)) entered.set(h.stage, h.entered_at);
  const stages: JourneyStage[] = STAGES.map((s, i) => {
    const state = i < cur ? "done" : i === cur ? "current" : "todo";
    const date = entered.get(s) ?? null;
    let actual: number | null = null;
    if (date) {
      const nextKey = STAGES.slice(i + 1).find((n) => entered.has(n) && ms(entered.get(n)!) >= ms(date));
      const end = state === "current" ? today : nextKey ? entered.get(nextKey)! : null;
      actual = end ? Math.max(0, daysBetween(date, end)) : null;
    }
    const lateDays = state !== "todo" && actual != null && plan[s] > 0 ? Math.max(0, actual - plan[s]) : 0;
    const out: JourneyStage = { stage: s, state, date, planDays: plan[s], actualDays: actual, lateDays };
    return out;
  });
  // Planned dates for stages not reached yet: from the current stage's start + its plan.
  let cursor = stages[cur].date ? ms(stages[cur].date!.slice(0, 10)) + plan[STAGES[cur]] * DAY : null;
  for (let i = cur + 1; i < stages.length; i++) {
    if (cursor == null) break;
    stages[i].date = new Date(cursor).toISOString().slice(0, 10);
    cursor += plan[STAGES[i]] * DAY;
  }
  const daysInStage = stages[cur].actualDays;
  const totalPlan = STAGES.reduce((a, s) => a + plan[s], 0);
  const first = stages.find((s) => s.date && s.state !== "todo")?.date ?? null;
  return { stages, current: cur, daysInStage, overrun: stages.reduce((a, s) => a + s.lateDays, 0), totalPlan, dayNumber: first ? daysBetween(first, today) + 1 : null };
}

export type BladeSeg = { stage: StageKey; kind: "done" | "current" | "todo"; left: number; width: number; late?: { left: number; width: number; days: number }; fill?: number };
/** Telemetry Blade segments in % of the bar: each stage sized by its plan (plus overrun once it ran late). */
export function blade(j: Journey, pct: number): { segs: BladeSeg[]; tip: number; ticks: number[]; slips: { plan: number; actual: number }[] } {
  const len = j.stages.map((s) => (s.stage === "Closed" ? 0 : s.planDays + (s.state === "todo" ? 0 : s.lateDays)));
  const span = Math.max(1, len.reduce((a, b) => a + b, 0));
  let t = 0, tip = 0;
  const segs: BladeSeg[] = [];
  const starts: number[] = [];
  j.stages.forEach((s, i) => {
    starts.push(t);
    if (s.stage === "Closed") return;
    const seg: BladeSeg = { stage: s.stage, kind: s.state, left: (t / span) * 100, width: (len[i] / span) * 100 };
    if (s.lateDays && s.state !== "todo") seg.late = { left: ((t + s.planDays) / span) * 100, width: (s.lateDays / span) * 100, days: s.lateDays };
    if (s.state === "current") { seg.fill = Math.max(0, Math.min(100, pct)); tip = ((t + (len[i] * seg.fill) / 100) / span) * 100; }
    if (s.state === "done") tip = ((t + len[i]) / span) * 100;
    segs.push(seg);
    t += len[i];
  });
  if (j.current >= STAGES.length - 1) tip = 100;
  // Plan ticks (end of each stage on plan) and where they actually landed.
  let p = 0;
  const ticks: number[] = []; const slips: { plan: number; actual: number }[] = [];
  j.stages.forEach((s, i) => {
    if (s.stage === "Closed") return;
    p += s.planDays;
    const planPct = (p / span) * 100, actualPct = ((starts[i] + len[i]) / span) * 100;
    ticks.push(planPct); slips.push({ plan: planPct, actual: actualPct });
  });
  return { segs, tip, ticks, slips };
}
