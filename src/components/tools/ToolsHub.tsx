"use client";
import "./tools.css";
import { RearrangeButton } from "@/components/ui/Tiles";
import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { PageHeader } from "@/components/ui/PageHeader";
import { Tiles } from "@/components/ui/Tiles";
import { DataTable } from "@/components/ui/DataTable";
import { InfoTip } from "@/components/ui/InfoTip";
import { Icon } from "@/components/ui/Icon";
import { term } from "@/lib/terms";
import { fmtDate } from "@/lib/types";
import { CALCULATORS, CALC_CATS, calcById, money } from "@/lib/calculators";
import type { SavedCalc } from "@/lib/tools/data";

export const CALC_STATUS_PILL: Record<string, string> = { Recommended: "p-att", Attached: "p-done", "Engagement Started": "p-info", Saved: "p-mute", Dismissed: "p-mute" };

/** Tools page: calculator tiles (rearrangeable) and every calculation saved to a company. */
export function ToolsHub({ saved, company = null }: { saved: SavedCalc[]; company?: string | null }) {
  const [cat, setCat] = useState<string>("All");
  const [editing, setEditing] = useState(false);
  const router = useRouter();
  const co = term("company");
  const list = CALCULATORS.filter((c) => cat === "All" || c.cat === cat);
  const open = saved.filter((s) => s.status === "Recommended");
  const openValue = open.reduce((a, s) => a + (s.annual_value ?? 0), 0);

  return (
    <>
      <PageHeader eyebrow="Work" title="Tools" sub="Quick calculators for sales calls and engagements. Type numbers, see results instantly, save them to a client."
        actions={!editing && <RearrangeButton onClick={() => setEditing(true)} />} />
      <div className="tabs" role="tablist" aria-label="Calculator Types">
        {["All", ...CALC_CATS].map((c) => <button key={c} role="tab" aria-selected={cat === c} className={`tab ${cat === c ? "on" : ""}`} onClick={() => setCat(c)}>
          {c} <span className="cnt">{c === "All" ? CALCULATORS.length : CALCULATORS.filter((x) => x.cat === c).length}</span></button>)}
      </div>
      <Tiles pageKey="tools-hub" editing={editing} setEditing={setEditing} tiles={list.map((c) => ({
        id: c.id, title: c.name, w: 8, color: c.color,
        action: <InfoTip text={<><b>Use when:</b> {c.info.what}</>} label={`When to use ${c.name}`} placement="bottom" />,
        body: (
          <Link href={`/tools/${c.id}${company ? `?company=${company}` : ""}`} className="thub-tile" style={{ "--c": c.color } as React.CSSProperties}>
            <span className="thub-ic"><Icon name={c.icon} /></span>
            <p>{c.blurb}</p>
            <span className="thub-ex">{c.example}</span>
            <span className="linkbtn" style={{ fontSize: 13 }}>Open Calculator →</span>
          </Link>
        ),
      }))} />

      <section className="card" style={{ "--c": "var(--sl-violet)", marginTop: 4 } as React.CSSProperties}>
        <div className="c-h"><span className="dot" /><h3>Saved Calculations</h3>
          <span className="meta">{open.length ? `${open.length} Open Recommendations · ${money(openValue)}/yr` : `${saved.length} Saved`}</span></div>
        <DataTable tableKey="tools-saved" rows={saved} onRowClick={(s) => router.push(`/tools/${s.calc_key}?saved=${s.id}`)} rowHref={(s) => `/tools/${s.calc_key}?saved=${s.id}`}
          empty={`Nothing saved yet. Open a calculator and use Save To A ${co.singular}.`}
          columns={[
            { key: "company", label: co.singular, width: 2, text: (s) => s.company_name ?? "", render: (s) => <b className="ell">{s.company_name ?? "—"}</b> },
            { key: "calc", label: "Calculator", width: 1.8, text: (s) => calcById(s.calc_key)?.name ?? s.calc_key },
            { key: "summary", label: "Result", width: 3.4, text: (s) => s.summary ?? s.title },
            { key: "value", label: "Value / Yr", width: 1.2, numeric: true, text: (s) => (s.annual_value ? money(s.annual_value) : "—"), sortValue: (s) => s.annual_value ?? 0 },
            { key: "status", label: "Status", width: 1.6, text: (s) => s.status, render: (s) => <span className={`pill ${CALC_STATUS_PILL[s.status] ?? "p-mute"}`}>{s.status}</span> },
            { key: "created_at", label: "Saved", width: 1.2, text: (s) => fmtDate(s.created_at), sortValue: (s) => s.created_at, render: (s) => <span className="mono">{fmtDate(s.created_at)}</span> },
          ]} />
      </section>
    </>
  );
}
