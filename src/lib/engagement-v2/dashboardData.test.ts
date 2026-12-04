import { describe, expect, it } from "vitest";
import {
  autoDescription, buildDashboard, builderOptions, cleanConfig, evalFormula, fieldValues, fitCircleText, fmtValue, formulaProblem, invoiceStatus, monthsBetween,
  NEW_CONFIG, runTile, sourceRows, toCsv, type TileConfig,
} from "./dashboardData";
import { emptyRaw, sampleRaw } from "./dashboardFixture";
import {
  addDash, addTile, BUILTIN_TEMPLATES, CATALOG, cleanDashState, cleanTemplates, customFromCatalog, defaultDashState, deleteDash, duplicateTile, fromTemplate,
  removeTile, renameDash, replaceTile, toTemplate, uniqueName,
} from "./dashboardState";

const raw = sampleRaw();
const d = buildDashboard(raw);
const cfg = (o: Partial<TileConfig>) => cleanConfig({ ...NEW_CONFIG, filters: [], top: 0, ...o });

describe("buildDashboard", () => {
  it("adds up savings: found skips declined, approved = approved + implemented + client yes, verified = Verified bills × 12", () => {
    expect(d.savings.found).toBe(4752 + 8268 + 3552 + 2160 + 1296 + 1860);
    expect(d.savings.approved).toBe(4752 + 8268 + 2160);
    expect(d.savings.verified).toBe((1290 - 925) * 12 + (540 - 360) * 12);
    expect(d.savings.verifiedVendors).toBe(2);
    expect(d.savings.goal).toBe(24000);
    expect(d.savings.foundThisWeek).toBe(2); // Dec 01 + Dec 02 (Nov 25 is older than 7 days)
  });
  it("money: billed skips drafts, collected comes from payments, expected = fee + share of approved", () => {
    expect(d.fee.billed).toBeCloseTo(750 + 73.25);
    expect(d.fee.collected).toBe(750);
    expect(d.fee.expected).toBeCloseTo(1500 + 0.25 * (4752 + 8268 + 2160));
    expect(d.billedByMonth.map((m) => m.label)).toEqual(["Nov", "Dec"]);
    expect(d.billedByMonth[0]).toMatchObject({ billed: 750, collected: 750 });
  });
  it("time: days left and % used from start to target", () => {
    expect(d.time.daysLeft).toBe(56);
    expect(d.time.daysTotal).toBe(87);
    expect(d.time.pctUsed).toBe(Math.round((31 / 87) * 100));
  });
  it("orbit puts verified bills inside, approved findings in the middle, the rest outside", () => {
    expect(d.orbit.filter((p) => p.ring === 0)).toHaveLength(2);
    expect(d.orbit.filter((p) => p.ring === 1).map((p) => p.title)).toEqual(["Idle AT&T Lines", "Merchant Rate Above Benchmark", "Spectrum Promo Expired"]);
    expect(d.orbit.filter((p) => p.ring === 2)).toHaveLength(3);
    expect(d.orbit.some((p) => p.title === "Duplicate Fax Line")).toBe(false);
  });
  it("questions, findings by status, docs signed, activity newest first", () => {
    expect(d.questions).toEqual({ answered: 6, waiting: 4, notSent: 2, notNeeded: 0, total: 12 });
    expect(d.findingsByStatus.map((p) => p.value)).toEqual([2, 1, 2, 1, 1]);
    expect(d.docsSigned).toEqual([expect.objectContaining({ label: "Signed", value: 2 }), expect.objectContaining({ label: "Waiting", value: 1 })]);
    expect(d.activity[0].kind).toBe("message");
    expect(d.activity.map((a) => a.when)).toEqual([...d.activity.map((a) => a.when)].sort().reverse());
    expect(d.meetings[0]).toMatchObject({ title: "Findings Meeting", upcoming: true });
  });
  it("monthly savings: verified running total, then a dashed projection from approved findings", () => {
    const m = d.monthly;
    expect(m.points[m.splitAt].label).toBe("Dec");
    expect(m.points[m.splitAt].value).toBe(365 + 180);
    expect(m.points.length).toBe(m.splitAt + 4);
    expect(m.points.at(-1)!.value).toBeCloseTo((4752 + 8268 + 2160) / 12);
    expect(m.goal).toBe(2000);
  });
  it("cycle times", () => {
    expect(d.cycle.payDays).toBe(3);
    expect(d.cycle.responseCount).toBe(6);
    expect(d.cycle.approvalCount).toBe(2);
  });
  it("an empty engagement gives empty datasets, never made-up numbers", () => {
    const e = buildDashboard(emptyRaw());
    expect(e.savings).toMatchObject({ found: 0, approved: 0, verified: 0, goal: null });
    expect(e.categories).toEqual([]); expect(e.billedByMonth).toEqual([]); expect(e.invoiceStatus).toEqual([]);
    expect(e.monthly.points).toEqual([]); expect(e.orbit).toEqual([]); expect(e.activity).toEqual([]); expect(e.docsSigned).toEqual([]);
    expect(e.time.daysLeft).toBeNull(); expect(e.sparks.found).toEqual([]);
    expect(e.cycle.responseDays).toBeNull();
  });
  it("invoiceStatus flags overdue only with a balance", () => {
    const inv = raw.documents.find((x) => x.number === "INV-1017")!;
    expect(invoiceStatus(inv, "2026-12-30")).toBe("Overdue");
    expect(invoiceStatus({ ...inv, balance_due: 0 }, "2026-12-30")).toBe("Sent");
  });
});

