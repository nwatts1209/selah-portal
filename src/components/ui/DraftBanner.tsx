"use client";
import { useEffect, useState } from "react";
import { HoldButton } from "./HoldButton";
import { draftAge } from "@/lib/drafts/store";

/** The one-line notice at the top of a form when a draft came back (or something needs a choice). */
export function DraftBanner({ restoredAt, conflict, otherTabAt, onUndo, onUseNewer, onKeepDraft, onLoadOther, onDismissOther }: {
  restoredAt: number | null; conflict?: boolean; otherTabAt?: number | null;
  onUndo: () => void; onUseNewer?: () => void; onKeepDraft?: () => void; onLoadOther?: () => void; onDismissOther?: () => void;
}) {
  const [, tick] = useState(0);
  useEffect(() => { const t = setInterval(() => tick((n) => n + 1), 60000); return () => clearInterval(t); }, []);
  if (!restoredAt && !otherTabAt) return null;
  return (
    <div className="draft-line full" role="status">
      {otherTabAt ? (
        <>
          <span>This was changed in another tab {draftAge(otherTabAt)}.</span>
          {onLoadOther && <button type="button" className="btn sm" onClick={onLoadOther}>Load Newer Draft</button>}
          {onDismissOther && <button type="button" className="btn sm ghost" onClick={onDismissOther}>Keep This One</button>}
        </>
      ) : conflict ? (
        <>
          <span><b>This record was changed since your draft</b> (draft from {draftAge(restoredAt!)}).</span>
          {onKeepDraft && <button type="button" className="btn sm" onClick={onKeepDraft}>Keep My Draft</button>}
          {onUseNewer && <HoldButton small className="danger" onHold={onUseNewer}>Use Newer Version</HoldButton>}
        </>
      ) : (
        <>
          <span>Draft restored from {draftAge(restoredAt!)}</span><span aria-hidden>·</span>
          <HoldButton small className="danger" onHold={onUndo}>Undo Changes</HoldButton>
        </>
      )}
    </div>
  );
}
