import { describe, expect, it } from "vitest";
import {
  BULK_REFUSED, bulkAllowed, cleanCode, confirmMatches, confirmWordFor, docTier, friendlyCodeError, isCode, isReason, logLabel, readyToDelete, tierFor,
} from "./deletePolicy";
import { summarize } from "./bulk";
import { companyPickList, isDeleted, liveCompanies } from "./companies";

describe("docTier", () => {
  it("Tier 1: drafts never sent, and voided drafts", () => {
    expect(docTier({ status: "Draft" })).toBe(1);
    expect(docTier({ status: "Draft", sent_at: null, amount_paid: 0, requests: [] })).toBe(1);
    expect(docTier({ status: "Void" })).toBe(1);
  });
  it("Tier 2: anything that left the building or has money / signature activity", () => {
    for (const status of ["Sent", "Viewed", "Pending Approval", "Accepted", "Approved", "Declined", "Partially Paid", "Paid", "Overdue", "Expired"])
      expect(docTier({ status })).toBe(2);
    expect(docTier({ status: "Draft", sent_at: "2026-11-01T00:00:00Z" })).toBe(2); // sent then put back to Draft
    expect(docTier({ status: "Void", sent_at: "2026-11-01T00:00:00Z" })).toBe(2);  // voided after sending
    expect(docTier({ status: "Draft", amount_paid: "25.00" })).toBe(2);
    expect(docTier({ status: "Draft", requests: [{ kind: "email", status: "Sent" }] })).toBe(2);
  });
  it("Tier 2: partly signed (some signers signed, not all)", () => {
    expect(docTier({ status: "Sent", requests: [{ kind: "sign", status: "Sent", signers: [{ status: "Signed" }, { status: "Viewed" }] }] })).toBe(2);
  });
  it("Tier 3: fully signed by all parties", () => {
    expect(docTier({ status: "Accepted", requests: [{ kind: "sign", status: "Completed" }] })).toBe(3);
    expect(docTier({ status: "Sent", requests: [{ kind: "sign", status: "Sent", signers: [{ status: "Signed" }, { signed_at: "2026-11-02" }] }] })).toBe(3);
    expect(docTier({ status: "Approved", requests: [{ kind: "sign", status: "Sent", signed_pdf_path: "SIG-1.pdf" }] })).toBe(3);
    for (const status of ["Signed", "Active", "Completed", "Final"]) expect(docTier({ status })).toBe(3);
  });
  it("an email-only request with no signers is never 'fully signed'", () => {
    expect(docTier({ status: "Sent", requests: [{ kind: "email", status: "Sent", signers: [] }] })).toBe(2);
  });
  it("only documents can be above Tier 1", () => {
    expect(tierFor("contacts", { status: "Signed" })).toBe(1);
    expect(tierFor("documents", { status: "Signed" })).toBe(3);
    expect(tierFor("documents", null)).toBe(1);
  });
});

describe("bulk uses the same rules", () => {
  it("only Tier 1 can go in bulk", () => {
    expect(bulkAllowed(1)).toBe(true);
    expect(bulkAllowed(2)).toBe(false);
    expect(bulkAllowed(3)).toBe(false);
  });
  it("the refusal reads well in the bulk summary", () => {
    expect(summarize("Deleted", 1, [{ id: "a", reason: BULK_REFUSED }, { id: "b", reason: BULK_REFUSED }]))
      .toBe("Deleted 1. 2 couldn't be deleted because sent, signed or paid ones must be deleted on their own (open each one to confirm).");
  });
});

describe("confirm text", () => {
  it("Tier 1 needs DELETE exactly", () => {
    expect(confirmWordFor(1, "P-1007")).toBe("DELETE");
    expect(confirmMatches(1, "DELETE")).toBe(true);
    expect(confirmMatches(1, "delete")).toBe(false);
    expect(confirmMatches(1, "DELETE ")).toBe(false);
    expect(confirmMatches(1, "")).toBe(false);
  });
  it("Tier 2/3 need the document number (spaces and case don't matter)", () => {
    expect(confirmWordFor(2, "P-1007")).toBe("P-1007");
    expect(confirmMatches(2, "P-1007", "P-1007")).toBe(true);
    expect(confirmMatches(3, " p-1007 ", "P-1007")).toBe(true);
    expect(confirmMatches(2, "P-1008", "P-1007")).toBe(false);
    expect(confirmMatches(2, "DELETE", "P-1007")).toBe(false);
    expect(confirmMatches(2, "", "P-1007")).toBe(false);
  });
  it("falls back to DELETE when a document has no number", () => {
    expect(confirmWordFor(2, null)).toBe("DELETE");
    expect(confirmMatches(2, "DELETE", null)).toBe(true);
  });
  it("codes are 6 digits; reasons need a few characters", () => {
    expect(isCode("123456")).toBe(true);
    expect(isCode("123 456")).toBe(true);
    expect(cleanCode(" 12 34 56 ")).toBe("123456");
    expect(isCode("12345")).toBe(false);
    expect(isCode("abcdef")).toBe(false);
    expect(isReason("dup")).toBe(false);
    expect(isReason("   duplicate   ")).toBe(true);
  });
  it("the Delete button turns on only when every requirement is met", () => {
    expect(readyToDelete(1, { typed: "DELETE" })).toBe(true);
    expect(readyToDelete(2, { typed: "P-1007" }, "P-1007")).toBe(true);
    expect(readyToDelete(2, { typed: "DELETE" }, "P-1007")).toBe(false);
    expect(readyToDelete(3, { typed: "P-1007" }, "P-1007")).toBe(false);
    expect(readyToDelete(3, { typed: "P-1007", code: "123456" }, "P-1007")).toBe(false);
    expect(readyToDelete(3, { typed: "P-1007", code: "123456", reason: "Duplicate copy" }, "P-1007")).toBe(true);
    expect(readyToDelete(3, { typed: "P-1008", code: "123456", reason: "Duplicate copy" }, "P-1007")).toBe(false);
  });
});

describe("messages and labels", () => {
  it("rate limits read as 'wait a minute'", () => {
    expect(friendlyCodeError("For security purposes, you can only request this after 42 seconds.")).toMatch(/Wait a minute/);
    expect(friendlyCodeError("Token has expired or is invalid")).toMatch(/didn't work/);
    expect(friendlyCodeError("Error sending magic link email")).toMatch(/couldn't be sent/);
  });
  it("builds the log label", () => {
    expect(logLabel(["P-1007", "Proposal", null, " Ridgeline HVAC "])).toBe("P-1007 · Proposal · Ridgeline HVAC");
  });
});

describe("company soft delete helpers", () => {
  const list = [{ id: "a", name: "Alpha" }, { id: "b", name: "Beta", deleted_at: "2026-12-01T00:00:00Z" }, { id: "c", name: "Cee", deleted_at: null }];
  it("hides deleted companies", () => {
    expect(isDeleted(list[1])).toBe(true);
    expect(isDeleted(list[2])).toBe(false);
    expect(liveCompanies(list).map((c) => c.id)).toEqual(["a", "c"]);
  });
  it("keeps the one a form already points at, marked deleted", () => {
    expect(liveCompanies(list, "b").map((c) => c.id)).toEqual(["a", "b", "c"]);
    expect(companyPickList(list, "b").map((c) => c.label)).toEqual(["Alpha", "Beta (Deleted)", "Cee"]);
    expect(companyPickList(list).map((c) => c.label)).toEqual(["Alpha", "Cee"]);
  });
});