describe("builder options (DESIGN §8: combining sources only offers what they share, plus Source)", () => {
  it("one source offers its own measures and fields", () => {
    const o = builderOptions(["Findings"]);
    expect(o.measures.map((m) => m.key)).toEqual(["__count", "amount", "one_time"]);
    expect(o.groups.map((g) => g.key)).toEqual(["category", "status", "decision", "month"]);
  });
  it("combined sources keep only shared measures/fields and add Source", () => {
    const o = builderOptions(["Findings", "Invoices"]);
    expect(o.measures.map((m) => m.key)).toEqual(["__count", "amount"]);
    expect(o.measures[1].label).toBe("Amount");
    expect(o.groups.map((g) => g.key)).toEqual(["__src", "status", "month"]);
    expect(builderOptions(["Questions", "Findings"]).measures.map((m) => m.key)).toEqual(["__count"]);
  });
  it("cleanConfig repairs bad or stale configs", () => {
    const c = cleanConfig({ sources: ["Nope" as never], measure: "zzz", group: "vendor", show: "pie" as never, top: -3, goal: -1 });
    expect(c.sources).toEqual(["Findings"]); expect(c.measure).toBe("__count"); expect(c.group).toBe("category"); expect(c.show).toBe("bar"); expect(c.top).toBe(0); expect(c.goal).toBeNull();
  });
});

