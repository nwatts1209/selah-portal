"use client";
import "./tools.css";
import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { useToast } from "@/components/ui/Toast";
import { term } from "@/lib/terms";
import { fmtDate } from "@/lib/types";
import { calcById, money } from "@/lib/calculators";
import { setCalculationStatus } from "@/lib/tools/actions";
import type { SavedCalc } from "@/lib/tools/data";

/**
 * Calculator results saved to a company. Open ones are leads: each shows the dollar opportunity and offers
 * Start Engagement (prefilled with the right service), Open In Calculator, or Dismiss.
 * In an engagement it lists the calculations attached to it.
 */
export function RecommendedSolutions({ calcs, companyId, types, mode = "company" }: {
  calcs: SavedCalc[]; companyId: string; types: { id: string; name: string }[]; mode?: "company" | "engagement";
}) {
  const [showAll, setShowAll] = useState(false);
  const router = useRouter(); const toast = useToast();
  const eng = term("engagement");
  const visible = mode === "engagement" ? calcs : calcs.filter((c) => showAll || c.status !== "Dismissed");
  const hidden = calcs.length - visible.length;

  async function status(id: string, s: "Dismissed" | "Recommended") {
    const r = await setCalculationStatus(id, s);
    if (!r.ok) return toast(r.error ?? "Could not update.", true);
    toast(s === "Dismissed" ? "Dismissed" : "Restored"); router.refresh();
  }
  if (!calcs.length) return <p className="note">{mode === "engagement" ? "No calculations attached yet. Use Tools and pick this engagement when saving." : <>Nothing yet. Run a calculator in <Link href="/tools" className="linkbtn">Tools</Link> and use Save To A Company: if there&apos;s no matching {eng.inSentence}, it shows here as a lead.</>}</p>;

  return (
    <>
      <ul className="recs">
        {visible.map((c) => {
          const calc = calcById(c.calc_key); const type = types.find((t) => t.name === c.suggested_type);
          const lead = c.status === "Recommended";
          return (
            <li key={c.id} className={c.status === "Dismissed" ? "dismissed" : lead ? "" : "attached"}>
              <span style={{ minWidth: 0 }}><b className="ell">{c.title}</b><small>{c.summary}</small>
                <small>{calc?.name ?? c.calc_key} · {fmtDate(c.created_at)}{c.engagement_name ? ` · ${c.engagement_name}` : ""}{lead && c.suggested_type ? ` · Suggests: ${c.suggested_type}` : ""}</small></span>
              <span className="rv">{c.annual_value ? `${money(c.annual_value)}/yr` : ""}</span>
              <span className="ra">
                {lead && <Link className="btn sm primary" href={`/engagements?new=1&company=${companyId}${type ? `&type=${type.id}` : ""}&calc=${c.id}`}>Start {eng.singular}</Link>}
                <Link className="btn sm" href={`/tools/${c.calc_key}?saved=${c.id}`}>Open In Calculator</Link>
                {mode === "company" && (c.status === "Dismissed"
                  ? <button className="btn sm ghost" onClick={() => status(c.id, "Recommended")}>Restore</button>
                  : lead && <button className="btn sm ghost" onClick={() => status(c.id, "Dismissed")}>Dismiss</button>)}
                {!lead && c.status !== "Dismissed" && <span className="pill p-done" style={{ alignSelf: "center" }}>{c.status}</span>}
              </span>
            </li>
          );
        })}
      </ul>
      {mode === "company" && (hidden > 0 || showAll) && <button className="linkbtn" style={{ marginTop: 8 }} onClick={() => setShowAll(!showAll)}>{showAll ? "Hide Dismissed" : `Show ${hidden} Dismissed`}</button>}
    </>
  );
}
