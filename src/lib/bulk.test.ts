import { describe, expect, it } from "vitest";
import { BULK_EDIT, bulkFields, bulkWritable, countOf, friendlyBulkError, headerState, isConfirmText, previewNames, selectRange, summarize, toCsv } from "./bulk";
import { WRITABLE } from "./forms";

const order = ["a", "b", "c", "d", "e"];

describe("selectRange", () => {
  it("toggles one row without an anchor", () => {
    expect([...selectRange(order, new Set(), null, "c", true)]).toEqual(["c"]);
    expect([...selectRange(order, new Set(["c"]), null, "c", false)]).toEqual([]);
  });
  it("selects everything between the anchor and the clicked row, either direction", () => {
    expect([...selectRange(order, new Set(["b"]), "b", "d", true)].sort()).toEqual(["b", "c", "d"]);
    expect([...selectRange(order, new Set(["d"]), "d", "a", true)].sort()).toEqual(["a", "b", "c", "d"]);
  });
  it("clears a range when the clicked box is being unticked", () => {
    expect([...selectRange(order, new Set(order), "b", "d", false)].sort()).toEqual(["a", "e"]);
  });
  it("falls back to a single toggle when the anchor is no longer shown", () => {
    expect([...selectRange(order, new Set(), "zz", "e", true)]).toEqual(["e"]);
  });
  it("keeps selections outside the range", () => {
    expect([...selectRange(order, new Set(["a"]), "c", "e", true)].sort()).toEqual(["a", "c", "d", "e"]);
  });
});

describe("headerState", () => {
  it("reports none / some / all for the rows shown", () => {
    expect(headerState(order, new Set())).toBe("none");
    expect(headerState(order, new Set(["a", "zz"]))).toBe("some");
    expect(headerState(order, new Set(order))).toBe("all");
  });
});

describe("isConfirmText", () => {
  it("only accepts DELETE exactly", () => {
    expect(isConfirmText("DELETE")).toBe(true);
    for (const s of ["delete", "Delete", "DELETE ", " DELETE", "DELET", "", null, undefined, "DELETED"]) expect(isConfirmText(s as string)).toBe(false);
  });
});

describe("friendlyBulkError", () => {
  it("names what a record is used by", () => {
    const msg = 'update or delete on table "companies" violates foreign key constraint "documents_company_id_fkey" on table "documents"';
    expect(friendlyBulkError(msg)).toBe("It's used by other records (e.g. a document).");
    const eng = 'update or delete on table "services" violates foreign key constraint "x" on table "engagements"';
    expect(friendlyBulkError(eng)).toBe("It's used by other records (e.g. an engagement).");
  });
  it("translates permission, duplicate and check errors", () => {
    expect(friendlyBulkError("new row violates row-level security policy")).toMatch(/permission/);
    expect(friendlyBulkError("duplicate key value violates unique constraint")).toMatch(/duplicate/);
    expect(friendlyBulkError('new row violates check constraint "x"')).toMatch(/isn't allowed/);
  });
});

describe("summarize", () => {
  it("groups failures by reason in plain words", () => {
    const f = [{ id: "1", reason: "It's used by other records (e.g. an engagement)." }, { id: "2", reason: "It's used by other records (e.g. an engagement)." }];
    expect(summarize("Deleted", 5, f)).toBe("Deleted 5. 2 couldn't be deleted because they're used by other records (e.g. an engagement).");
    expect(summarize("Deleted", 1, [f[0]])).toBe("Deleted 1. 1 couldn't be deleted because it's used by other records (e.g. an engagement).");
    expect(summarize("Updated", 7, [])).toBe("Updated 7.");
  });
});

describe("helpers", () => {
  it("previews the first names and counts the rest", () => {
    const names = Array.from({ length: 11 }, (_, i) => `N${i}`);
    expect(previewNames(names)).toEqual({ shown: names.slice(0, 8), more: 3 });
    expect(previewNames(["a"])).toEqual({ shown: ["a"], more: 0 });
  });
  it("counts with the right word", () => {
    expect(countOf(1, "company")).toBe("1 Company");
    expect(countOf(3, "company")).toBe("3 Companies");
    expect(countOf(2, { singular: "Post", plural: "Posts" })).toBe("2 Posts");
  });
  it("writes safe CSV", () => {
    expect(toCsv(["Name", "Note"], [["Acme, Inc", 'Say "hi"'], ["=SUM(A1)", "ok"]])).toBe('Name,Note\r\n"Acme, Inc","Say ""hi"""\r\n\'=SUM(A1),ok');
  });
});

describe("bulk field allow-lists", () => {
  it("only ever allows columns the table's forms may write", () => {
    for (const t of Object.keys(BULK_EDIT)) {
      const cols = bulkWritable(t);
      if (WRITABLE[t]) for (const c of cols) expect(WRITABLE[t]).toContain(c);
      expect(bulkFields(t).map((f) => f.name).sort()).toEqual([...BULK_EDIT[t]].sort());
    }
  });
  it("never offers free-text names, notes or money in bulk", () => {
    for (const t of Object.keys(BULK_EDIT)) for (const c of BULK_EDIT[t]) expect(["name", "notes", "internal_notes", "title", "fee_amount", "storage_path"]).not.toContain(c);
  });
});
