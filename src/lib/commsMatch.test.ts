import { describe, expect, it } from "vitest";
import {
  atDomain, capAttachments, companyDomains, domainKql, domainsToSearch, isOwnAddress, isSignatureImage, keepAttachment, mapLimit, newPeopleAt,
  normalizeDomain, notCoveredBy, outsideParticipants, splitName, toDirectory, typeLabel, withInfo, withText, type AttachmentRow,
} from "./commsMatch";
import { eventIncludes, splitEvents, type GEvent } from "./comms";

const me = ["nathan@selahimpact.com", "nwatts1209@gmail.com"];
const p = (name: string, email: string) => ({ name, email });

describe("domain normalization", () => {
  it("cleans websites, addresses and stray bits", () => {
    expect(normalizeDomain("https://www.PaynePlumbingCo.net/about?x=1")).toBe("payneplumbingco.net");
    expect(normalizeDomain("payneplumbingco.net.")).toBe("payneplumbingco.net");
    expect(normalizeDomain("@payneplumbingco.net")).toBe("payneplumbingco.net");
    expect(normalizeDomain("marcus@PaynePlumbingCo.net")).toBe("payneplumbingco.net");
    expect(normalizeDomain("http://shop.example.co.uk:8080/")).toBe("shop.example.co.uk");
    expect(normalizeDomain("www2.example.com")).toBe("example.com");
  });
  it("rejects things that aren't domains", () => {
    for (const x of ["", null, undefined, "not a domain", "localhost", "http://", "a..b.com", "-bad.com"]) expect(normalizeDomain(x)).toBeNull();
  });
  it("merges the Domains list with the website, de-duplicated", () => {
    expect(companyDomains(["PaynePlumbingCo.net", "payneplumbing.com", ""], "https://www.payneplumbingco.net")).toEqual(["payneplumbingco.net", "payneplumbing.com"]);
  });
  it("matches an address at a domain or its sub-domains, not look-alikes", () => {
    expect(atDomain("marcus@payneplumbingco.net", ["payneplumbingco.net"])).toBe(true);
    expect(atDomain("x@mail.payneplumbingco.net", ["payneplumbingco.net"])).toBe(true);
    expect(atDomain("x@notpayneplumbingco.net", ["payneplumbingco.net"])).toBe(false);
    expect(atDomain("payneplumbingco.net", ["payneplumbingco.net"])).toBe(false);
  });
  it("drops contact addresses a domain search already covers", () => {
    expect(notCoveredBy(["a@payne.net", "b@gmail.com"], ["payne.net"])).toEqual(["b@gmail.com"]);
  });
  it("quotes the KQL so the dots stay part of the value", () => {
    expect(domainKql("payneplumbingco.net")).toBe('"participants:payneplumbingco.net"');
  });
});

describe("skipping your own domains", () => {
  it("never searches a connected mailbox's domain or a free provider", () => {
    const r = domainsToSearch(["selahimpact.com", "payneplumbingco.net", "gmail.com", "https://www.SelahImpact.com"], me);
    expect(r.search).toEqual(["payneplumbingco.net"]);
    expect(r.skipped).toEqual([{ domain: "selahimpact.com", reason: "own" }, { domain: "gmail.com", reason: "own" }]);
  });
  it("skips free providers even when no mailbox uses them", () => {
    expect(domainsToSearch(["yahoo.com", "payne.net"], ["nathan@selahimpact.com"])).toEqual({ search: ["payne.net"], skipped: [{ domain: "yahoo.com", reason: "public" }] });
  });
});

describe("outside participants", () => {
  it("knows your own addresses (any connected mailbox, anyone at your own non-free domain)", () => {
    expect(isOwnAddress("Nathan@SelahImpact.com", me)).toBe(true);
    expect(isOwnAddress("info@selahimpact.com", me)).toBe(true);
    expect(isOwnAddress("nwatts1209@gmail.com", me)).toBe(true);
    expect(isOwnAddress("someone@gmail.com", me)).toBe(false); // gmail.com isn't "your domain"
    expect(isOwnAddress("marcus@payne.net", me)).toBe(false);
  });
  it("lists everyone else once", () => {
    const i = { from: p("Nathan", "nathan@selahimpact.com"), to: [p("Marcus", "marcus@payne.net"), p("Marcus", "marcus@payne.net")], cc: [p("Info", "info@selahimpact.com"), p("Dana", "dana@gmail.com")] };
    expect(outsideParticipants(i, me).map((x) => x.email)).toEqual(["marcus@payne.net", "dana@gmail.com"]);
  });
});

