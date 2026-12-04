"use client";
import "./choices.css";
import { money } from "@/lib/portal/derive";
import type { ChoiceCard } from "@/lib/portal/choices";

/**
 * The client's pick-one cards: price a month, key facts, top features, "Recommends" / "Your Plan Today", and a big
 * Choose button. Shared by the Client Portal and the admin "Preview Client View". Never shows fees, shares or notes.
 */
export function ChoiceCards({ cards, consultantFirst, onChoose, busy }: {
  cards: ChoiceCard[]; consultantFirst: string;
  /** Leave out for a read-only preview. */
  onChoose?: (c: ChoiceCard) => void; busy?: boolean;
}) {
  return (
    <div className="ch-cards">
      {cards.map((c) => (
        <div key={c.id} className={`ch-card ${c.isRec ? "rec" : ""} ${c.isChosen ? "chosen" : ""}`}>
          {c.isChosen ? <span className="pill p-done">✓ Your Choice</span>
            : c.isRec ? <span className="pill p-gold">{consultantFirst ? `${consultantFirst} Recommends` : "We Recommend"}</span>
            : c.isBase ? <span className="pill p-mute">Your Plan Today</span>
            : <span className="pill ch-ph" aria-hidden="true">·</span>}
          <b className="ch-n">{c.name}</b>
          <span className="ch-sub">{c.sub || " "}</span>
          <div className="ch-big">{money(c.monthly)}<small>/mo</small></div>
          {c.facts && <div className="ch-facts">{c.facts}</div>}
          <div className={`ch-save ${(c.savesYear ?? 0) < 0 ? "more" : ""}`}>
            {c.savesYear == null ? " " : c.savesYear > 0 ? `Saves ${money(c.savesYear)} a year` : c.savesYear < 0 ? `${money(-c.savesYear)} more a year` : "Same as today"}
          </div>
          {c.features.length > 0 && <ul className="ch-feat" aria-label={`What ${c.name} includes`}>{c.features.map((f) => <li key={f}>{f}</li>)}</ul>}
          <button type="button" className={`btn ${c.isRec && !cards.some((x) => x.isChosen) ? "primary" : ""}`} disabled={!onChoose || busy || c.isChosen}
            onClick={() => onChoose?.(c)} aria-label={c.isBase ? `Keep my current plan (${c.name})` : `Choose ${c.name}`}>
            {c.isChosen ? "✓ Chosen" : c.isBase ? "Keep My Current Plan" : "Choose This One"}
          </button>
        </div>
      ))}
    </div>
  );
}