describe("runTile", () => {
  const rows = sourceRows(raw);
  it("sums savings by vendor, biggest first", () => {
    const r = runTile(cfg({ sources: ["Savings Vendors"], measure: "amount", calc: "sum", group: "vendor" }), rows, raw.today);
    expect(r.points.map((p) => p.label)).toEqual(["Heartland", "AT&T Business", "Spectrum Business"]);
    expect(r.fmt).toBe("money");
    expect(r.total).toBe((3810 - 3121 + 365 + 180) * 12);
  });
  it("count, average, highest, lowest", () => {
    const base = { sources: ["Findings"] as TileConfig["sources"], measure: "amount", group: "__none" };
    expect(runTile(cfg({ ...base, calc: "count" }), rows, raw.today).total).toBe(7);
    expect(runTile(cfg({ ...base, calc: "max" }), rows, raw.today).total).toBe(8268);
    expect(runTile(cfg({ ...base, calc: "min" }), rows, raw.today).total).toBe(480);
    expect(runTile(cfg({ ...base, calc: "avg" }), rows, raw.today).total).toBeCloseTo((4752 + 8268 + 3552 + 2160 + 1296 + 1860 + 480) / 7);
  });
  it("custom formula per row", () => {
    const r = runTile(cfg({ sources: ["Savings Vendors"], measure: "amount", calc: "formula", formula: "[amount] * 0.25", group: "__none" }), rows, raw.today);
    expect(r.total).toBeCloseTo((3810 - 3121 + 365 + 180) * 12 * 0.25);
    const byLabel = runTile(cfg({ sources: ["Savings Vendors"], calc: "formula", formula: "([Monthly Bill Before] - [after]) * 12", group: "__none" }), rows, raw.today);
    expect(byLabel.total).toBeCloseTo((3810 - 3121 + 365 + 180) * 12);
    // Combined sources: the shared name ("Amount") or either source's own name works on every row.
    const both = (f: string) => runTile(cfg({ sources: ["Findings", "Savings Vendors"], calc: "formula", formula: f, group: "__none" }), rows, raw.today).total;
    const all = 4752 + 8268 + 3552 + 2160 + 1296 + 1860 + 480 + (3810 - 3121 + 365 + 180) * 12;
    expect(both("[Amount] * 0.5")).toBeCloseTo(all / 2);
    expect(both("[Savings / Yr]")).toBeCloseTo(all);
    expect(formulaProblem("[Amount] * 2", ["Findings", "Invoices"])).toBe("");
  });
  it("filters: is / is not / contains, stacked", () => {
    const base = { sources: ["Findings"] as TileConfig["sources"], measure: "__count", calc: "count" as const, group: "__none" };
    expect(runTile(cfg({ ...base, filters: [{ field: "status", op: "is", value: "approved" }] }), rows, raw.today).total).toBe(2);
    expect(runTile(cfg({ ...base, filters: [{ field: "status", op: "not", value: "Declined" }, { field: "category", op: "has", value: "tele" }] }), rows, raw.today).total).toBe(1);
    expect(runTile(cfg({ ...base, filters: [{ field: "month", op: "is", value: "Dec 2026" }] }), rows, raw.today).total).toBe(2);
  });
  it("date range", () => {
    expect(runTile(cfg({ sources: ["Findings"], calc: "count", group: "__none", range: "30" }), rows, raw.today).total).toBe(7);
    expect(runTile(cfg({ sources: ["Findings"], calc: "count", group: "__none", range: "ytd" }), rows, "2027-01-05").total).toBe(0);
  });
  it("combining: group by Source, or stack by source", () => {
    const c = cfg({ sources: ["Findings", "Invoices"], measure: "amount", calc: "sum", group: "__src" });
    const r = runTile(c, rows, raw.today);
    expect(Object.fromEntries(r.points.map((p) => [p.label, p.value]))).toEqual({ Findings: 4752 + 8268 + 3552 + 2160 + 1296 + 1860 + 480, Invoices: 823.25 });
    const s = runTile({ ...c, group: "month", combine: "stack", show: "bar" }, rows, raw.today);
    expect(s.series).toEqual(["Findings", "Invoices"]);
    expect(s.points.map((p) => p.label)).toEqual(["Nov 2026", "Dec 2026"]);
    expect(s.points[1].parts).toEqual({ Findings: 1296 + 1860, Invoices: 73.25 });
  });
  it("top N and sort", () => {
    const r = runTile(cfg({ sources: ["Findings"], measure: "amount", calc: "sum", group: "category", top: 2, sort: "value-asc" }), rows, raw.today);
    expect(r.points.map((p) => p.label)).toEqual(["Waste", "Equipment Lease"]);
  });
  it("filter pick lists come from the data", () => {
    expect(fieldValues(rows, ["Findings"], "status")).toEqual(["Approved", "Declined", "Identified", "Implemented", "Recommended"]);
    expect(fieldValues(rows, ["Findings"], "month")).toEqual(["Dec 2026", "Nov 2026"]);
  });
  it("writes a back-of-card description", () => {
    expect(autoDescription(cfg({ sources: ["Findings", "Invoices"], measure: "amount", calc: "sum", group: "__src", filters: [{ field: "status", op: "is", value: "Paid" }] })))
      .toBe("Total Amount from Findings + Invoices by Source, 1 filter.");
  });
});

