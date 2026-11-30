import { afterEach, describe, expect, it } from "vitest";
import { pluralOf, setTermOverrides, term } from "./terms";
import { FORMS, WRITABLE } from "./forms";
import { DOC_TYPES } from "./docs/types";

afterEach(() => setTermOverrides(null));

describe("terms", () => {
  it("reads the standard words when nothing is renamed", () => {
    expect(term("company").plural).toBe("Companies");
    expect(term("engagement").inSentencePlural).toBe("engagements");
    expect(term("service").short).toBe("Bill");
    expect(pluralOf(term("role").short)).toBe("Roles");
    expect(pluralOf(term("changeOrder").short)).toBe("COs");
  });

  it("derives every form from a renamed Standard", () => {
    setTermOverrides({ company: { standard: "Client" }, engagement: { standard: "Project" } });
    const c = term("company");
    expect([c.singular, c.plural, c.possessive, c.pluralPossessive, c.inSentence, c.inSentencePlural]).toEqual(["Client", "Clients", "Client's", "Clients'", "client", "clients"]);
    expect(term("engagement").plural).toBe("Projects");
    expect(term("contact").plural).toBe("Contacts");
  });

  it("form labels and document types follow renames at read time", () => {
    expect(FORMS.companies[0].label).toBe("Company Name");
    expect(DOC_TYPES.invoice.label).toBe("Invoice");
    setTermOverrides({ company: { standard: "Client" }, invoice: { standard: "Bill" }, engagement: { standard: "Project" } });
    expect(FORMS.companies[0].label).toBe("Client Name");
    expect(FORMS.contacts.find((f) => f.name === "company_id")?.label).toBe("Client");
    expect(FORMS.engagements.find((f) => f.name === "engagement_type_id")?.label).toBe("Project Type");
    expect(DOC_TYPES.invoice.label).toBe("Bill");
    expect(DOC_TYPES.change_order.blurb).toContain("signed project");
  });

  it("keeps the writable column list based on field names", () => {
    expect(WRITABLE.companies).toContain("name");
    expect(WRITABLE.companies).toContain("logo_path");
    expect(WRITABLE.engagements).toContain("company_id");
    expect(Object.keys(FORMS)).toContain("engagement_meetings");
  });
});
