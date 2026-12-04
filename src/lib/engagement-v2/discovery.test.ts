import { describe, expect, it } from "vitest";
import type { EngagementQuestion } from "@/lib/questions";
import {
  answerLine, calcHref, calcKeyFor, cardDate, discCounts, discFlags, discState, fileReqState, groupQuestions, personFor, progressParts,
} from "./discovery";

let n = 0;
const q = (p: Partial<EngagementQuestion>): EngagementQuestion => ({
  id: `q${++n}`, engagement_id: "e", question_id: null, prompt: "A question", help: null, section: "General", field_type: "text", options: [], unit: null,
  min_value: null, saves_to: null, custom: false, audience: null, status: "draft", value: null, answered_at: null, answered_by_name: null, sent_at: null,
  reminded_at: null, sort: 0, created_at: "2026-11-01T00:00:00Z", ...p,
});

const paid = q({ section: "Telecom", audience: "Office Manager", field_type: "number", unit: "lines", saves_to: "Vendor › AT&T › Lines Billed", status: "answered", value: 14 });
const used = q({ section: "Telecom", audience: "Operations Manager", field_type: "number", unit: "lines", saves_to: "Vendor › AT&T › Lines In Use", status: "answered", value: 8 });
const waiting = q({ section: "Telecom", audience: "Owner", status: "sent", sent_at: "2026-11-25T15:00:00Z" });
const draft = q({ section: "Payments", audience: "Owner" });
const skip = q({ section: "Payments", status: "not_needed" });
const general = q({ section: null, status: "answered", value: "Thursdays" });
const all = [general, paid, used, waiting, draft, skip];

describe("discovery", () => {
  it("flags an in-use count that doesn't match what's paid for, and points at the right calculator", () => {
    const f = discFlags(all);
    expect(f).toEqual({ [used.id]: { note: "8 lines in use vs 14 paid for", calc: "telecom" } });
    expect(discState(used, f)).toBe("flagged");
    expect(discState(paid, f)).toBe("answered");
    expect(discState(waiting, f)).toBe("waiting");
    expect(discState(draft, f)).toBe("notsent");
    expect(discState(skip, f)).toBe("notneeded");
    expect(discFlags([{ ...paid, value: 8 }, used])).toEqual({});
  });

  it("counts progress without Not Needed questions", () => {
    const c = discCounts(all, discFlags(all));
    expect(c).toEqual({ total: 5, answered: 3, flagged: 1, waiting: 1, notSent: 1, notNeeded: 1 });
    expect(progressParts(c)).toEqual({ answered: 60, waiting: 20, notSent: 20 });
    expect(progressParts(discCounts([], {}))).toEqual({ answered: 0, waiting: 0, notSent: 0 });
  });

  it("groups by topic or who answers, catch-all last", () => {
    const f = discFlags(all);
    const t = groupQuestions(all, "topic", f);
    expect(t.map((g) => g.key)).toEqual(["Telecom", "Payments", "General"]);
    expect(t[0].counts).toMatchObject({ total: 3, answered: 2, flagged: 1 });
    const w = groupQuestions(all, "who", f);
    expect(w.map((g) => g.key)).toEqual(["Office Manager", "Operations Manager", "Owner", "Anyone"]);
    expect(w.find((g) => g.key === "Owner")!.qs).toHaveLength(2);
  });

  it("picks a calculator from where the answer saves, then the wording, then the topic", () => {
    expect(calcKeyFor({ saves_to: "Software › Microsoft 365 › Active Users" })).toBe("seats");
    expect(calcKeyFor({ saves_to: null, prompt: "How many phone lines are in use?" })).toBe("telecom");
    expect(calcKeyFor({ prompt: "Do you see a PCI fee on statements?" })).toBe("merchant");
    expect(calcKeyFor({ prompt: "Anything odd?", section: "Contracts" })).toBe("renewal");
    expect(calcHref("abc", "seats")).toBe("/engagements/abc?tab=calculators&calc=seats");
  });

  it("finds the one contact whose job title matches who answers", () => {
    const people = [{ job_title: "Office Manager", first_name: "Dana", last_name: "Price" }, { job_title: "Owner / President", first_name: "Glen", last_name: "Whitaker" }, { job_title: "IT Lead", first_name: "Priya", last_name: "Shah" }];
    expect(personFor("Office Manager", people)).toBe("Dana Price");
    expect(personFor("Owner", people)).toBe("Glen Whitaker");
    expect(personFor("IT", people)).toBe("Priya Shah");
    expect(personFor("Accounting", people)).toBeNull();
    expect(personFor("Anyone", people)).toBeNull();
  });

  it("reads the answer box and date line", () => {
    expect(answerLine(paid, null)).toEqual({ text: "14 lines", empty: false });
    expect(answerLine(waiting, "Glen Whitaker")).toEqual({ text: "Waiting on Glen Whitaker", empty: true });
    expect(answerLine(draft, null).text).toBe("Not sent yet");
    expect(cardDate(waiting)).toBe("Sent Nov 25");
    expect(cardDate({ ...waiting, reminded_at: "2026-12-01T15:00:00Z" })).toBe("Sent Nov 25 · Reminded Dec 01");
    expect(cardDate(draft)).toBe("");
    expect(fileReqState({ status: "open" })).toBe("waiting");
    expect(fileReqState({ status: "not_sent" })).toBe("notSent");
    expect(fileReqState({ status: "cancelled" })).toBe("cancelled");
  });
});