describe("the with line", () => {
  const directory = toDirectory([
    { id: "c1", first_name: "Marcus", last_name: "Reyes", email: "Marcus@Payne.net", company_id: "co1" },
    { id: "c2", first_name: "Dana", last_name: null, email: "dana@other.com", company_id: "co2" },
    { id: "c3", first_name: "No", last_name: "Email", email: null, company_id: "co1" },
  ]);
  it("builds a directory of contacts with an address", () => {
    expect(directory.map((d) => d.id)).toEqual(["c1", "c2"]);
  });
  it("uses portal names, highlights the company's contacts first, and names the account", () => {
    const i = { from: p("marcus@payne.net", "marcus@payne.net"), to: [p("Nathan Watts", "nathan@selahimpact.com"), p("Dana C.", "dana@other.com")], cc: [] };
    const w = withInfo(i, { mailboxes: me, directory, companyId: "co1", accounts: ["selahimpact.com"] });
    expect(w.people.map((x) => [x.name, x.companyContact])).toEqual([["Marcus Reyes", true], ["Dana", false]]);
    expect(w.text).toBe("Marcus Reyes, Dana ↔ You (selahimpact.com)");
  });
  it("falls back to the email's display name, then the address", () => {
    const w = withInfo({ from: p("Pat Payne", "pat@payne.net"), to: [p("zed@payne.net", "zed@payne.net")], cc: [] }, { mailboxes: me });
    expect(w.people.map((x) => x.name)).toEqual(["Pat Payne", "zed@payne.net"]);
    expect(w.text).toBe("Pat Payne, zed@payne.net ↔ You");
  });
  it("shortens long lists and handles internal-only mail", () => {
    expect(withText(["A", "B", "C", "D"], ["selahimpact.com", "gmail.com"])).toBe("A, B +2 ↔ You (selahimpact.com, gmail.com)");
    expect(withText([], ["selahimpact.com"])).toBe("Only You (selahimpact.com)");
  });
  it("offers Add As Contact only for non-contacts at the company's domains", () => {
    const w = withInfo({ from: p("Pat Payne", "pat@payne.net"), to: [p("Marcus", "marcus@payne.net"), p("Bob", "bob@gmail.com")], cc: [] }, { mailboxes: me, directory });
    expect(newPeopleAt(w.people, ["payne.net"]).map((x) => x.email)).toEqual(["pat@payne.net"]);
  });
  it("splits names for the new contact form", () => {
    expect(splitName("Marcus Reyes", "m@x.com")).toEqual({ first_name: "Marcus", last_name: "Reyes" });
    expect(splitName("Reyes, Marcus", "m@x.com")).toEqual({ first_name: "Marcus", last_name: "Reyes" });
    expect(splitName("Cher", "c@x.com")).toEqual({ first_name: "Cher", last_name: null });
    expect(splitName("pat.payne@x.com", "pat.payne@x.com")).toEqual({ first_name: "Pat", last_name: "Payne" });
    expect(splitName("", "info@x.com")).toEqual({ first_name: "Info", last_name: null });
  });
});

describe("meetings by domain", () => {
  const ev = (addr: string): GEvent => ({ id: addr, subject: "Call", start: { dateTime: "2026-01-05T15:00:00" }, end: { dateTime: "2026-01-05T15:30:00" }, organizer: { emailAddress: { address: "nathan@selahimpact.com" } }, attendees: [{ emailAddress: { address: addr } }] });
  it("includes meetings with anyone at a company domain", () => {
    expect(eventIncludes(ev("pat@payne.net"), new Set(), ["payne.net"])).toBe(true);
    expect(eventIncludes(ev("pat@other.net"), new Set(), ["payne.net"])).toBe(false);
    expect(splitEvents([ev("pat@payne.net"), ev("x@y.com")], new Set(), Date.parse("2026-02-01"), ["payne.net"]).past.map((e) => e.id)).toEqual(["pat@payne.net"]);
  });
});

describe("attachment filtering", () => {
  it("skips inline pictures and small signature images", () => {
    expect(keepAttachment({ id: "1", name: "image001.png", contentType: "image/png", size: 4000, isInline: false })).toBe(false);
    expect(keepAttachment({ id: "2", name: "Outlook-abc123.jpg", contentType: "image/jpeg", size: 9000 })).toBe(false);
    expect(keepAttachment({ id: "3", name: "chart.png", contentType: "image/png", size: 300000, isInline: true })).toBe(false);
    expect(isSignatureImage({ name: "", contentType: "image/gif", size: 800 })).toBe(true);
  });
  it("keeps real files, including big pictures and small non-signature ones", () => {
    expect(keepAttachment({ id: "4", name: "Invoice 1042.pdf", contentType: "application/pdf", size: 9000 })).toBe(true);
    expect(keepAttachment({ id: "5", name: "image001.png", contentType: "image/png", size: 250000 })).toBe(true);
    expect(keepAttachment({ id: "6", name: "Site Photo.jpg", contentType: "image/jpeg", size: 15000 })).toBe(true);
  });
  it("caps at the newest", () => {
    const row = (id: string, at: string) => ({ id, at, name: id }) as AttachmentRow;
    const r = capAttachments([row("a", "2026-01-01"), row("b", "2026-03-01"), row("c", "2026-02-01")], 2);
    expect(r.rows.map((x) => x.id)).toEqual(["b", "c"]);
    expect(r.truncated).toBe(true);
  });
  it("labels types", () => {
    expect(typeLabel("Quote.PDF", "application/pdf")).toBe("PDF");
    expect(typeLabel("scan", "image/jpeg")).toBe("Picture");
    expect(typeLabel("Re: Hi", "message/rfc822", "item")).toBe("Email");
    expect(typeLabel("Budget", null, "reference")).toBe("Cloud Link");
  });
});

describe("mapLimit", () => {
  it("keeps order and never runs more than the limit at once", async () => {
    let running = 0, peak = 0;
    const out = await mapLimit([5, 1, 4, 2, 3, 0, 6], 3, async (x) => {
      running++; peak = Math.max(peak, running);
      await new Promise((r) => setTimeout(r, x));
      running--; return x * 2;
    });
    expect(out).toEqual([10, 2, 8, 4, 6, 0, 12]);
    expect(peak).toBeLessThanOrEqual(3);
  });
});
