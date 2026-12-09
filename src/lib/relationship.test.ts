import { describe, expect, it } from "vitest";
import { companyTouches, contactTouches, recencyPoints, relationshipStrength, tierOf, type TouchSources } from "./relationship";

const T = "2026-12-09";
const ago = (d: number) => new Date(new Date(`${T}T12:00:00`).getTime() - d * 86_400_000).toISOString();

describe("relationshipStrength", () => {
  it("scores recency + frequency + open work and explains it", () => {
    const s = relationshipStrength([{ at: ago(2), kind: "email" }, { at: ago(10), kind: "meeting" }, { at: ago(40), kind: "note" }], T, 1);
    expect(s.parts).toEqual({ recency: 50, frequency: 16, open: 2 });
    expect(s.score).toBe(68);
    expect(s.tier).toBe("Warm");
    expect(s.summary).toBe("Last touch 2 days ago · 3 touches in 90 days");
    expect(s.weekly).toHaveLength(12);
    expect(s.weekly.reduce((a, b) => a + b, 0)).toBe(3);
  });
  it("caps frequency and open work, ignores future touches", () => {
    const many = Array.from({ length: 30 }, (_, i) => ({ at: ago(i), kind: "meeting" as const }));
    const s = relationshipStrength([...many, { at: ago(-5), kind: "meeting" }], T, 20);
    expect(s.parts.frequency).toBe(40);
    expect(s.parts.open).toBe(10);
    expect(s.score).toBe(100);
    expect(s.touches90).toBe(30);
  });
  it("no touches = going cold", () => {
    const s = relationshipStrength([], T);
    expect(s.score).toBe(0);
    expect(s.tier).toBe("Going Cold");
    expect(s.lastDays).toBeNull();
    expect(s.summary).toMatch(/^No touches yet/);
  });
  it("recency steps and tiers", () => {
    expect([0, 5, 12, 25, 45, 80, 120].map(recencyPoints)).toEqual([50, 44, 36, 26, 14, 6, 0]);
    expect([95, 60, 40, 10].map((n) => tierOf(n).tier)).toEqual(["Champion", "Warm", "Cooling", "Going Cold"]);
  });
});

describe("touch matching", () => {
  const src: TouchSources = {
    comms: [{ id: "c1", kind: "email", contact_id: null, company_id: "co", from_email: "maya@x.example", to_text: null, occurred_at: ago(1) },
      { id: "c2", kind: "email", contact_id: null, company_id: "co", from_email: "me@y.example", to_text: "Luis <luis@x.example>", occurred_at: ago(3) }],
    meetings: [{ id: "m1", company_id: "co", engagement_id: null, title: "Review", attendees: "Maya Okafor, Luis Ortega", scheduled_at: ago(5), status: "Completed" },
      { id: "m2", company_id: null, engagement_id: "e1", title: "Kickoff", attendees: "", scheduled_at: ago(20), status: "Completed" }],
    messages: [{ id: "p1", company_id: "co", sender: "client", author_name: "Maya Okafor", created_at: ago(2) }],
    notes: [{ id: "n1", company_id: "co", category: "Call", label: "Call With Maya Okafor", value: "ok", source: "Quick Log", noted_on: ago(4).slice(0, 10) }],
    uploads: [{ id: "f1", company_id: "co", uploaded_by_name: "Luis Ortega", created_at: ago(6), file_role: "Client Upload", name: "bills.pdf" }],
  };
  it("finds a person's touches by email, name and author", () => {
    const maya = contactTouches({ id: "mo", first_name: "Maya", last_name: "Okafor", email: "maya@x.example", company_id: "co" }, src);
    expect(maya.map((t) => t.kind).sort()).toEqual(["call", "email", "meeting", "message"]);
    const luis = contactTouches({ id: "lo", first_name: "Luis", last_name: "Ortega", email: "luis@x.example", company_id: "co" }, src);
    expect(luis.map((t) => t.kind).sort()).toEqual(["email", "meeting", "upload"]);
  });
  it("company touches include engagement meetings", () => {
    expect(companyTouches("co", src, ["e1"])).toHaveLength(7);
    expect(companyTouches("co", src)).toHaveLength(6);
  });
});
