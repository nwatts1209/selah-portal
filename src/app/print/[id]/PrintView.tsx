"use client";
import "@/components/docs/docs.css";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { DocTemplate } from "@/components/docs/DocTemplate";
import { Certificate, type CertSigner } from "@/components/docs/Certificate";
import { computeTotals, effectiveStatus } from "@/lib/docs/pricing";
import type { ESig, Snapshot } from "@/lib/esignTypes";

type Payload = { code: string; status: string; kind: string; snapshot: Snapshot; snapshot_sha256: string; created_at: string; completed_at: string | null; signers: CertSigner[]; events: { at: string; action: string; detail: string | null }[] };

export function PrintView({ p, withCertificate }: { p: Payload; withCertificate: boolean }) {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const { doc, lookups, org, sourceNumber } = p.snapshot;
  const totals = computeTotals(doc);
  const signedAll = p.status === "Completed";
  const status = signedAll ? (doc.doc_type === "proposal" ? "Accepted" : doc.doc_type === "change_order" ? "Approved" : "Signed") : effectiveStatus({ ...doc, balance_due: totals.balanceDue }, new Date().toISOString().slice(0, 10));
  const esign = p.kind === "sign" ? p.signers.map((s) => ({ ...s, sig_type: s.sig_type as ESig["sig_type"] })) : undefined;
  const company = lookups.companies.find((c) => c.id === doc.company_id);
  if (!mounted) return null;
  const isSign = p.kind === "sign";
  const footer = `\u2713  Electronically signed via Selah Consulting · Envelope ${p.code} · Verify at portal.selahimpact.com/verify`;
  return createPortal(
    <div className="print-root" data-print-ready="1">
      {isSign && <style>{`@page{@bottom-left{content:"${footer}";font-family:Inter,sans-serif;font-size:7.5pt;color:#2F7D52}}`}</style>}
      {isSign && <p className="dp-envid">Envelope ID: {p.code}{signedAll ? " · Electronically signed" : " · Electronic signature in progress"}</p>}
      <DocTemplate doc={{ ...doc, status }} totals={totals} org={org} lookups={lookups} status={status} sourceNumber={sourceNumber} esign={esign} />
      {withCertificate && <div className="cert-break"><Certificate c={{ code: p.code, number: doc.number, title: doc.title, company: company?.legal_name || company?.name || "", snapshot_sha256: p.snapshot_sha256, created_at: p.created_at, completed_at: p.completed_at, signers: p.signers, events: p.events }} /></div>}
    </div>,
    document.body,
  );
}