describe("formula calculator (never runs code)", () => {
  it("does arithmetic with precedence, parentheses, unary minus and percent", () => {
    expect(evalFormula("2 + 3 * 4", () => 0)).toBe(14);
    expect(evalFormula("(2 + 3) * 4", () => 0)).toBe(20);
    expect(evalFormula("-[a] + 10", () => 4)).toBe(6);
    expect(evalFormula("[amount] % 25", () => 200)).toBe(50);
    expect(evalFormula("1 / 0", () => 0)).toBe(0);
  });
  it("rejects anything that isn't math", () => {
    expect(() => evalFormula("alert(1)", () => 0)).toThrow();
    expect(() => evalFormula("2 +", () => 0)).toThrow();
    expect(() => evalFormula("(2", () => 0)).toThrow();
    expect(formulaProblem("[amount] * 0.25", ["Findings"])).toBe("");
    expect(formulaProblem("[hours] * 2", ["Findings"])).toMatch(/Unknown field/);
    expect(formulaProblem("constructor", ["Findings"])).not.toBe("");
  });
});

describe("helpers", () => {
  it("formats values", () => {
    expect(fmtValue(17220, "money")).toBe("$17,220");
    expect(fmtValue(73.25, "money")).toBe("$73.25");
    expect(fmtValue(123456, "money", true)).toBe("$123K");
    expect(fmtValue(12345, "money", true)).toBe("$12.3K");
    expect(fmtValue(1.25, "hours")).toBe("1.3 Hrs");
  });
  it("CSV escapes quotes and blocks spreadsheet formulas", () => {
    expect(toCsv(["A", "B"], [["x,y", '"q"'], ["=SUM(1)", -5]])).toBe('A,B\r\n"x,y","""q"""\r\n\'=SUM(1),-5');
  });
  it("monthsBetween caps runaway ranges", () => {
    expect(monthsBetween("2026-11", "2027-02")).toEqual(["2026-11", "2026-12", "2027-01", "2027-02"]);
    expect(monthsBetween("1990-01", "2030-01")).toHaveLength(36);
  });
  it("fitCircleText shrinks long text until the block fits inside the circle", () => {
    const check = (lines: { text: string; size: number; mono?: boolean }[], r: number) => {
      const { sizes, offsets } = fitCircleText(lines, r);
      lines.forEach((l, i) => { const w = (l.text.length * sizes[i] * 0.64) / 2; const top = offsets[i] - sizes[i] * 0.97, bot = offsets[i] + sizes[i] * 0.25;
        expect(w * w + Math.max(top * top, bot * bot)).toBeLessThanOrEqual(r * r); });
      return sizes;
    };
    expect(check([{ text: "$6,540", size: 14 }, { text: "VERIFIED", size: 7, mono: true }], 34)[0]).toBeLessThanOrEqual(14);
    expect(check([{ text: "$1,234,567,890", size: 16 }, { text: "VERIFIED", size: 7, mono: true }], 30)[0]).toBeLessThan(8);
    expect(check([{ text: "100%", size: 22 }, { text: "12 OF 12", size: 9, mono: true }], 40)[0]).toBeGreaterThan(10);
  });
});

