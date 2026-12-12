/**
 * Client Portal "Choices": comparisons Nathan sent for the client to pick from ("Pick Your Phone Plan").
 * Pure (no database, no React). Prices are re-figured from each option's numbers with the shared calculator engine;
 * nothing internal (fees, your share, internal notes) is used or shown.
 */
import { calcById, type CalcDefaults } from "@/lib/calculators";
import { buildComparison } from "@/lib/engagement-v2/calcCompare";
import { clientFacts, splitLabel, topicOf } from "@/lib/engagement-v2/calcModel";
import type { PortalChoice } from "./types";

/** Engine starting values for inputs an option doesn't carry. Saved options carry every input, so these rarely matter. */
const CLIENT_DEFAULTS: CalcDefaults = { cardRate: 2.75, feePerBill: 0, share: 0, months: 12, upfrontDiscount: 0, companyShort: "" };

export type ChoiceCard = {
  id: string; name: string; sub: string; monthly: number; facts: string; features: string[];
  /** Yearly savings vs today's plan (null on today's plan). */
  savesYear: number | null; isBase: boolean; isRec: boolean; isChosen: boolean;
};

export const isOpenChoice = (c: PortalChoice) => !c.chosen_id && (c.options?.length ?? 0) >= 2;
export const openChoices = (cs: PortalChoice[]) => cs.filter(isOpenChoice);
export const choiceTopic = (c: Pick<PortalChoice, "calc_key">) => topicOf(c.calc_key);

/** The cards for one choice, in the order Nathan set them up. */
export function choiceCards(c: PortalChoice): ChoiceCard[] {
  const calc = calcById(c.calc_key);
  const opts = (c.options ?? []).map((o) => ({ id: o.id, label: o.label, inputs: o.inputs ?? {}, notes_list: o.features ?? [] }));
  if (!calc || opts.length < 1) return [];
  const cmp = buildComparison(calc, CLIENT_DEFAULTS, opts, c.base_id, c.recommended_id);
  return cmp.cols.map((col) => {
    const o = opts.find((x) => x.id === col.id)!;
    const { name, sub } = splitLabel(o.label);
    return {
      id: col.id, name, sub, monthly: col.monthly, facts: clientFacts(c.calc_key, o.inputs, col.isBase), features: o.notes_list.slice(0, 4),
      savesYear: col.isBase ? null : col.saves, isBase: col.isBase, isRec: col.id === (c.recommended_id ?? cmp.pickId) && !col.isBase, isChosen: c.chosen_id === col.id,
    };
  });
}

/** "We compared your current plan with 2 quotes." */
export function choiceIntro(c: PortalChoice, consultantFirst: string): string {
  const cards = choiceCards(c), quotes = cards.filter((x) => !x.isBase).length, hasBase = cards.some((x) => x.isBase);
  const what = `${quotes} ${quotes === 1 ? "option" : "options"}`;
  const rec = cards.some((x) => x.isRec) ? ` ${consultantFirst || "We"} ${consultantFirst ? "recommends" : "recommend"} the highlighted one.` : "";
  return `${hasBase ? `We compared what you have today with ${what}.` : `We compared ${what}.`}${rec}`;
}

/** Name of the option the client picked (for To-Do "done" lines). */
export function chosenName(c: PortalChoice): string | null {
  const o = c.options?.find((x) => x.id === c.chosen_id);
  return o ? splitLabel(o.label).name : null;
}
