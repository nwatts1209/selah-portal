"use client";
import "./record.css";
import { useState } from "react";
import Link from "next/link";
import { Icon } from "./Icon";
import { KpiGroup, useDetails, type DetailsInput } from "./DetailsPanel";
import { RearrangeButton, Tiles, type TileDef } from "./Tiles";

/**
 * Detail page layout (DESIGN 2b, phase 2: design/mockups/command-center-pages.html).
 * Left rail = the record's identity card (key info, quick actions, map). Main = key numbers, tabs and tiles.
 * One layout for every app style; the look comes only from tokens. Under ~980px the rail sits on top.
 */
export function RecordLayout({ rail, children, label, aside, asideLabel }: { rail: React.ReactNode; children: React.ReactNode; label?: string;
  /** Optional third column on the right (e.g. Activity + Quick Log). Drops under the main column when narrow. */
  aside?: React.ReactNode; asideLabel?: string }) {
  return (
    <div className="rec-wrap">
      <div className={`rec ${aside ? "has-aside" : ""}`}>
        <aside className="rec-rail" aria-label={label}>{rail}</aside>
        <div className="rec-main">{children}</div>
        {aside && <aside className="rec-aside" aria-label={asideLabel}>{aside}</aside>}
      </div>
    </div>
  );
}

/** A square quick-action button in the rail (Call, Email, Note…). */
export type RailAction = { icon: string; label: string; onClick?: () => void; href?: string; external?: boolean; disabled?: boolean };
/** One key fact in the rail: icon, small label, value. */
export type RailFact = { icon: string; label: string; value: React.ReactNode; href?: string; title?: string; mono?: boolean };

/** Identity card for the left rail. Only facts with a value are shown. */
export function IdCard({ avatar, name, sub, pills, actions = [], score, facts = [], children, foot, preview = false, heading }: {
  avatar: React.ReactNode; name: React.ReactNode; sub?: React.ReactNode; pills?: React.ReactNode;
  /** Used as a list page's preview pane (heading is an h2, not the page title). */
  preview?: boolean;
  actions?: RailAction[];
  /** A ring with a 0–100 number (e.g. Intake %). */
  score?: { value: number; label: string; sub?: string; color?: string; title?: string; details?: DetailsInput };
  facts?: RailFact[];
  /** Extra blocks under the facts (e.g. the map). */
  children?: React.ReactNode;
  /** Bottom strip (e.g. a progress line). */
  foot?: React.ReactNode;
  /** Heading level for the name (h2 when the page header already has the h1). */
  heading?: "h1" | "h2";
}) {
  const shown = facts.filter((f) => f.value != null && f.value !== "" && f.value !== false);
  const H = heading ?? (preview ? "h2" : "h1");
  return (
    <section className={`card rec-id ${preview ? "rec-pv" : ""}`}>
      <div className="rec-who">
        <div className="rec-av">{avatar}</div>
        <div className="rec-nm">
          <H>{name}</H>
          {sub && <div className="rec-sub">{sub}</div>}
        </div>
      </div>
      {pills && <div className="rec-pills">{pills}</div>}
      {actions.length > 0 && <div className="rec-qa" style={{ "--n": Math.min(4, actions.length) } as React.CSSProperties}>
        {actions.map((a) => {
          const inner = <><Icon name={a.icon} /><span className="ell">{a.label}</span></>;
          if (a.href && !a.disabled) return a.external || /^(mailto|tel|sms|https?):/.test(a.href)
            ? <a key={a.label} className="rec-qb" href={a.href} target={/^https?:/.test(a.href) ? "_blank" : undefined} rel="noreferrer" title={a.label}>{inner}</a>
            : <Link key={a.label} className="rec-qb" href={a.href} title={a.label}>{inner}</Link>;
          return <button key={a.label} type="button" className="rec-qb" onClick={a.onClick} disabled={a.disabled || (!a.onClick && !a.href)} title={a.label}>{inner}</button>;
        })}
      </div>}
      {score && <ScoreRing {...score} />}
      {shown.length > 0 && <dl className="rec-facts">
        {shown.map((f) => (
          <div key={f.label} className="rec-f">
            <dt><Icon name={f.icon} size={15} /><span>{f.label}</span></dt>
            <dd className={f.mono ? "mono" : undefined} title={f.title ?? (typeof f.value === "string" ? f.value : undefined)}>
              {f.href ? (/^(mailto|tel|https?):/.test(f.href) ? <a href={f.href} target={/^https?:/.test(f.href) ? "_blank" : undefined} rel="noreferrer">{f.value}</a> : <Link href={f.href}>{f.value}</Link>) : f.value}
            </dd>
          </div>
        ))}
      </dl>}
      {children}
      {foot && <div className="rec-foot">{foot}</div>}
    </section>
  );
}

/** Ring with a 0–100 number in the middle. With `details` (rule 9b) the whole row opens the Details panel. */
export function ScoreRing({ value, label, sub, color = "var(--sl-yellow)", title, details }: { value: number; label: string; sub?: string; color?: string; title?: string; details?: DetailsInput }) {
  const v = Math.max(0, Math.min(100, Math.round(value)));
  const d = useDetails(details, { title: label, number: v, sub, color });
  const inner = <>
    <span className="rec-ring" style={{ "--p": v, "--c": color } as React.CSSProperties}><b>{v}</b></span>
    <span className="rec-score-t"><b className="ell">{label}</b>{sub && <small>{sub}</small>}</span>
  </>;
  if (!d.has) return <div className="rec-score" title={title ?? `${label}: ${v}%`}>{inner}</div>;
  return <><button type="button" className="rec-score go" {...d.attrs} onClick={d.open} title={title ?? `${label}: ${v}. Tap for details.`}>{inner}</button>{d.panel}</>;
}

/**
 * "Key Numbers" row: KPI tiles on a Tiles board (Rearrange Metrics: move, resize, hide, add from the library).
 * Tiles are `bare` KpiTiles, so tapping one opens the shared Details panel (rule 9b).
 */
export function KeyNumbers({ pageKey, tiles, title = "Key Numbers" }: { pageKey: string; tiles: TileDef[]; title?: string }) {
  const [editing, setEditing] = useState(false);
  return (
    <KpiGroup className="kpi-wrap rec-keys">
      <div className="rec-sec"><h2>{title}</h2>{!editing && <RearrangeButton onClick={() => setEditing(true)} label="Rearrange Metrics" />}</div>
      <Tiles pageKey={pageKey} tiles={tiles} editing={editing} setEditing={setEditing} className="kpiboard" hiddenLabel="Add A Metric:"
        hint={<>Drag a metric by its <b>✥</b> to move it. Drag an edge to resize. Hide one (eye icon) to swap in another.</>} />
    </KpiGroup>
  );
}

/** Small section heading inside the main column (Cinzel, like the mockup's "Key Numbers"). */
export function RecSection({ title, children }: { title: string; children?: React.ReactNode }) {
  return <div className="rec-sec"><h2>{title}</h2>{children}</div>;
}