describe("dashboards and templates", () => {
  it("default state is the approved Engagement board plus Savings Focus", () => {
    const s = defaultDashState();
    expect(s.dashboards.map((x) => x.name)).toEqual(["Engagement", "Savings Focus"]);
    expect(s.dashboards[0].tiles.map((t) => (t.kind === "builtin" ? t.key : ""))).toEqual(BUILTIN_TEMPLATES[0].tiles.map((t) => (t.kind === "builtin" ? t.key : "")));
    // Every built-in template's rows add up to full 24-column rows.
    BUILTIN_TEMPLATES.forEach((t) => expect(t.tiles.reduce((a, x) => a + x.w, 0) % 24).toBe(0));
  });
  it("cleans saved state: bad tiles dropped, duplicate ids fixed, active kept valid", () => {
    const s = cleanDashState({ active: "nope", dashboards: [{ id: "a", name: "", tiles: [{ id: "x", kind: "builtin", key: "orbit", w: 99 }, { id: "x", kind: "builtin", key: "orbit", w: 3 }, { kind: "builtin", key: "gone" }, null] }, { id: "a", name: "B", tiles: [] }] });
    expect(s.active).toBe("a");
    expect(s.dashboards[0].name).toBe("Dashboard");
    expect(s.dashboards[0].tiles).toHaveLength(2);
    expect(s.dashboards[0].tiles[0].w).toBe(24); expect(s.dashboards[0].tiles[1].w).toBe(4);
    expect(new Set(s.dashboards[0].tiles.map((t) => t.id)).size).toBe(2);
    expect(s.dashboards[1].id).not.toBe("a");
    expect(cleanDashState(null).dashboards).toHaveLength(2);
    expect(cleanDashState({ dashboards: "x" }).dashboards).toHaveLength(2);
  });
  it("add, replace (keeps id), duplicate, copy, remove", () => {
    let s = defaultDashState();
    s = addTile(s, "main", { kind: "custom", cfg: customFromCatalog("catbar"), w: 8 }, "new1");
    expect(s.dashboards[0].tiles.at(-1)!.id).toBe("new1");
    s = replaceTile(s, "main", "new1", { kind: "custom", cfg: { ...customFromCatalog("catbar"), title: "Renamed" }, w: 8 });
    const t = s.dashboards[0].tiles.find((x) => x.id === "new1")!;
    expect(t.kind === "custom" && t.cfg.title).toBe("Renamed");
    s = duplicateTile(s, "main", "new1");
    expect(s.dashboards[0].tiles.filter((x) => x.kind === "custom").map((x) => x.kind === "custom" && x.cfg.title)).toEqual(["Renamed", "Renamed (Copy)"]);
    s = duplicateTile(s, "main", "new1", "savings");
    expect(s.dashboards[1].tiles.at(-1)!.kind).toBe("custom");
    s = removeTile(s, "main", "new1");
    expect(s.dashboards[0].tiles.some((x) => x.id === "new1")).toBe(false);
  });
  it("dashboards: add from template, rename, unique names, delete (never the last)", () => {
    let s = defaultDashState();
    const tpl = toTemplate(s.dashboards[1], "My Savings");
    expect(tpl.tiles.every((x) => !("id" in x))).toBe(true);
    const nd = fromTemplate(tpl, uniqueName(s, "Savings Focus"));
    expect(nd.name).toBe("Savings Focus 2");
    s = addDash(s, nd);
    expect(s.active).toBe(nd.id);
    s = renameDash(s, nd.id, "  Board  ");
    expect(s.dashboards[2].name).toBe("Board");
    s = deleteDash(deleteDash(s, nd.id), "main");
    expect(s.dashboards).toHaveLength(1);
    expect(deleteDash(s, s.dashboards[0].id).dashboards).toHaveLength(1);
    expect(cleanTemplates({ templates: [tpl, { name: "bad" }] }).templates).toHaveLength(1);
  });
  it("every catalog tile can be customized into a valid builder config", () => {
    CATALOG.forEach((c) => { const x = customFromCatalog(c.key); expect(x.sources.length).toBeGreaterThan(0); expect(x.title).toBe(c.name); });
  });
});
