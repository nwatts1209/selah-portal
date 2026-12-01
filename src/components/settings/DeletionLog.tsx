"use client";
import { DataTable } from "@/components/ui/DataTable";
import { Help } from "@/components/ui/Help";
import { fmtDate } from "@/lib/types";
import { term } from "@/lib/terms";

export type DeletionLogRow = {
  id: string; at: string; user_email: string | null; table_name: string; label: string | null; tier: number | null;
  action: string; reason: string | null; kept_files: { path?: string }[] | null;
};

const TIER_PILL: Record<number, string> = { 1: "p-mute", 2: "p-att", 3: "p-bad" };
const kindOf = (t: string) => (t === "documents" ? term("document").singular : t === "companies" ? term("company").singular : t.replace(/_/g, " "));

/** Read-only list of protected deletes and company delete / restore (append-only log). */
export function DeletionLog({ rows }: { rows: DeletionLogRow[] }) {
  return (
    <section className="card size-xl">
      <div className="c-h"><span className="dot" /><h3>Deletion Log</h3><span className="meta">{rows.length}</span>
        <Help label="About The Deletion Log">Every sent, signed or paid {term("document").inSentence} that was deleted, and every {term("company").inSentence} deleted or restored. Entries can&apos;t be changed or removed. Signed PDFs are kept.</Help>
      </div>
      <DataTable tableKey="deletion-log" rows={rows} empty="Nothing has been deleted yet."
        columns={[
          { key: "at", label: "Date", width: 1.2, text: (r) => fmtDate(r.at), sortValue: (r) => r.at, render: (r) => <span className="mono">{fmtDate(r.at)}</span> },
          { key: "what", label: "What", width: 3.2, text: (r) => `${r.action === "Restored" ? "Restored: " : ""}${r.label || kindOf(r.table_name)}`,
            render: (r) => <span className="ell">{r.action === "Restored" && <span className="pill p-done" style={{ marginRight: 6 }}>Restored</span>}{r.label || kindOf(r.table_name)}{(r.kept_files?.length ?? 0) > 0 && <span className="pill p-info" style={{ marginLeft: 6 }} title="The signed PDF was kept">PDF Kept</span>}</span> },
          { key: "tier", label: "Tier", width: 0.8, numeric: true, text: (r) => String(r.tier ?? "—"), sortValue: (r) => r.tier ?? 0,
            render: (r) => r.tier ? <span className={`pill ${TIER_PILL[r.tier] ?? "p-mute"}`}>{r.tier}</span> : "—" },
          { key: "reason", label: "Reason", width: 2.4, text: (r) => r.reason ?? "—" },
          { key: "by", label: "By", width: 1.8, text: (r) => r.user_email ?? "—" },
        ]} />
    </section>
  );
}
