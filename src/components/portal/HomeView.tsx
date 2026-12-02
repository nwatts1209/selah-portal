"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Help } from "@/components/ui/Help";
import { term } from "@/lib/terms";
import { firstName, greeting, homeEngagements, initialsOf, isUrl, meetingWhen, money, nextMeeting, savingsSummary, todos } from "@/lib/portal/derive";
import { usePortal } from "./PortalContext";
import { EngagementCard, TodoList } from "./parts";

export function HomeView() {
  const p = usePortal();
  const [hello, setHello] = useState("Welcome");
  useEffect(() => setHello(greeting()), []); // the visitor's own clock, not the server's
  const name = p.contact?.first_name || firstName(p.contact?.full_name);
  const list = todos(p);
  const s = savingsSummary(p.findings);
  const meet = nextMeeting(p);
  const engs = homeEngagements(p);
  const consultant = p.org.consultantName;
  return (
    <>
      <div>
        <h1>{hello}{name ? `, ${name}` : ""}</h1>
        <p className="cp-sub">{engs.length ? `Here's where your ${term("engagement").inSentence} stands.` : "Welcome to your portal."}</p>
      </div>
      {engs.map((e) => <EngagementCard key={e.id} e={e} />)}
      <div className="cp-grid2">
        <section className="cp-card">
          <div className="cp-rowhead"><h2>Your To-Do</h2>{list.length > 0 && <span className="cp-badge">{list.length}</span>}</div>
          <TodoList items={list} />
        </section>
        <div className="cp-col">
          <section className="cp-card">
            <div className="cp-rowhead"><h2>Savings Found <Help label="About Savings">Yearly savings from changes you&apos;ve approved or we&apos;ve found so far. Updated as we go.</Help></h2></div>
            {s.count ? (
              <>
                <div className="cp-big">{money(s.total)}<small> / yr</small></div>
                <p className="cp-sub">{s.count} {s.count === 1 ? "opportunity" : "opportunities"} so far{s.waitingCount > 0 && <> · <span className="cp-wait">{s.waitingCount} waiting on you</span></>}</p>
                <div className="cp-actions"><Link className="btn sm" href="/portal/savings">See Details</Link></div>
              </>
            ) : <p className="cp-empty">We&apos;ll show savings here as we find them.</p>}
          </section>
          <section className="cp-card">
            <h2 style={{ marginBottom: 8 }}>Next {term("meeting").singular}</h2>
            {meet ? (
              <>
                <b style={{ overflowWrap: "anywhere" }}>{meet.title}</b>
                <p className="cp-sub" style={{ margin: "2px 0 0" }}>{meetingWhen(meet.scheduled_at)}{meet.location && !isUrl(meet.location) ? ` · ${meet.location}` : ""}</p>
                {isUrl(meet.location) && <div className="cp-actions"><a className="btn sm" href={meet.location!.trim()} target="_blank" rel="noopener noreferrer">Join {term("meeting").singular}</a></div>}
              </>
            ) : <p className="cp-empty">Nothing scheduled right now.</p>}
          </section>
          <section className="cp-card">
            <div className="cp-person">
              <span className="cp-av" aria-hidden="true">{initialsOf(consultant)}</span>
              <div><b>{consultant}</b><div className="cp-sub" style={{ fontSize: 13 }}>{p.org.consultantTitle || "Your Consultant"}</div></div>
            </div>
            <div className="cp-actions">
              <Link className="btn sm" href="/portal/messages">Message {firstName(consultant) || "Us"}</Link>
              {p.org.phone && <a className="btn sm" href={`tel:${p.org.phone.replace(/[^\d+]/g, "")}`}>Call</a>}
            </div>
          </section>
        </div>
      </div>
    </>
  );
}
