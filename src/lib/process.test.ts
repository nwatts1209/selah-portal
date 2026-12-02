import { describe, expect, it } from "vitest";
import { defaultSteps, autoDone, factsFrom, cleanSteps, customKey, depositOf, fixedFee, isAutoItem, isDefault, mergeStarting, processState, type ProcessFacts } from "./process";

const D = defaultSteps();
const none: ProcessFacts = {
  hasContact: false, serviceCount: 0, introLogged: false, proposals: [], signed: false, reminderOn: false, invoices: [], portalInvited: false,
  questions: { draft: 0, sent: 0, answered: 0 }, kickoffBooked: false, findings: { total: 0, shown: 0, implemented: 0 },
  clientStatusSet: false, findingsMeeting: false, finalReport: false, checkInSet: false,
};
const f = (p: Partial<ProcessFacts>): ProcessFacts => ({ ...none, ...p });

describe("default steps", () => {
  it("has the 8 steps from the approved mockup, in stage order", () => {
    expect(D.map((s) => s.name)).toEqual(["Intro Call", "Open Engagement", "Proposal", "Signed", "Audit", "Recommendations", "Implementation", "Closed"]);
    expect(D.map((s) => s.stage)).toEqual(["Lead", "Lead", "Proposal", "Discovery", "Audit", "Recommendations", "Implementation", "Closed"]);
  });
  it("item keys are unique", () => {
    const keys = D.flatMap((s) => s.items.map((x) => x.key));
    expect(new Set(keys).size).toBe(keys.length);
  });
});

describe("automatic rules", () => {
  it("proposal sent and signed", () => {
    expect(autoDone("proposal.send", f({ proposals: [{ id: "p", status: "Draft", sent: false }] }))).toBe(false);
    expect(autoDone("proposal.send", f({ proposals: [{ id: "p", status: "Sent", sent: true }] }))).toBe(true);
    expect(autoDone("proposal.followup", f({ signed: true }))).toBe(true);
  });
  it("deposit invoice only counts once it is sent", () => {
    expect(autoDone("signed.deposit", f({ invoices: [{ id: "i", status: "Draft", sent: false, deposit: true }] }))).toBe(false);
    expect(autoDone("signed.deposit", f({ invoices: [{ id: "i", status: "Sent", sent: true, deposit: true }] }))).toBe(true);
    expect(autoDone("signed.deposit", f({ invoices: [{ id: "i", status: "Sent", sent: true, deposit: false }] }))).toBe(false);
  });
  it("questions tick off when sent and none are left in draft", () => {
    expect(autoDone("signed.questions", f({ questions: { draft: 3, sent: 0, answered: 0 } }))).toBe(false);
    expect(autoDone("signed.questions", f({ questions: { draft: 1, sent: 4, answered: 0 } }))).toBe(false);
    expect(autoDone("signed.questions", f({ questions: { draft: 0, sent: 2, answered: 3 } }))).toBe(true);
  });
  it("portal, kickoff, findings, report and check-in", () => {
    expect(autoDone("signed.invite", f({ portalInvited: true }))).toBe(true);
    expect(autoDone("signed.kickoff", f({ kickoffBooked: true }))).toBe(true);
    expect(autoDone("audit.findings", f({ findings: { total: 1, shown: 0, implemented: 0 } }))).toBe(true);
    expect(autoDone("recs.share", f({ findings: { total: 1, shown: 0, implemented: 0 } }))).toBe(false);
    expect(autoDone("recs.share", f({ findings: { total: 1, shown: 1, implemented: 0 } }))).toBe(true);
    expect(autoDone("closed.report", f({ finalReport: true }))).toBe(true);
    expect(autoDone("closed.checkin", f({ checkInSet: true }))).toBe(true);
  });
  it("custom items never tick themselves", () => {
    expect(isAutoItem("c1")).toBe(false);
    expect(autoDone("c1", f({ signed: true, hasContact: true }))).toBe(false);
    expect(isAutoItem("audit.review")).toBe(false);
  });
});

describe("processState", () => {
  it("a new lead with a contact and service is on Intro Call until the call is logged", () => {
    const s = processState(D, "Lead", f({ hasContact: true, serviceCount: 1 }), []);
    expect(s.current).toBe(0);
    expect(s.ready).toBe(false);
  });
  it("finished steps in the same stage roll on; a stage change waits for Move To", () => {
    const facts = f({ hasContact: true, serviceCount: 1, introLogged: true, proposals: [{ id: "p", status: "Draft", sent: false }] });
    const s = processState(D, "Lead", facts, []);
    expect(s.current).toBe(1);
    expect(s.ready).toBe(true);
    expect(s.moveStage).toBe("Proposal");
    expect(s.next?.name).toBe("Proposal");
  });
  it("steps for earlier stages count as passed", () => {
    const s = processState(D, "Discovery", none, []);
    expect(s.current).toBe(3);
    expect(s.steps.slice(0, 3).every((x) => x.passed)).toBe(true);
  });
  it("manual ticks and skips count as done", () => {
    const checks = [
      { item_key: "signed.deposit", done_at: "2026-12-01", skipped: false },
      { item_key: "signed.invite", done_at: null, skipped: true },
      { item_key: "signed.questions", done_at: "2026-12-01", skipped: false },
    ];
    const s = processState(D, "Discovery", f({ kickoffBooked: true }), checks);
    expect(s.steps[3].items.map((x) => x.done)).toEqual([true, true, true, true]);
    expect(s.steps[3].items[1].skipped).toBe(true);
    expect(s.moveStage).toBe("Audit");
  });
  it("a manual row with no date is not done", () => {
    const s = processState(D, "Audit", none, [{ item_key: "audit.review", done_at: null, skipped: false }]);
    expect(s.steps[4].items[0].done).toBe(false);
  });
  it("everything finished at Closed means all done", () => {
    const checks = D[7].items.map((x) => ({ item_key: x.key, done_at: "2026-12-01", skipped: false }));
    const s = processState(D, "Closed", none, checks);
    expect(s.current).toBe(8);
    expect(s.ready).toBe(false);
  });
});

