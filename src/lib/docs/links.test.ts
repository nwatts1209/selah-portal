import { describe, expect, it } from "vitest";
import { childrenOf, deleteNote, descendantIds, invoicedAgainst, linkCandidates, linkProblem, liveContractFrom, relatedItems } from "./links";
import { computeTotals } from "./pricing";
import { duplicateDoc, linkedDoc, remainingInvoice } from "./convert";
import type { DocFull, DocLookups, DocRow, OrgSettings } from "./types";

const row = (o: Partial<DocRow> & { id: string }): DocRow => ({ number: o.id.toUpperCase(), doc_type: "invoice", status: "Sent", title: null, company_id: "c", engagement_id: "e",
  issue_date: "2026-10-01", due_date: null, valid_until: null, total: 0, amount_paid: 0, balance_due: 0, retainage_amount: 0, source_doc_id: null, is_example: false, payments: [], ...o });

// PRO → INV (deposit) and CON; CON → CO; plus an unrelated document.
const rows: DocRow[] = [
  row({ id: "pro", number: "PRO-1009", doc_type: "proposal", status: "Accepted", total: 1500 }),
  row({ id: "inv", number: "INV-1012", source_doc_id: "pro", total: 750, status: "Paid", deposit: true, issue_date: "2026-10-03" }),
  row({ id: "con", number: "CTR-1004", doc_type: "contract", status: "Signed", source_doc_id: "pro", total: 1500, issue_date: "2026-10-02" }),
  row({ id: "co", number: "CO-1001", doc_type: "change_order", status: "Pending Approval", source_doc_id: "con", total: 300 }),
  row({ id: "x", number: "DOC-1001", doc_type: "document", status: "Draft", company_id: "other" }),
];

describe("link cycle check", () => {
  it("finds every descendant", () => {
    expect([...descendantIds(rows, "pro")].sort()).toEqual(["co", "con", "inv"]);
    expect([...descendantIds(rows, "inv")]).toEqual([]);
  });
  it("refuses linking a document to itself", () => {
    expect(linkProblem(rows, "pro", "pro")).toMatch(/itself/);
  });
  it("refuses linking to a child or a grandchild (a loop)", () => {
    expect(linkProblem(rows, "pro", "con")).toMatch(/loop/);
    expect(linkProblem(rows, "pro", "co")).toMatch(/loop/);
    expect(linkProblem(rows, "con", "co")).toMatch(/loop/);
  });
  it("allows linking to an ancestor, a sibling or an unrelated document, and removing a link", () => {
    expect(linkProblem(rows, "co", "pro")).toBeNull();
    expect(linkProblem(rows, "inv", "con")).toBeNull();
    expect(linkProblem(rows, "x", "pro")).toBeNull();
    expect(linkProblem(rows, "pro", null)).toBeNull();
  });
  it("refuses a document that doesn't exist", () => {
    expect(linkProblem(rows, "pro", "nope")).toMatch(/found/);
  });
  it("never loops forever on data that already has a loop", () => {
    const bad = [row({ id: "a", source_doc_id: "b" }), row({ id: "b", source_doc_id: "a" })];
    expect([...descendantIds(bad, "a")]).toEqual(["b"]);
    expect(linkProblem(bad, "a", "b")).toMatch(/loop/);
  });
  it("candidates leave out the document and its descendants", () => {
    expect(linkCandidates(rows, "pro").map((r) => r.id)).toEqual(["x"]);
    expect(linkCandidates(rows, "co").map((r) => r.id).sort()).toEqual(["con", "inv", "pro", "x"]);
  });
});

describe("smart convert buttons", () => {
  it("knows a live contract exists, but not a voided one", () => {
    expect(liveContractFrom(rows, "pro")?.id).toBe("con");
    expect(liveContractFrom(rows.map((r) => (r.id === "con" ? { ...r, status: "Void" } : r)), "pro")).toBeNull();
  });
  it("adds up non-void invoices made from the proposal", () => {
    expect(invoicedAgainst(rows, "pro", 1500)).toEqual({ invoiced: 750, remaining: 750, count: 1, full: false });
    const more = [...rows, row({ id: "inv2", source_doc_id: "pro", total: 750 }), row({ id: "void", source_doc_id: "pro", total: 999, status: "Void" })];
    expect(invoicedAgainst(more, "pro", 1500)).toMatchObject({ invoiced: 1500, remaining: 0, full: true });
  });
  it("counts invoices made through a contract made from the proposal", () => {
    expect(invoicedAgainst([...rows, row({ id: "inv3", source_doc_id: "con", total: 250 })], "pro", 1500).invoiced).toBe(1000);
  });
  it("is not fully invoiced when nothing has been invoiced", () => {
    expect(invoicedAgainst([rows[0]], "pro", 1500)).toEqual({ invoiced: 0, remaining: 1500, count: 0, full: false });
  });
});

