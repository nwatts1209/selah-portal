import { describe, expect, it } from "vitest";
import { choiceCards, choiceIntro, chosenName, openChoices } from "./choices";
import { doneItems, todos } from "./derive";
import type { Portal, PortalChoice } from "./types";

const choice = (o: Partial<PortalChoice> = {}): PortalChoice => ({
  id: "cc1", title: "Your Phone Options", calc_key: "telecom", engagement_id: "e", base_id: "a", recommended_id: "b",
  chosen_id: null, chosen_at: null, sent_at: "2026-12-04T12:00:00Z",
  options: [
    { id: "a", label: "AT&T · Current Plan", inputs: { paid: 14, used: 8, cost: 42, feat: 65 }, annual_value: 3804, features: [] },
    { id: "b", label: "Verizon · Business Unlimited Quote", inputs: { paid: 8, used: 8, cost: 35, feat: 0 }, annual_value: 0, features: ["Unlimited talk & text", "50 GB hotspot", "5G", "Price lock", "Extra"] },
    { id: "c", label: "T-Mobile · Business Quote", inputs: { paid: 8, used: 8, cost: 30, feat: 24 }, annual_value: 0, features: [] },
  ],
  ...o,
});
const base: Portal = {
  contact: null, company: null, engagements: [], documents: [], findings: [], locked: [], questions: [], file_requests: [], files: [], meetings: [], messages: [],
  org: { consultantName: "Nathan Watts", consultantTitle: null, phone: null, email: null }, choices: [],
};

describe("client choices", () => {
  it("builds cards with price per month, facts, savings and badges", () => {
    const cards = choiceCards(choice());
    expect(cards.map((c) => c.name)).toEqual(["AT&T", "Verizon", "T-Mobile"]);
    expect(cards[0]).toMatchObject({ isBase: true, savesYear: null, monthly: 653, facts: "14 lines · $42/line" });
    expect(cards[1]).toMatchObject({ isRec: true, monthly: 280, savesYear: 4476, sub: "Business Unlimited Quote" });
    expect(cards[1].features).toHaveLength(4);
    expect(cards[2].isRec).toBe(false);
  });
  it("marks the chosen one", () => {
    expect(choiceCards(choice({ chosen_id: "c" })).find((c) => c.isChosen)?.id).toBe("c");
    expect(chosenName(choice({ chosen_id: "c" }))).toBe("T-Mobile");
  });
  it("never puts a fee or share on a card", () => {
    const json = JSON.stringify(choiceCards(choice()));
    expect(json).not.toMatch(/share|fee/i);
  });
  it("intro sentence", () => {
    expect(choiceIntro(choice(), "Nathan")).toBe("We compared what you have today with 2 options. Nathan recommends the highlighted one.");
  });
  it("open choices go on the To-Do as Pick Your …", () => {
    const p = { ...base, choices: [choice(), choice({ id: "cc2", chosen_id: "b", chosen_at: "2026-12-05T12:00:00Z" })] };
    expect(openChoices(p.choices).map((c) => c.id)).toEqual(["cc1"]);
    const t = todos(p).filter((x) => x.kind === "choice");
    expect(t).toHaveLength(1);
    expect(t[0]).toMatchObject({ title: "Pick Your Phone Plan", action: "Choose", href: "/portal/choices#c-cc1" });
    expect(doneItems(p).find((x) => x.kind === "choice")?.title).toBe("Picked Verizon");
  });
  it("unknown calculator gives no cards", () => expect(choiceCards(choice({ calc_key: "nope" }))).toEqual([]));
});
