"use client";
import Link from "next/link";
import { StudioHead } from "@/components/studio/Studio";
import { DetailsButton, type DetailRow } from "@/components/ui/DetailsPanel";
import { Icon } from "@/components/ui/Icon";
import { fmtDate } from "@/lib/types";
import type { InkNote } from "@/lib/ink";
import { openQuickCapture } from "./QuickCapture";
import { InkPreview } from "./InkPad";
import "./ink.css";

type Names = { companies: Record<string, string>; contacts: Record<string, string>; engagements: Record<string, string> };

/** Where a note opens: its engagement, else its company, else its contact. */
export const inkHref = (n: InkNote) => (n.engagement_id ? `/engagements/${n.engagement_id}` : n.company_id ? `/companies/${n.company_id}` : n.contact_id ? `/contacts/${n.contact_id}` : null);
export const inkLink = (n: InkNote, x: Names) => [n.contact_id && x.contacts[n.contact_id], n.company_id && x.companies[n.company_id], n.engagement_id && x.engagements[n.engagement_id]].filter(Boolean).join(" · ");

/** Ink Notes on the iPad Home (Main.dc.html): the latest Pencil notes, each linked, plus New Note. */
export function InkNotesCard({ notes, names, show = 3 }: { notes: InkNote[]; names: Names; show?: number }) {
  const rows = (): DetailRow[] => notes.map((n) => ({
    id: n.id, title: n.body.split("\n")[0] || "Drawing", sub: [inkLink(n, names) || "Not Linked", fmtDate(n.created_at)].join(" · "),
    pill: n.kind === "Task" ? { text: "Task", tone: "blue" } : undefined, href: inkHref(n) ?? undefined, group: n.kind === "Task" ? "Tasks" : "Notes",
  }));
  return (
    <div className="sh-card">
      <StudioHead title="Ink Notes" color="var(--sl-champagne)">
        {notes.length > show && <DetailsButton title="Ink Notes" color="var(--sl-champagne)" details={() => ({ number: notes.length, rows: rows(), groups: ["Notes", "Tasks"], empty: "No notes yet." })} />}
      </StudioHead>
      <div className="inknotes">
        {notes.slice(0, show).map((n) => {
          const href = inkHref(n), link = inkLink(n, names) || "Not Linked";
          const inner = <>
            {n.body ? <span className="hand">{n.body}</span> : <InkPreview strokes={n.strokes} height={56} />}
            <span className="lk" title={link}>{n.kind === "Task" ? "Task · " : ""}{link}</span>
          </>;
          return href ? <Link key={n.id} href={href} className="inknote">{inner}</Link> : <div key={n.id} className="inknote">{inner}</div>;
        })}
        <button type="button" className="inknote inknote-new" onClick={() => openQuickCapture()}><Icon name="edit" />New Note</button>
      </div>
    </div>
  );
}
