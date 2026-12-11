import { describe, expect, it } from "vitest";
import { appearanceInit, resolveAppearance } from "./appearance";

/** Run the inlined start-up script against a fake page and storage; returns what it put on <html>. */
function runInit(saved: Record<string, string>, ua = "Mozilla/5.0 (Windows NT 10.0)", touch = 0) {
  const dataset: Record<string, string> = {};
  const localStorage = { getItem: (k: string) => (k in saved ? saved[k] : null) };
  const navigator = { userAgent: ua, maxTouchPoints: touch };
  new Function("document", "localStorage", "navigator", "window", appearanceInit)({ documentElement: { dataset } }, localStorage, navigator, {});
  return dataset;
}
const IPAD = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15";

describe("appearance start-up", () => {
  it("defaults to Forge layout + Forge colors", () => {
    expect(resolveAppearance({})).toEqual({ scheme: "forge", layout: "forge" });
    expect(runInit({})).toEqual({ scheme: "forge", layout: "forge" });
  });
  it("maps an old saved style to the same-named layout and colors", () => {
    expect(resolveAppearance({ style: "atelier" })).toEqual({ scheme: "atelier", layout: "atelier" });
    expect(resolveAppearance({ style: "command" })).toEqual({ scheme: "command", layout: "command" });
    expect(resolveAppearance({ style: "classic" })).toEqual({ scheme: "classic", layout: "classic" });
    expect(runInit({ "sl-style": "command" })).toEqual({ scheme: "command", layout: "command" });
  });
  it("old color-only styles keep the classic side menu", () => {
    expect(resolveAppearance({ style: "aurora" })).toEqual({ scheme: "aurora", layout: "classic" });
    expect(runInit({ "sl-style": "ironwood", "sl-pal": "hunter" })).toEqual({ scheme: "ironwood", layout: "classic", pal: "hunter" });
  });
  it("new saved values win over the old style, and junk falls back", () => {
    expect(resolveAppearance({ style: "aurora", scheme: "studio", layout: "forge" })).toEqual({ scheme: "studio", layout: "forge" });
    expect(runInit({ "sl-scheme": "studio", "sl-layout": "atelier", "sl-mood": "jade" })).toEqual({ scheme: "studio", layout: "atelier", mood: "jade" });
    expect(runInit({ "sl-scheme": "nope", "sl-layout": "nope" })).toEqual({ scheme: "forge", layout: "forge" });
  });
  it("a tablet with nothing saved starts in the iPad Studio layout; a saved layout still wins", () => {
    expect(resolveAppearance({}, true)).toEqual({ scheme: "forge", layout: "tablet" });
    expect(runInit({}, IPAD, 5)).toEqual({ scheme: "forge", layout: "tablet" });
    expect(runInit({}, IPAD, 0)).toEqual({ scheme: "forge", layout: "forge" }); // a real Mac (no touch)
    expect(runInit({ "sl-layout": "forge" }, IPAD, 5)).toEqual({ scheme: "forge", layout: "forge" });
    expect(runInit({ "sl-layout": "tablet" })).toEqual({ scheme: "forge", layout: "tablet" });
  });
});
