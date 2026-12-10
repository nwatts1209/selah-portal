import { describe, expect, it } from "vitest";
import { addDays, dueFromChoice, missingTemplates, taskFromTemplate, templateDue } from "./taskTemplates";
import type { TaskTemplate } from "./types";

const T = (id: string, title: string, sort: number, due_days: number | null = 0): TaskTemplate => ({ id, service_id: "s", title, client_action: false, assigned_to: null, due_days, notes: null, sort });

describe("taskTemplates", () => {
  it("adds days across months and years", () => {
    expect(addDays("2026-12-28", 7)).toBe("2027-01-04");
    expect(addDays("2026-03-07", 1)).toBe("2026-03-08");
  });
  it("counts due dates from the start date, or today when there isn't one", () => {
    expect(templateDue({ due_days: 5 }, "2026-12-14", "2026-12-10")).toBe("2026-12-19");
    expect(templateDue({ due_days: 2 }, null, "2026-12-10")).toBe("2026-12-12");
    expect(templateDue({ due_days: null }, "2026-12-14", "2026-12-10")).toBeNull();
  });
  it("skips templates already on the engagement by id or title, in template order", () => {
    const tpl = [T("b", "Line-Item Review", 2), T("a", "Kickoff Call", 0), T("c", "Upload Vendor List", 1)];
    const out = missingTemplates(tpl, [{ title: "kickoff  call", template_id: null }, { title: "Renamed", template_id: "c" }]);
    expect(out.map((t) => t.id)).toEqual(["b"]);
  });
  it("builds the task row", () => {
    const r = taskFromTemplate({ ...T("a", "Kickoff Call", 3, 1), client_action: true, notes: "Bring agenda" }, "e1", "2026-12-14", "2026-12-10");
    expect(r).toMatchObject({ engagement_id: "e1", template_id: "a", due_date: "2026-12-15", client_action: true, notes: "Bring agenda", status: "To Do" });
  });
  it("turns quick choices into dates", () => {
    expect(dueFromChoice("In 1 Week", "2026-12-10")).toBe("2026-12-17");
    expect(dueFromChoice("No Date", "2026-12-10")).toBeNull();
    expect(dueFromChoice("Pick A Date", "2026-12-10", "2027-01-02")).toBe("2027-01-02");
  });
});
