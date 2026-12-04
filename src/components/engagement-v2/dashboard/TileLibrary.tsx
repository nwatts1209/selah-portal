"use client";
/** Tile Library drawer: search, "Build A Custom Tile", and every built-in tile grouped Money / Savings / Progress / Activity, each with Add or Customize. */
import { useState } from "react";
import { Drawer } from "@/components/ui/Drawer";
import { CATALOG, TILE_GROUPS, type CatalogTile } from "@/lib/engagement-v2/dashboardState";
import { ChartIcon } from "./charts";
import { words } from "./tileBodies";

export function TileLibrary({ onClose, onAdd, onCustomize, onBuild, onBoard }: {
  onClose: () => void; onAdd: (t: CatalogTile) => void; onCustomize: (t: CatalogTile) => void; onBuild: () => void; onBoard: (key: string) => boolean;
}) {
  const [q, setQ] = useState("");
  const s = q.trim().toLowerCase();
  const match = (t: CatalogTile) => !s || words(`${t.name} ${t.desc} ${t.group}`).toLowerCase().includes(s);
  const groups = TILE_GROUPS.map((g) => ({ g, items: CATALOG.filter((t) => t.group === g && match(t)) })).filter((x) => x.items.length);
  return (
    <Drawer title="Tile Library" onClose={onClose}>
      <div className="field-row"><label className="fl" htmlFor="edb-libq">Search Tiles</label>
        <input id="edb-libq" className="inp" autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Savings, invoices, questions…" autoComplete="off" /></div>
      <button type="button" className="edb-lib edb-build" onClick={onBuild}>
        <svg className="edb-libic" viewBox="0 0 44 30" aria-hidden="true"><rect x="2" y="2" width="40" height="26" rx="6" fill="none" style={{ stroke: "var(--sl-yellow)" }} strokeDasharray="3 3" />
          <path d="M22 9v12M16 15h12" style={{ stroke: "var(--sl-yellow)" }} strokeWidth="2.2" strokeLinecap="round" /></svg>
        <span className="edb-libt"><b className="ell" title="Build A Custom Tile">Build A Custom Tile</b><small className="ell" title="Pick data, a calculation and a chart">Pick data, a calculation and a chart</small></span>
        <span className="pill p-info">Builder</span>
      </button>
      {groups.map(({ g, items }) => (
        <div key={g} className="edb-lgrp"><div className="eyebrow">{g}</div>
          {items.map((t) => { const on = onBoard(t.key); const name = words(t.name), desc = words(t.desc);
            return (
              <div key={t.key} className="edb-lib">
                <span className="edb-libic-wrap"><ChartIcon kind={t.icon} /></span>
                <span className="edb-libt"><b className="ell" title={name}>{name}</b><small className="ell" title={desc}>{desc}</small></span>
                <span className="edb-libb">
                  <button type="button" className={`btn sm ${on ? "" : "primary"}`} onClick={() => onAdd(t)} aria-label={`${on ? "Add Again" : "Add"} ${name}`}>{on ? "Add Again" : "Add"}</button>
                  <button type="button" className="btn sm icon ghost" onClick={() => onCustomize(t)} title="Customize" aria-label={`Customize ${name}`}>✎</button>
                </span>
              </div>);
          })}
        </div>))}
      {!groups.length && <div className="empty-state">No tiles match &quot;{q}&quot;. Try the builder instead.</div>}
    </Drawer>
  );
}