describe("Related list", () => {
  const n = { typeLabel: (r: DocRow) => r.doc_type, pillOf: () => "p", engagementLabel: "Engagement", companyLabel: "Company",
    engagement: { id: "e", name: "Ridgeline — Review", stage: "Audit" }, company: { id: "c", name: "Ridgeline HVAC", status: "Active Client" } };
  it("lists the source, then what was made from it, then the engagement and company", () => {
    const items = relatedItems({ id: "con", source_doc_id: "pro" }, rows, "2026-11-01", n);
    expect(items.map((i) => i.label)).toEqual(["PRO-1009", "CO-1001", "Engagement", "Company"]);
    expect(items[0]).toMatchObject({ href: "/documents?doc=pro", amount: 1500, status: "Accepted" });
    expect(items[2].href).toBe("/engagements/e");
    expect(items[3].href).toBe("/companies/c");
  });
  it("notes deposit invoices", () => {
    const items = relatedItems({ id: "pro", source_doc_id: null }, rows, "2026-11-01", n);
    expect(items.find((i) => i.label === "INV-1012")!.sub).toBe("invoice · 50% Deposit");
  });
  it("shows a deleted source by its kept number, without a link", () => {
    const items = relatedItems({ id: "z", source_doc_id: null, extras: { source_number: "PRO-1000" } }, rows, "2026-11-01", { ...n, engagement: null, company: null });
    expect(items).toEqual([expect.objectContaining({ label: "PRO-1000", href: null })]);
  });
  it("is empty when nothing is related", () => {
    expect(relatedItems({ id: "x", source_doc_id: null }, rows, "2026-11-01", { ...n, engagement: null, company: null })).toEqual([]);
  });
  it("children of a document", () => {
    expect(childrenOf(rows, "pro").map((r) => r.id).sort()).toEqual(["con", "inv"]);
    expect(childrenOf(rows, null)).toEqual([]);
  });
});

describe("delete note", () => {
  it("names the documents made from it", () => {
    expect(deleteNote(rows, "pro", "PRO-1009")).toBe("INV-1012 and CTR-1004 were made from this; they will keep a note of PRO-1009.");
    expect(deleteNote(rows, "con", "CTR-1004")).toBe("CO-1001 was made from this; it will keep a note of CTR-1004.");
    expect(deleteNote(rows, "inv", "INV-1012")).toBeNull();
  });
});

describe("creating linked documents", () => {
  const org = { company_name: "Selah Consulting", default_terms: "Net 15", default_tax_rate: 0, default_valid_days: 30 } as OrgSettings;
  const lk = { companies: [{ id: "c", name: "Ridgeline" }], engagements: [{ id: "e", company_id: "c", name: "Ridgeline — Review" }], contacts: [], locations: [], services: [], terms: [], units: [], methods: [] } as unknown as DocLookups;
  const src: DocFull = {
    id: "con", number: "CTR-1004", doc_type: "contract", status: "Signed", title: "Agreement", company_id: "c", engagement_id: "e", contact_id: "k1", bill_to_address: "1 Main",
    issue_date: "2026-09-01", due_date: null, valid_until: null, terms: null, client_po: null, tax_rate: 0, retainage_pct: 0, summary: null, notes: null,
    settings: {}, extras: {}, source_doc_id: null, sent_at: null, sections: [{ id: "s1", title: "Fees", sort: 0 }],
    lines: [{ id: "l1", section_id: "s1", item_no: null, service_id: null, code: null, description: "Fee", detail: null, qty: 1, rate: 1500, unit: "Each", is_reimbursable: false, sort: 0 }],
    discounts: [], options: [], payments: [], clauses: [],
  };
  it("a change order from a contract links back and copies company, engagement and contact", () => {
    const co = linkedDoc("change_order", src, org, [], lk, "2026-11-30");
    expect([co.doc_type, co.source_doc_id, co.company_id, co.engagement_id, co.contact_id]).toEqual(["change_order", "con", "c", "e", "k1"]);
    expect(co.extras.contract!.original).toBe(1500);
  });
  it("invoice remaining: one line for what's left, linked to the proposal", () => {
    const pro = { ...src, id: "pro", number: "PRO-1009", doc_type: "proposal" as const, title: "Vendor Review" };
    const inv = remainingInvoice(pro, 750, org, "2026-11-30", 750);
    expect([inv.source_doc_id, inv.company_id, inv.engagement_id, inv.contact_id]).toEqual(["pro", "c", "e", "k1"]);
    expect(inv.lines).toHaveLength(1);
    expect(inv.lines[0].description).toBe("Remaining Balance — Vendor Review");
    expect(inv.lines[0].detail).toMatch(/PRO-1009$/);
    expect(computeTotals(inv).total).toBe(750);
    expect(inv.extras.contract).toEqual({ original: 1500, prior_cos: 0, previously_billed: 750 });
  });
  it("duplicates are copies, not conversions: no link", () => {
    expect(duplicateDoc({ ...src, source_doc_id: "pro" }, "2026-11-30").source_doc_id).toBeNull();
  });
});
