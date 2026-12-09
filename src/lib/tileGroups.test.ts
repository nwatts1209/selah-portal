import { describe, expect, it } from "vitest";
import { clipLabel, pasteSize, sameColumn, sameRow, type TileBox } from "./tileGroups";

// A board like the Services mockup: four metric tiles, then Catalog (wide, tall) beside two stacked tiles, then two halves.
const box = (id: string, left: number, top: number, w: number, h: number): TileBox => ({ id, left, top, right: left + w, bottom: top + h });
const B: TileBox[] = [
  box("k1", 0, 0, 300, 100), box("k2", 316, 0, 300, 100), box("k3", 632, 0, 300, 100), box("k4", 948, 0, 300, 100),
  box("cat", 0, 116, 830, 470), box("most", 846, 116, 400, 230), box("pk", 846, 362, 400, 224),
  box("need", 0, 602, 616, 150), box("chg", 632, 602, 616, 150),
];

describe("sameRow", () => {
  it("finds tiles whose tops line up, left to right", () => {
    expect(sameRow(B, "k3")).toEqual(["k1", "k2", "k3", "k4"]);
    expect(sameRow(B, "chg")).toEqual(["need", "chg"]);
  });
  it("counts a shorter tile beside a tall one when they mostly overlap", () => {
    expect(sameRow(B, "most")).toEqual(["cat", "most"]);
    expect(sameRow(B, "cat")).toEqual(["cat", "most", "pk"]);
  });
  it("tolerates a few pixels of rounding", () => {
    expect(sameRow([box("a", 0, 0, 10, 10), box("b", 20, 4, 10, 10)], "a")).toEqual(["a", "b"]);
  });
  it("returns nothing for an unknown tile", () => {
    expect(sameRow(B, "zz")).toEqual([]);
  });
});

describe("sameColumn", () => {
  it("finds tiles whose left edges line up, top to bottom", () => {
    expect(sameColumn(B, "cat")).toEqual(["k1", "cat", "need"]);
    expect(sameColumn(B, "pk")).toEqual(["most", "pk"]);
  });
  it("is just the tile itself when nothing lines up", () => {
    expect(sameColumn(B, "k4")).toEqual(["k4"]);
  });
});

describe("clipLabel", () => {
  it("says when nothing is copied", () => expect(clipLabel(null)).toBe("No Size Copied"));
  it("shows width and height", () => {
    expect(clipLabel({ w: 8, h: 79 }, 24, (r) => r * 4 - 16)).toBe("Copied 8 / 24 · 300px");
    expect(clipLabel({ w: 12, h: null })).toBe("Copied 12 / 24 · Auto Height");
  });
});

describe("pasteSize", () => {
  const bare = (id: string) => id.startsWith("k");
  it("sets width and height, but only width on metric tiles", () => {
    const r = pasteSize(["k1", "cat"], { w: 8, h: 50 }, { k1: 6, cat: 16 }, { cat: 120 }, bare);
    expect(r.w).toEqual({ k1: 8, cat: 8 });
    expect(r.h).toEqual({ cat: 50 });
  });
  it("can paste only the width or only the height", () => {
    expect(pasteSize(["cat"], { w: 8, h: 50 }, { cat: 16 }, { cat: 120 }, bare, "w")).toEqual({ w: { cat: 8 }, h: { cat: 120 } });
    expect(pasteSize(["cat"], { w: 8, h: null }, { cat: 16 }, { cat: 120 }, bare, "h")).toEqual({ w: { cat: 16 }, h: { cat: null } });
  });
});
