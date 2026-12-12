import { describe, expect, it } from "vitest";
import { calcById, carryTelecom, inputBox, type CalcDefaults } from "@/lib/calculators";
import { clientFacts, engagementCalcs, fmtInput, prefillFor, prefilledValues, resolveCalcKey, runCalc, sharePct, splitLabel, toNum } from "./calcModel";
import { buildComparison, canCompare, comparisonFindingTitle, featureMatrix, featureParts, savingsVsCurrent } from "./calcCompare";

const D: CalcDefaults = { cardRate: 2.75, feePerBill: 500, share: 40, months: 24, upfrontDiscount: 5, companyShort: "Selah" };
const telecom = calcById("telecom")!;

describe("engine additions", () => {
  it("has all five engagement calculators, each with a formula and monthly costs", () => {
    const list = engagementCalcs();
    expect(list.map((c) => c.id)).toEqual(["telecom", "merchant", "seats", "waste", "renewal"]);
    for (const c of list) {
      expect(c.formula).toBeTruthy();
      expect(runCalc(c, {}, D).result.monthly).toBeTruthy();
    }
  });
  it("telecom: lines, features (per line / per company, used or not), one-time costs", () => {
    const curF = [{ id: "f1", title: "Protection", perLine: 15, perCo: 0, used: true }, { id: "f2", title: "Intl", perLine: 10, perCo: 0, used: false }, { id: "f3", title: "Portal", perLine: 0, perCo: 25, used: false }];
    const r = runCalc(telecom, {
      paid: 14, cost: 42, curF: JSON.stringify(curF), curO: JSON.stringify([{ id: "o1", title: "Claims", amt: 398 }]),
      newLines: 9, newCost: 30, newF: JSON.stringify([{ id: "n-f1", from: "f1", title: "Protection", perLine: 12, perCo: 0, priced: true }]), newO: JSON.stringify([{ id: "o2", title: "Activation", amt: 315 }, { id: "o3", title: "Buyout", amt: 200 }]),
    }, D);
    expect(r.now).toBe(588 + 210 + 140 + 25); expect(r.after).toBe(270 + 108); expect(r.yearly).toBe(585 * 12);
    expect(r.result.kpis.find((k) => k.title === "Year One")!.value).toBe("$6,903");
  });
  it("telecom: used features carry to the New Rate, unchecked ones leave it", () => {
    const cur = [{ id: "a", title: "Hotspot", perLine: 10, perCo: 0, used: true }, { id: "b", title: "Intl", perLine: 5, perCo: 0, used: false }];
    const carried = carryTelecom(cur, [{ id: "x", title: "Added", perLine: 0, perCo: 20 }]);
    expect(carried.map((f) => f.title)).toEqual(["Hotspot", "Added"]);
    expect(carryTelecom(cur, [{ ...carried[0], perLine: 0 }, carried[1]])[0].perLine).toBe(10); // follows today's price…
    const kept = carryTelecom(cur, [{ ...carried[0], perLine: 0, priced: true }, carried[1]]);
    expect(kept[0].perLine).toBe(0); // …until a new price is typed
    expect(carryTelecom([{ ...cur[0], used: false }, cur[1]], kept).map((f) => f.title)).toEqual(["Added"]);
  });
  it("telecom: older saved inputs still open with the same math", () => {
    const r = runCalc(telecom, { paid: 14, used: 8, cost: 42, feat: 65 }, D);
    expect(r.now).toBe(653); expect(r.after).toBe(336); expect(r.yearly).toBe(3804);
  });
  it("renewal matches the mockup math", () => {
    const r = runCalc(calcById("renewal")!, { cur: 9600, inc: 8, mkt: 7740, mo: 3 }, D);
    expect(Math.round(r.yearly)).toBe(2628);
  });
  it("seats counts other idle licenses", () => {
    const r = runCalc(calcById("seats")!, { seats: 32, used: 24, price: 22, tools: 1, other: 120 }, D);
    expect(r.yearly).toBe((8 * 22 + 120) * 12);
  });
  it("time lost shows payback when there is a one-time cost", () => {
    const r = runCalc(calcById("waste")!, { people: 4, hrs: 5, rate: 32, weeks: 52, cut: 40, fixCost: 2500 }, D);
    expect(r.result.rows.some(([l]) => l === "Payback")).toBe(true);
  });
  it("number boxes: $ on the left, units on the right, sized by kind", () => {
    expect(inputBox({ key: "cost", label: "", unit: "$", def: 42, help: "" })).toEqual({ prefix: "$", size: "money" });
    expect(inputBox({ key: "vol", label: "", unit: "$", def: 118000, help: "" })).toEqual({ prefix: "$", size: "big" });
    expect(inputBox({ key: "inc", label: "", unit: "%", def: 8, help: "" })).toEqual({ suffix: "%", size: "pct" });
    expect(inputBox({ key: "paid", label: "", unit: "#", def: 14, help: "" })).toEqual({ size: "count" });
    expect(inputBox({ key: "mo", label: "", unit: "mo", def: 3, help: "" })).toEqual({ suffix: "mo", size: "count" });
    expect(inputBox({ key: "pays", label: "", unit: "#", def: 3, help: "" }, 24)).toEqual({ suffix: "of 24", size: "count" });
  });
});

