"use client";
import "./choices.css";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useToast } from "@/components/ui/Toast";
import { firstName, money, shortDate } from "@/lib/portal/derive";
import { choiceCards, choiceIntro, choiceTopic, isOpenChoice, type ChoiceCard } from "@/lib/portal/choices";
import { chooseOption } from "@/lib/portal/actions";
import type { PortalChoice } from "@/lib/portal/types";
import { usePortal } from "./PortalContext";
import { ChoiceCards } from "./ChoiceCards";
import { Sheet } from "./parts";

/** One comparison to pick from. Choosing asks once ("Choose Verizon?"), then tells Nathan. */
export function ChoiceSection({ c, consultantFirst, onAsk }: { c: PortalChoice; consultantFirst: string; onAsk: (c: PortalChoice) => void }) {
  const router = useRouter();
  const toast = useToast();
  const [confirm, setConfirm] = useState<ChoiceCard | null>(null);
  const [busy, setBusy] = useState(false);
  const cards = choiceCards(c);
  const topic = choiceTopic(c);
  const open = isOpenChoice(c);
  async function choose(card: ChoiceCard) {
    setBusy(true);
    const r = await chooseOption(c.id, card.id);
    setBusy(false);
    if (!r.ok) { toast(r.error, true); return; }
    setConfirm(null);
    toast(card.isBase ? `Got it. You're keeping ${card.name}.` : `You chose ${card.name}. ${consultantFirst || "We"} will take it from here.`);
    router.refresh();
  }
  return (
    <section className="cp-card" id={`c-${c.id}`} aria-labelledby={`ct-${c.id}`}>
      <div className="ch-in">
        <span className="ch-eyebrow">{c.title || `Your ${topic} Options`}</span>
        <h2 className="ch-t" id={`ct-${c.id}`}>{open ? `Pick The ${topic} You Want` : `Your ${topic}`}</h2>
        {open ? <p className="cp-sub">{choiceIntro(c, consultantFirst)}</p>
          : <p className="ch-done">✓ You chose {cards.find((x) => x.isChosen)?.name ?? "an option"}{c.chosen_at ? ` · ${shortDate(c.chosen_at)}` : ""}</p>}
        <ChoiceCards cards={cards} consultantFirst={consultantFirst} onChoose={setConfirm} busy={busy} />
        <p className="ch-foot">Not sure? <button type="button" className="linkish" onClick={() => onAsk(c)}>Ask {consultantFirst || "Us"} A Question</button>. Nothing changes until we confirm with you.</p>
      </div>
      {confirm && (
        <Sheet title={confirm.isBase ? `Keep ${confirm.name}?` : `Choose ${confirm.name}?`} onClose={() => !busy && setConfirm(null)}>
          <div className="cp-step now"><i className="dot" /><div>
            <span className="cp-eyebrow">{confirm.sub || topic}</span>
            <b>{money(confirm.monthly)} a month</b>
            {confirm.savesYear != null && confirm.savesYear > 0 && <p>Saves about {money(confirm.savesYear)} a year compared with today.</p>}
          </div></div>
          <div className="cp-step"><i className="dot" /><div>
            <span className="cp-eyebrow">What Happens Next</span>
            <p>{confirm.isBase ? "Nothing changes. We'll note that you're keeping your current plan." : `${consultantFirst || "We"} handles the switch and the paperwork, and checks with you before anything changes.`}</p>
          </div></div>
          <div className="cp-sheet-actions">
            <button type="button" className="btn" onClick={() => setConfirm(null)} disabled={busy} data-autofocus>Not Yet</button>
            <button type="button" className="btn primary" onClick={() => choose(confirm)} disabled={busy}>{busy ? "Saving…" : confirm.isBase ? "Yes, Keep It" : "Yes, Choose It"}</button>
          </div>
        </Sheet>
      )}
    </section>
  );
}

export function ChoicesView() {
  const p = usePortal();
  const router = useRouter();
  const who = firstName(p.org.consultantName);
  const list = [...p.choices].sort((a, b) => Number(isOpenChoice(b)) - Number(isOpenChoice(a)));
  const ask = (c: PortalChoice) => router.push(`/portal/messages?about=${encodeURIComponent(c.title || `${choiceTopic(c)} Options`)}&e=${c.engagement_id}`);
  return (
    <>
      <div><h1>Your Choices</h1><p className="cp-sub">Options we compared for you. Pick the one you want.</p></div>
      {list.map((c) => <ChoiceSection key={c.id} c={c} consultantFirst={who} onAsk={ask} />)}
      {!list.length && <section className="cp-card"><p className="cp-empty">Nothing to choose right now.</p></section>}
    </>
  );
}