describe("cleanSteps", () => {
  it("falls back to the default for nothing or junk", () => {
    expect(cleanSteps(null)).toEqual(D);
    expect(cleanSteps([{ name: "" }])).toEqual(D);
    expect(isDefault(cleanSteps(JSON.parse(JSON.stringify(D))))).toBe(true);
  });
  it("keeps renamed items, drops blank ones, fixes bad stages and duplicate keys", () => {
    const out = cleanSteps([{ key: "a", name: " Kickoff ", stage: "Nope", items: [{ key: "x", label: "One" }, { key: "x", label: "Two" }, { label: "  " }] }]);
    expect(out).toEqual([{ key: "a", name: "Kickoff", stage: "Lead", items: [{ key: "x", label: "One" }, { key: "xx", label: "Two" }] }]);
  });
  it("custom keys never collide", () => {
    expect(customKey(["c1", "c2"])).toBe("c3");
  });
});

describe("fees and merging", () => {
  it("fixed fees count, hourly doesn't, contingency counts its up-front fee", () => {
    expect(fixedFee({ pricing_model: "Fixed Fee", price_min: 4500, default_rate: null })).toBe(4500);
    expect(fixedFee({ pricing_model: "Hourly", price_min: 150, default_rate: 150 })).toBe(0);
    expect(fixedFee({ pricing_model: "Contingency", price_min: 1500, default_rate: null })).toBe(1500);
    expect(fixedFee({ pricing_model: "Contingency", price_min: null, default_rate: 99 })).toBe(0);
    expect(depositOf([1500, 4500, 0])).toBe(3000);
    expect(depositOf([])).toBe(0);
  });
  it("merges question sets by id and files by label", () => {
    const m = mergeStarting([
      { questions: [{ id: "a" }, { id: "b" }], files: ["Last 3 phone bills", "Org chart"] },
      { questions: [{ id: "b" }, { id: "c" }], files: ["last 3 phone bills ", "Software invoices"] },
    ]);
    expect(m.questions.map((q) => q.id)).toEqual(["a", "b", "c"]);
    expect(m.files).toEqual(["Last 3 phone bills", "Org chart", "Software invoices"]);
  });
});

describe("factsFrom", () => {
  const base = { primaryContactId: "c1", contacts: [{ id: "c1", portal_access: false }], serviceCount: 1, commsCount: 0, meetings: [], docs: [], sigs: [], questions: [], findings: [], clientNow: null, files: [], tasks: [] };
  it("reads proposals, signatures, deposits and portal access", () => {
    const x = factsFrom({ ...base, contacts: [{ id: "c1", portal_access: true }],
      docs: [{ id: "p", doc_type: "proposal", status: "Accepted", sent_at: "2026-12-01", title: "Audit" }, { id: "i", doc_type: "invoice", status: "Draft", sent_at: null, title: null, extras: { deposit: true } }, { id: "v", doc_type: "invoice", status: "Void", sent_at: null, title: null }],
    });
    expect(x.signed).toBe(true);
    expect(x.proposals).toEqual([{ id: "p", status: "Accepted", sent: true }]);
    expect(x.invoices).toEqual([{ id: "i", status: "Draft", sent: false, deposit: true }]);
    expect(x.portalInvited).toBe(true);
  });
  it("a completed signature request counts as signed; reminders count as follow-up", () => {
    const x = factsFrom({ ...base, docs: [{ id: "p", doc_type: "proposal", status: "Sent", sent_at: "x", title: null }], sigs: [{ document_id: "p", kind: "sign", status: "Completed", reminder_days: 3 }] });
    expect(x.signed).toBe(true);
    expect(factsFrom({ ...base, sigs: [{ document_id: "p", kind: "sign", status: "Sent", reminder_days: 3 }] }).reminderOn).toBe(true);
  });
  it("meetings, findings, report and check-in", () => {
    const x = factsFrom({ ...base,
      meetings: [{ title: "Kickoff Meeting", meeting_type: "Check-In", status: "Scheduled" }, { title: "Findings Review", meeting_type: "Other", status: "Canceled" }],
      findings: [{ status: "Implemented", client_visible: true }, { status: "Declined", client_visible: false }],
      files: [{ name: "Final.pdf", file_role: "Deliverable" }], tasks: [{ title: "6-Month Check-In" }], clientNow: " Reviewing bills ",
    });
    expect(x.kickoffBooked).toBe(true);
    expect(x.findingsMeeting).toBe(false);
    expect(x.findings).toEqual({ total: 1, shown: 1, implemented: 1 });
    expect(x.finalReport && x.checkInSet && x.clientStatusSet).toBe(true);
    expect(x.introLogged).toBe(false);
  });
});