describe("helpers", () => {
  it("toNum reads numbers, money strings and {value}", () => {
    expect(toNum(14)).toBe(14); expect(toNum("$1,200")).toBe(1200); expect(toNum("3.15%")).toBe(3.15); expect(toNum({ value: "8" })).toBe(8);
    expect(toNum("lots")).toBeNaN(); expect(toNum(null)).toBeNaN();
  });
  it("fmtInput", () => {
    expect(fmtInput({ unit: "$" }, 118000)).toBe("$118,000"); expect(fmtInput({ unit: "$" }, 0.3)).toBe("$0.30");
    expect(fmtInput({ unit: "%" }, 3.15)).toBe("3.15%"); expect(fmtInput({ unit: "#" }, 14)).toBe("14"); expect(fmtInput({ unit: "mo" }, 3)).toBe("3 mo");
    expect(fmtInput({ unit: "select" }, "monthly")).toBe("monthly"); expect(fmtInput({ unit: "$" }, "x")).toBe("—");
  });
  it("sharePct prefers the engagement, then terms, then the default", () => {
    expect(sharePct(25, 40, 30)).toBe(25); expect(sharePct(null, 40, 30)).toBe(40); expect(sharePct(null, null, 30)).toBe(30); expect(sharePct(0, null, 30)).toBe(30);
  });
  it("clientFacts are client-safe and short", () => {
    expect(clientFacts("telecom", { paid: 8, cost: 35 })).toBe("8 lines · $35/line");
    expect(clientFacts("seats", { seats: 24, price: 22 })).toBe("24 seats · $22/seat");
    expect(clientFacts("renewal", { cur: 9600 })).toBe("$9,600/yr today");
  });
  it("resolveCalcKey maps link keys (mockup / Discovery) to engine keys", () => {
    expect(resolveCalcKey("labor")).toBe("waste"); expect(resolveCalcKey("telecom")).toBe("telecom"); expect(resolveCalcKey("SEATS")).toBe("seats");
    expect(resolveCalcKey("merchant")).toBe("merchant"); expect(resolveCalcKey("renewal")).toBe("renewal");
    expect(resolveCalcKey("price")).toBeNull(); expect(resolveCalcKey(null)).toBeNull();
  });
  it("splitLabel", () => {
    expect(splitLabel("Verizon · Business Unlimited Quote")).toEqual({ name: "Verizon", sub: "Business Unlimited Quote" });
    expect(splitLabel("AT&T")).toEqual({ name: "AT&T", sub: "" });
  });
});

describe("prefillFor", () => {
  const answers = [
    { prompt: "How many phone lines are on the bill?", saves_to: "Vendor › Verizon › Lines Billed", value: 14, unit: "lines", field_type: "number" },
    { prompt: "How many lines are actually in use?", saves_to: "Vendor › Verizon › Lines In Use", value: "8", unit: "lines", field_type: "number" },
    { prompt: "Monthly card sales", saves_to: "Payments › Card Volume", value: 118000, unit: null, field_type: "money" },
    { prompt: "Favorite color", saves_to: null, value: "Blue", unit: null, field_type: "text" },
  ];
  it("matches Discovery answers by saves_to and question text", () => {
    const p = prefillFor("telecom", { answers });
    expect(p.paid).toEqual({ value: 14, source: "From Discovery: 14 lines" });
    expect(p.newLines).toEqual({ value: 8, source: "From Discovery: 8 lines" });
  });
  it("one answer never feeds two inputs", () => {
    const p = prefillFor("telecom", { answers: [answers[1]] });
    expect(p.newLines).toBeTruthy(); expect(p.paid).toBeUndefined();
  });
  it("money answers show as money", () => expect(prefillFor("merchant", { answers }).vol?.source).toBe("From Discovery: $118,000"));
  it("uses bills for cost per line", () => {
    const p = prefillFor("telecom", { answers, bills: [{ vendor: "Verizon", category: "Telecom", was_monthly: 588 }] });
    expect(p.cost).toEqual({ value: 42, source: "From Bills: Verizon $588/mo" });
  });
  it("uses the company profile for people affected", () => {
    expect(prefillFor("waste", { answers: [], employeeCount: 12 }).people).toEqual({ value: 12, source: "From Company Profile: 12 employees" });
  });
  it("ignores non-number answers and unknown calculators", () => {
    expect(prefillFor("seats", { answers: [answers[3]] })).toEqual({});
    expect(prefillFor("nope", { answers })).toEqual({});
  });
  it("prefilledValues applies hits over defaults", () => {
    const v = prefilledValues(telecom, D, { paid: { value: 20, source: "x" } });
    expect(v.paid).toBe(20); expect(v.cost).toBe(42);
  });
});

