"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useToast } from "@/components/ui/Toast";
import { findingPill, firstName, isWaiting, longDate, money, releasePlans, savingsSummary } from "@/lib/portal/derive";
import Link from "next/link";
import { term } from "@/lib/terms";
import { approveSaving } from "@/lib/portal/actions";
import type { PortalFinding } from "@/lib/portal/types";
import { usePortal } from "./PortalContext";
import { Sheet } from "./parts";

export function SavingsView() {
  const p = usePortal();
  const router = useRouter();
  const toast = useToast();
  const [confirm, setConfirm] = useState<PortalFinding | null>(null);
  const [busy, setBusy] = useState(false);
  const s = savingsSummary(p.findings);
  const who = firstName(p.org.consultantName) || "We";
  const plans = releasePlans(p);

  async function approve(f: PortalFinding) {
    setBusy(true);
    const r = await approveSaving(f.id);
    setBusy(false);
    if (!r.ok) { toast(r.error, true); return; }
    setConfirm(null);
    toast(`Approved. ${who} will take it from here.`);
    router.refresh();
  }
  const ask = (f: PortalFinding) => router.push(`/portal/messages?about=${encodeURIComponent(f.title)}&e=${f.engagement_id}`);

  return (
    <>
      <div><h1>Savings</h1><p className="cp-sub">Approve the ones you want us to act on.</p></div>
      <section className="cp-card">
        <div className="cp-big">{money(s.total)}<small> / yr</small></div>
        <p className="cp-sub">Found so far · {money(s.inPlace)} already in place{s.waitingCount > 0 && <> · <span className="cp-wait">{s.waitingCount} waiting on you</span></>}</p>
      </section>
      <section className="cp-card">
        {p.findings.map((f) => {
          const pill = findingPill(f);
          return (
            <div key={f.id} className="cp-fd">
              <span className="t"><b>{f.title}</b>{f.category && <small>{f.category}</small>}</span>
              <span className="right">
                <span className="cp-amt">{money(f.annual_impact)}/yr</span>
                {isWaiting(f)
                  ? <>
                      <button type="button" className="btn primary sm" onClick={() => setConfirm(f)}>Approve</button>
                      <button type="button" className="btn sm" onClick={() => ask(f)}>Ask A Question</button>
                    </>
                  : <span className={`pill ${pill.cls}`}>{pill.text}</span>}
              </span>
            </div>
          );
        })}
        {!p.findings.length && !p.locked.length && <p className="cp-empty">We&apos;ll list savings here as we find them.</p>}
      </section>
      {p.engagements.filter((e) => e.report && (e.report.summary?.trim() || e.report.next_steps?.trim())).map((e) => (
        <section key={`r${e.id}`} className="cp-card cp-report" aria-label={`Your Report For ${e.name}`}>
          <span className="cp-eyebrow">Your Report · {e.name}</span>
          {e.report!.summary?.trim() && <div><b>Summary</b><p>{e.report!.summary}</p></div>}
          {e.report!.next_steps?.trim() && <div><b>Next Steps</b><p>{e.report!.next_steps}</p></div>}
        </section>
      ))}
      {plans.map((pl) => (
        <section key={pl.e.id} className="cp-card cp-lockcard" aria-label={`Locked Sections For ${pl.e.name}`}>
          <span className="cp-eyebrow">{pl.e.name}</span>
          {pl.steps.map((st) => st.opens > 0 && (
            <div key={st.n} className="cp-lockgrp">
              <b>{pl.steps.length > 1 ? `Opens After Payment ${st.n}` : `Opens When ${term("invoice").singular} Is Paid`}</b>
              {pl.locked.filter((l) => l.step === st.n).map((l) => (
                <div key={l.id} className="cp-locked"><span className="lk" aria-hidden>🔒</span><span className="t"><b>{l.category ?? "Finding"}</b><i aria-hidden /><i aria-hidden /></span></div>
              ))}
            </div>
          ))}
          {pl.invoice && <div className="cp-plan">
            <span className="cp-eyebrow">{pl.steps.length > 1 ? "Your Payment Plan" : "To Open The Rest"}</span>
            {pl.steps.map((st) => (
              <div key={st.n} className={`cp-pstep ${st.paid ? "done" : ""}`}>
                <span className="n" aria-hidden>{st.paid ? "✓" : st.n}</span>
                <span className="t"><b>{pl.steps.length > 1 ? `Payment ${st.n} · ` : ""}{money(st.amount)}</b>
                  <small>{st.paid ? "Paid" : pl.invoice?.due_date ? `Due ${longDate(pl.invoice.due_date)}` : "Not Paid Yet"}{st.opens ? ` · Opens ${st.opens} ${st.opens === 1 ? "Section" : "Sections"}` : ""}</small></span>
              </div>
            ))}
            <Link className="btn primary" href="/portal/invoices">See {term("invoice").singular}</Link>
          </div>}
        </section>
      ))}
      {confirm && (
        <Sheet title="Approve This Change?" onClose={() => !busy && setConfirm(null)}>
          <div className="cp-step now"><i className="dot" /><div>
            <span className="cp-eyebrow">Saves About</span><b>{money(confirm.annual_impact)} a year</b>
            <p><b style={{ fontSize: 15, display: "inline" }}>{confirm.title.replace(/[.!?]+$/, "")}.</b>{confirm.recommendation ? ` ${confirm.recommendation}` : ""}</p>
            {Number(confirm.one_time_cost ?? 0) > 0 && <p>One-time cost: {money(confirm.one_time_cost)}</p>}
          </div></div>
          <div className="cp-step"><i className="dot" /><div>
            <span className="cp-eyebrow">What Happens Next</span>
            <p>{who} makes the calls and handles the paperwork. You&apos;ll get a message when it&apos;s done.</p>
          </div></div>
          <div className="cp-sheet-actions">
            <button type="button" className="btn" onClick={() => setConfirm(null)} disabled={busy} data-autofocus>Not Yet</button>
            <button type="button" className="btn primary" onClick={() => approve(confirm)} disabled={busy}>{busy ? "Approving…" : "Yes, Approve"}</button>
          </div>
        </Sheet>
      )}
    </>
  );
}
