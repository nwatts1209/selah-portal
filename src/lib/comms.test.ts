import { describe, expect, it } from "vitest";
import {
  LEGACY_SCOPES, canShowInline, cleanEmails, contentDisposition, daysAgoText, emailDirection, emailFrameDoc, eventIncludes, groupItems, groupOf,
  hasScope, mailAndCalendarGranted, matchesFilter, mergeMessages, refreshScopes, splitEvents, stripDangerousHtml, utcIso, type CommItem, type GEvent,
} from "./comms";

describe("Microsoft permissions", () => {
  it("refreshes old connections with only the original three scopes", () => {
    expect(refreshScopes(undefined)).toBe(LEGACY_SCOPES);
    expect(refreshScopes("")).toBe(LEGACY_SCOPES);
  });
  it("refreshes with exactly what was granted (prefix stripped, OIDC dropped, offline_access kept)", () => {
    const r = refreshScopes("https://graph.microsoft.com/Contacts.ReadWrite https://graph.microsoft.com/Mail.Read User.Read openid profile email");
    expect(r.split(" ").sort()).toEqual(["Contacts.ReadWrite", "Mail.Read", "User.Read", "offline_access"].sort());
  });
  it("knows when mail + calendar are allowed", () => {
    expect(mailAndCalendarGranted("Contacts.ReadWrite User.Read")).toBe(false);
    expect(mailAndCalendarGranted("Contacts.ReadWrite Mail.Read User.Read")).toBe(false);
    expect(mailAndCalendarGranted("Mail.Read Calendars.Read")).toBe(true);
    expect(hasScope("Calendars.ReadWrite", "Calendars.Read")).toBe(true);
    expect(hasScope("https://graph.microsoft.com/Mail.Read", "mail.read")).toBe(true);
  });
});

describe("direction and merging", () => {
  it("detects sent vs received by the mailbox address", () => {
    expect(emailDirection("Nathan@SelahImpact.com", "nathan@selahimpact.com")).toBe("sent");
    expect(emailDirection("marcus@ridgeline.com", "nathan@selahimpact.com")).toBe("received");
    expect(emailDirection("x@y.com", null)).toBe("received");
  });
  it("skips drafts, dedupes, newest first", () => {
    const a = { id: "1", subject: "Old", receivedDateTime: "2026-11-01T10:00:00Z", from: { emailAddress: { address: "m@x.com", name: "M" } } };
    const b = { id: "2", subject: "New", sentDateTime: "2026-11-20T10:00:00Z", receivedDateTime: "2026-11-20T10:00:01Z", from: { emailAddress: { address: "me@s.com" } } };
    const d = { id: "3", subject: "Draft", isDraft: true, receivedDateTime: "2026-11-25T10:00:00Z" };
    const r = mergeMessages([[a, b, d], [a]], "me@s.com");
    expect(r.map((x) => x.id)).toEqual(["2", "1"]);
    expect(r[0].direction).toBe("sent");
    expect(r[0].at).toBe("2026-11-20T10:00:00Z");
  });
  it("cleans email lists", () => {
    expect(cleanEmails([" A@x.com", "a@x.com", "bad", null, "b@y.org"])).toEqual(["a@x.com", "b@y.org"]);
    expect(cleanEmails(Array.from({ length: 20 }, (_, i) => `p${i}@x.com`)).length).toBe(12);
  });
});

