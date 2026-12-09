import { describe, it, expect, beforeEach, vi } from "vitest";

// A tiny in-memory localStorage for node.
class Mem { m = new Map<string, string>(); full = false;
  get length() { return this.m.size; } key(i: number) { return [...this.m.keys()][i] ?? null; }
  getItem(k: string) { return this.m.get(k) ?? null; } removeItem(k: string) { this.m.delete(k); }
  setItem(k: string, v: string) { if (this.full) throw new Error("QuotaExceededError"); this.m.set(k, v); } clear() { this.m.clear(); } }
const mem = new Mem();
(globalThis as unknown as { window: unknown }).window = { localStorage: mem };

const S = await import("./store");

describe("draft store", () => {
  beforeEach(() => { mem.clear(); mem.full = false; S.setDraftUser(null); });

  it("keys drafts by person, page and form", () => {
    expect(S.draftKey("/companies", "companies:1")).toBeNull(); // nobody signed in
    S.setDraftUser("u1");
    expect(S.draftKey("/companies", "companies:1")).toBe("draft:u1:/companies:companies:1");
  });

  it("never shows one person's draft to another, and keeps it through logout", () => {
    S.setDraftUser("u1");
    const k = S.draftKey("/p", "f")!;
    expect(S.writeDraft(k, { route: "/p", form: "f", label: "Form", data: { a: 1 } })).toBe(true);
    S.setDraftUser(null);                       // logged out
    S.setDraftUser("u2");                       // someone else on this device
    expect(S.readDraft(k)).toBeNull();
    expect(S.readDraft(S.draftKey("/p", "f"))).toBeNull();
    expect(S.listDrafts()).toHaveLength(0);
    S.setDraftUser("u1");                       // back again
    expect(S.readDraft<{ a: number }>(k)?.data.a).toBe(1);
    expect(S.listDrafts()).toHaveLength(1);
  });

  it("expires drafts after 14 days", () => {
    S.setDraftUser("u1");
    const k = S.draftKey("/p", "f")!;
    S.writeDraft(k, { route: "/p", form: "f", label: "Form", data: 1 });
    const now = Date.now();
    vi.spyOn(Date, "now").mockReturnValue(now + S.DRAFT_TTL_MS + 1000);
    expect(S.readDraft(k)).toBeNull();
    expect(mem.getItem(k)).toBeNull();
    vi.restoreAllMocks();
  });

  it("fails quietly when storage is full", () => {
    S.setDraftUser("u1"); mem.full = true;
    expect(S.writeDraft(S.draftKey("/p", "f"), { route: "/p", form: "f", label: "Form", data: 1 })).toBe(false);
  });

  it("says how old a draft is", () => {
    const n = 1_000_000_000;
    expect(S.draftAge(n - 10_000, n)).toBe("just now");
    expect(S.draftAge(n - 12 * 60000, n)).toBe("12 min ago");
    expect(S.draftAge(n - 3 * 3600000, n)).toBe("3 hours ago");
    expect(S.draftAge(n - 2 * 86400000, n)).toBe("2 days ago");
  });
});
