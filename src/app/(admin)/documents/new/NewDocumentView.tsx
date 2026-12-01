"use client";
import "@/components/docs/docs.css";
import { useMemo, useState } from "react";
import Link from "next/link";
import { PageHeader } from "@/components/ui/PageHeader";
import { Icon } from "@/components/ui/Icon";
import { term } from "@/lib/terms";
import { DOC_TYPES, type DocTemplateRow, type DocType } from "@/lib/docs/types";

type Card = { key: string; name: string; blurb: string; category: string; href: string; kind: "blank" | "letter" | "memo" | "agreement" | "billing"; signatures: boolean; pill?: string };

const BUILT_IN: { type: Exclude<DocType, "document">; category: string; kind: Card["kind"]; signatures: boolean }[] = [
  { type: "proposal", category: "Sales & Billing", kind: "billing", signatures: true },
  { type: "invoice", category: "Sales & Billing", kind: "billing", signatures: false },
  { type: "contract", category: "Agreements", kind: "agreement", signatures: true },
  { type: "change_order", category: "Agreements", kind: "agreement", signatures: true },
];

/** Start A New Document: the built-in document types plus every saved template, grouped by category. */
export function NewDocumentView({ templates, companyId, engagementId }: { templates: DocTemplateRow[]; companyId: string | null; engagementId: string | null }) {
  const [cat, setCat] = useState("All");
  const [q, setQ] = useState("");
  const link = (params: Record<string, string>) => {
    const p = new URLSearchParams(params);
    if (companyId) p.set("company", companyId);
    if (engagementId) p.set("engagement", engagementId);
    return `/documents?${p}`;
  };
  const cards: Card[] = useMemo(() => [
    ...templates.map((t): Card => ({
      key: t.id, name: t.name, blurb: t.description ?? "", category: t.category, signatures: t.show_signatures,
      kind: !t.body && !t.sections.length ? "blank" : t.sections.length || t.show_signatures ? "agreement" : t.title ? "memo" : "letter",
      href: link({ new: "document", template: t.id }),
    })),
    ...BUILT_IN.map((b): Card => ({ key: b.type, name: DOC_TYPES[b.type].label, blurb: DOC_TYPES[b.type].blurb, category: b.category, kind: b.kind, signatures: b.signatures, pill: DOC_TYPES[b.type].prefix, href: link({ new: b.type }) })),
  // eslint-disable-next-line react-hooks/exhaustive-deps
  ], [templates, companyId, engagementId]);
  const cats = ["All", ...Array.from(new Set(cards.map((c) => c.category)))];
  const s = q.trim().toLowerCase();
  const shown = cards.filter((c) => (cat === "All" || c.category === cat) && (!s || `${c.name} ${c.blurb} ${c.category}`.toLowerCase().includes(s)));
  const doc = term("document");
  return (
    <>
      <PageHeader eyebrow={`${doc.singular} Studio`} title={`Start A New ${doc.singular}`}
        sub="Pick a starting point. Templates fill in the client's name, address and dates, and everything prints on your letterhead."
        crumb={<div className="crumb"><Link href="/documents">← Back To {doc.singular} Studio</Link></div>}
        actions={<Link className="btn" href="/settings?s=templates"><Icon name="sliders" />Manage Templates</Link>} />
      <div className="nd">
        <nav className="card nd-cats" aria-label="Template Categories">
          {cats.map((c) => (
            <button key={c} type="button" className={cat === c ? "on" : ""} aria-current={cat === c ? "true" : undefined} onClick={() => setCat(c)}>
              <span className="ell">{c}</span><small>{c === "All" ? cards.length : cards.filter((x) => x.category === c).length}</small>
            </button>
          ))}
        </nav>
        <div className="nd-main">
          <div className="searchbox nd-search"><label className="fl" htmlFor="nd-q" style={{ position: "absolute", width: 1, height: 1, overflow: "hidden", clip: "rect(0 0 0 0)" }}>Search Templates</label>
            <Icon name="search" /><input id="nd-q" className="inp" type="search" placeholder="Search Templates…" value={q} onChange={(e) => setQ(e.target.value)} /></div>
          <div className="nd-grid">
            {shown.map((c) => (
              <Link key={c.key} href={c.href} className="nd-card">
                <Thumb kind={c.kind} signatures={c.signatures} />
                <b>{c.name}</b>
                <p>{c.blurb}</p>
                <span className="nd-tags"><span className="tag">{c.category}</span>{c.pill && <span className="tag">{c.pill}</span>}{c.signatures && <span className="pill p-done">Signatures</span>}</span>
              </Link>
            ))}
            {shown.length === 0 && <div className="empty-state" style={{ gridColumn: "1 / -1" }}>No templates match “{q}”.</div>}
          </div>
          <p className="note" style={{ marginTop: 12 }}>Tip: open any {doc.inSentence} and choose <b>Save As Template</b> to reuse it here.</p>
        </div>
      </div>
    </>
  );
}

/** A tiny sketch of the page so templates are easy to tell apart. */
function Thumb({ kind, signatures }: { kind: Card["kind"]; signatures: boolean }) {
  const ln = (w: number, h?: boolean, k?: number) => <i key={`${w}-${k}`} className={h ? "h" : ""} style={{ width: `${w}%` }} />;
  const rows: Record<Card["kind"], React.ReactNode[]> = {
    blank: [],
    letter: [ln(30), ln(45, false, 1), ln(40, false, 2), ln(90, false, 3), ln(95, false, 4), ln(85, false, 5), ln(60, false, 6)],
    memo: [ln(55, true), ln(80), ln(70, false, 1), ln(55, true, 1), ln(90, false, 2), ln(75, false, 3)],
    agreement: [ln(70, true), ln(95), ln(90, false, 1), ln(40, true, 1), ln(95, false, 2), ln(80, false, 3), ln(40, true, 2), ln(90, false, 4)],
    billing: [ln(60, true), ln(100, false, 9), ln(100, false, 8), ln(100, false, 7), ln(45, true, 1), ln(35, false, 2)],
  };
  return (
    <span className="nd-thumb" aria-hidden="true">
      <span className="nd-lh"><em /><span /></span>
      {rows[kind]}
      {signatures && <span className="nd-sig"><span /><span /></span>}
    </span>
  );
}