describe("attendee matching", () => {
  const ev = (id: string, start: string, who: string[], org = "me@s.com", extra: Partial<GEvent> = {}): GEvent => ({
    id, subject: id, start: { dateTime: start, timeZone: "UTC" }, end: { dateTime: start, timeZone: "UTC" },
    organizer: { emailAddress: { address: org } }, attendees: who.map((a) => ({ emailAddress: { address: a } })), ...extra,
  });
  it("matches organizer or any attendee, case-insensitive", () => {
    const set = new Set(["marcus@x.com"]);
    expect(eventIncludes(ev("a", "2026-11-01T10:00:00", ["Marcus@X.com"]), set)).toBe(true);
    expect(eventIncludes(ev("b", "2026-11-01T10:00:00", [], "marcus@x.com"), set)).toBe(true);
    expect(eventIncludes(ev("c", "2026-11-01T10:00:00", ["dana@x.com"]), set)).toBe(false);
  });
  it("splits past and upcoming, skips cancelled", () => {
    const set = new Set(["m@x.com"]); const now = Date.parse("2026-11-30T12:00:00Z");
    const r = splitEvents([
      ev("past", "2026-11-26T14:00:00.0000000", ["m@x.com"]), ev("next", "2026-12-03T15:00:00", ["m@x.com"]),
      ev("later", "2026-12-09T12:00:00", ["m@x.com"]), ev("gone", "2026-12-01T12:00:00", ["m@x.com"], "me@s.com", { isCancelled: true }),
      ev("other", "2026-12-01T12:00:00", ["z@x.com"]),
    ], set, now);
    expect(r.past.map((x) => x.id)).toEqual(["past"]);
    expect(r.upcoming.map((x) => x.id)).toEqual(["next", "later"]);
  });
  it("reads Graph UTC times", () => {
    expect(utcIso({ dateTime: "2026-12-03T15:00:00.0000000" })).toBe("2026-12-03T15:00:00.000Z");
    expect(utcIso(undefined)).toBeNull();
  });
});

describe("grouping", () => {
  const now = new Date(2026, 10, 30, 15, 0);
  it("groups by recency", () => {
    expect(groupOf(new Date(2026, 10, 30, 9).toISOString(), now)).toBe("Today");
    expect(groupOf(new Date(2026, 10, 27, 9).toISOString(), now)).toBe("This Week");
    expect(groupOf(new Date(2026, 10, 12, 9).toISOString(), now)).toBe("This Month");
    expect(groupOf(new Date(2026, 8, 1, 9).toISOString(), now)).toBe("Earlier");
  });
  it("keeps consecutive groups together", () => {
    const at = (d: number) => ({ at: new Date(2026, 10, d, 9).toISOString() });
    expect(groupItems([at(30), at(28), at(27), at(10)], now).map((g) => [g.group, g.items.length])).toEqual([["Today", 1], ["This Week", 2], ["This Month", 1]]);
  });
  it("says how long ago", () => {
    expect(daysAgoText(new Date(2026, 10, 30, 1).toISOString(), now)).toBe("Today");
    expect(daysAgoText(new Date(2026, 10, 29, 23).toISOString(), now)).toBe("Yesterday");
    expect(daysAgoText(new Date(2026, 10, 28, 9).toISOString(), now)).toBe("2 Days Ago");
  });
  it("filters", () => {
    const i = { kind: "email", hasAttachments: true, logged: [] } as unknown as CommItem;
    expect(matchesFilter(i, "Emails")).toBe(true);
    expect(matchesFilter(i, "Meetings")).toBe(false);
    expect(matchesFilter(i, "With Attachments")).toBe(true);
    expect(matchesFilter(i, "Logged")).toBe(false);
  });
});

describe("safety", () => {
  it("strips scripts, handlers and javascript links from email HTML", () => {
    const out = stripDangerousHtml(`<p onclick="x()">Hi</p><script>alert(1)</script><a href="javascript:alert(1)">x</a><iframe src="https://e.com"></iframe><img src="https://e.com/a.png" onerror='y()'><style>p{}</style>`);
    expect(out).not.toMatch(/script|onclick|onerror|javascript|iframe|<style/i);
    expect(out).toContain("<p>Hi</p>");
    expect(out).toContain('src="https://e.com/a.png"');
  });
  it("wraps email HTML with a no-script policy", () => {
    expect(emailFrameDoc("<b>x</b>")).toContain("default-src 'none'");
  });
  it("only shows PDFs and pictures inline", () => {
    expect(canShowInline("application/pdf")).toBe(true);
    expect(canShowInline("image/png")).toBe(true);
    expect(canShowInline("image/svg+xml")).toBe(false);
    expect(canShowInline("text/html")).toBe(false);
  });
  it("encodes download names", () => {
    expect(contentDisposition("attachment", 'Bill "Oct".pdf')).toBe(`attachment; filename="Bill _Oct_.pdf"; filename*=UTF-8''Bill%20%22Oct%22.pdf`);
  });
});
