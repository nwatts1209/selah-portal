import { describe, expect, it } from "vitest";
import { cleanQuery, highlightParts, rank, scoreMatch } from "./palette";

describe("scoreMatch", () => {
  it("ranks starts-with over word-start over contains over letters-in-order", () => {
    expect(scoreMatch("Companies", "comp")).toBe(3);
    expect(scoreMatch("New Company", "comp")).toBe(2.5);
    expect(scoreMatch("Bill Recompute", "comp")).toBe(2);
    expect(scoreMatch("Contacts", "cns")).toBe(1);
    expect(scoreMatch("Home", "zz")).toBe(0);
  });
  it("matches everything on an empty query", () => expect(scoreMatch("Home", "  ")).toBe(1));
});

describe("highlightParts", () => {
  it("marks the matched part, ignoring case", () => {
    expect(highlightParts("BR-100 Bill Audit", "bill")).toEqual([{ t: "BR-100 ", hit: false }, { t: "Bill", hit: true }, { t: " Audit", hit: false }]);
  });
  it("returns the whole text when nothing matches", () => {
    expect(highlightParts("Home", "x")).toEqual([{ t: "Home", hit: false }]);
  });
});

describe("cleanQuery", () => {
  it("removes filter and wildcard characters", () => {
    expect(cleanQuery("50%_off,(a)*")).toBe("50 off a");
    expect(cleanQuery("o'brien@acme.com")).toBe("o'brien@acme.com");
  });
  it("is empty when too short", () => {
    expect(cleanQuery("a")).toBe("");
    expect(cleanQuery(" % ")).toBe("");
  });
  it("caps the length", () => expect(cleanQuery("x".repeat(100)).length).toBe(60));
});

describe("rank", () => {
  it("sorts by score, keeps order for ties, and limits", () => {
    const items = ["Settings", "Services", "New Service", "Contacts"];
    expect(rank(items, "serv", (x) => x)).toEqual(["Services", "New Service"]);
    expect(rank(items, "", (x) => x, 2)).toEqual(["Settings", "Services"]);
  });
});
