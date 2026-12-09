"use client";
import { useEffect, useState } from "react";
import {
  DEFAULT_LAYOUT, DEFAULT_SCHEME, LAYOUTS, MOODS, PALETTES, SCHEME_TILES,
  currentLayout, currentMood, currentPalette, currentScheme, setLayout, setMood, setPalette, setScheme,
  type Layout, type Mood, type Palette, type Scheme,
} from "@/lib/appearance";
import { InfoTip } from "@/components/ui/InfoTip";

/** Settings → Appearance: Color Scheme (colors only) and Layout (the app frame), chosen separately. Saved on this device, like Light/Dark. */
export function AppearanceCard() {
  const [scheme, setS] = useState<Scheme>(DEFAULT_SCHEME);
  const [layout, setL] = useState<Layout>(DEFAULT_LAYOUT);
  const [mood, setM] = useState<Mood>("gold");
  const [pal, setP] = useState<Palette>("copper");
  useEffect(() => { setS(currentScheme()); setL(currentLayout()); setM(currentMood()); setP(currentPalette()); }, []);

  const pickTile = (t: (typeof SCHEME_TILES)[number]) => {
    setScheme(t.scheme); setS(t.scheme);
    if (t.pal) { setPalette(t.pal); setP(t.pal); }
  };
  const tileOn = (t: (typeof SCHEME_TILES)[number]) => scheme === t.scheme && (!t.pal || t.pal === pal);
  const pickLayout = (l: Layout) => { setLayout(l); setL(l); };

  return (
    <>
      <section className="card size-xl">
        <div className="c-h"><span className="dot" /><h3>Color Scheme</h3><span className="meta">This Device</span>
          <InfoTip text="Colors only. Works with any layout. Light or Dark stays on the sun button." />
        </div>
        <div className="ap-grid" role="group" aria-label="Color Scheme">
          {SCHEME_TILES.map((t) => (
            <button key={t.id} type="button" className="ap-opt" aria-pressed={tileOn(t)} onClick={() => pickTile(t)}>
              <span className="ap-sw" data-sw={t.id} aria-hidden><i /><i /><i /><i /></span>
              <b>{t.label}</b>
            </button>
          ))}
        </div>
        {scheme === "aurora" && (
          <div className="ap-var">
            <span className="ap-var-l">Aurora Mood</span>
            <div className="ap-moods" role="group" aria-label="Aurora Mood">
              {MOODS.map((m) => <button key={m.key} type="button" className="ap-mood" data-m={m.key} aria-pressed={mood === m.key} onClick={() => { setMood(m.key); setM(m.key); }}><i />{m.label}</button>)}
            </div>
          </div>
        )}
        {scheme === "ironwood" && (
          <div className="ap-var">
            <span className="ap-var-l">Ironwood Metal</span>
            <div className="ap-moods" role="group" aria-label="Ironwood Metal">
              {PALETTES.map((p) => <button key={p.key} type="button" className="ap-mood" data-m={p.key} aria-pressed={pal === p.key} onClick={() => { setPalette(p.key); setP(p.key); }}><i />{p.label}</button>)}
            </div>
          </div>
        )}
      </section>
      <section className="card size-xl">
        <div className="c-h"><span className="dot" /><h3>Layout</h3><span className="meta">This Device</span>
          <InfoTip text="Menu, header and card style. Keeps your colors." />
        </div>
        <div className="ap-grid" role="group" aria-label="Layout">
          {LAYOUTS.map((l) => (
            <button key={l.key} type="button" className="ap-opt" aria-pressed={layout === l.key} onClick={() => pickLayout(l.key)}>
              <span className={`ap-lay ${l.key}`} aria-hidden><i className="n" /><span className="b"><i /><i /><i /></span></span>
              <b>{l.label}</b><small>{l.blurb}</small>
            </button>
          ))}
        </div>
      </section>
    </>
  );
}