describe("canCompare", () => {
  it("needs 2–4 from the same calculator", () => {
    expect(canCompare([{ calc_key: "telecom" }]).ok).toBe(false);
    expect(canCompare([{ calc_key: "telecom" }, { calc_key: "telecom" }]).ok).toBe(true);
    expect(canCompare([{ calc_key: "telecom" }, { calc_key: "seats" }])).toMatchObject({ ok: false, reason: "Compare works with calculations from the same calculator", short: "Same Calculator Only" });
    expect(canCompare(Array(5).fill({ calc_key: "telecom" })).reason).toBe("Compare up to 4 at a time");
  });
});

describe("features", () => {
  it("featureParts splits what from how much", () => {
    expect(featureParts("50 GB premium hotspot")).toMatchObject({ tokens: ["premium", "hotspot"], value: "50 GB" });
    expect(featureParts("Unlimited talk & text")).toMatchObject({ tokens: ["talk", "text"], value: "Unlimited" });
    expect(featureParts("$35/line")).toMatchObject({ tokens: [], value: "$35/line" });
  });
  it("lines up matching features across options", () => {
    const m = featureMatrix([
      ["Unlimited talk & text", "15 GB hotspot", "Voicemail to text"],
      ["Unlimited talk and text", "50 GB premium hotspot", "5G Ultra Wideband"],
      ["Talk & text", "Hotspot 30 GB"],
    ]);
    const talk = m.find((r) => /talk/i.test(r.label))!;
    expect(talk.cells).toEqual(["Unlimited", "Unlimited", "✓"]);
    const hot = m.find((r) => /hotspot/i.test(r.label))!;
    expect(hot.cells).toEqual(["15 GB", "50 GB", "30 GB"]);
    expect(m.filter((r) => /hotspot/i.test(r.label))).toHaveLength(1);
    expect(m.find((r) => /voicemail/i.test(r.label))!.cells).toEqual(["✓", null, null]);
    expect(m.find((r) => /5G/i.test(r.label))!.cells).toEqual([null, "✓", null]);
  });
  it("empty lists give no rows", () => expect(featureMatrix([[], []])).toEqual([]));
});

describe("buildComparison", () => {
  const opts = [
    { id: "a", label: "AT&T · Current Plan", inputs: { paid: 14, used: 8, cost: 42, feat: 65 }, notes_list: [] },
    { id: "b", label: "Verizon · Business Unlimited Quote", inputs: { paid: 8, used: 8, cost: 35, feat: 0 }, notes_list: ["Unlimited talk"] },
    { id: "c", label: "T-Mobile · Business Quote", inputs: { paid: 8, used: 8, cost: 30, feat: 24 }, notes_list: [] },
  ];
  it("figures savings against Current and finds the best", () => {
    const c = buildComparison(telecom, D, opts, "a");
    // Current is priced by today's plan; each quote by its New Rate.
    expect(c.cols.map((x) => x.monthly)).toEqual([653, 280, 240]);
    expect(c.cols.map((x) => x.saves)).toEqual([null, 4476, 4956]);
    expect(c.bestId).toBe("c"); expect(c.pickId).toBe("c");
    expect(c.cols.find((x) => x.id === "c")!.isBest).toBe(true);
  });
  it("Nathan's recommendation wins over best", () => expect(buildComparison(telecom, D, opts, "a", "b").pickId).toBe("b"));
  it("can't recommend the current plan; set as current changes the math", () => {
    const c = buildComparison(telecom, D, opts, "b", "b");
    expect(c.pickId).not.toBe("b");
    expect(c.cols.find((x) => x.id === "a")!.saves).toBe(Math.round((280 - 336) * 12));
  });
  it("highlights inputs that differ from Current", () => {
    const c = buildComparison(telecom, D, opts, "a");
    const paid = c.inputs.find((r) => r.key === "paid")!;
    expect(paid.values).toEqual(["14", "8", "8"]); expect(paid.diff).toEqual([false, true, true]);
  });
  it("works for any calculator", () => {
    const seats = calcById("seats")!;
    const c = buildComparison(seats, D, [{ id: "x", label: "Now", inputs: { seats: 32, used: 24, price: 22 }, notes_list: [] }, { id: "y", label: "Right-Size", inputs: { seats: 24, used: 24, price: 22 }, notes_list: [] }]);
    expect(c.cols[1].saves).toBe(8 * 22 * 12);
  });
  it("quotes are worth their savings vs the Current plan", () => {
    const rows = opts.map((o) => ({ id: o.id, calc_key: "telecom", label: o.label, inputs: o.inputs }));
    const m = savingsVsCurrent([...rows, { id: "s", calc_key: "seats", label: "Seats", inputs: {} }], D);
    expect(m.get("b")).toBe(4476); expect(m.get("c")).toBe(4956); expect(m.has("a")).toBe(false); expect(m.has("s")).toBe(false);
    expect(savingsVsCurrent(rows, D, ["b"]).get("a")).toBe(Math.round((280 - 336) * 12));
  });
  it("finding titles", () => {
    expect(comparisonFindingTitle("Verizon · Business Unlimited Quote", false)).toBe("Switch To Verizon");
    expect(comparisonFindingTitle("AT&T · Current Plan", true)).toBe("Keep AT&T");
  });
});
