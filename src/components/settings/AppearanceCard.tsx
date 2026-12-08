"use client";
import { useEffect, useState } from "react";
import { APP_STYLES, MOODS, currentMood, currentStyle, setMood, setStyle, type AppStyle, type Mood } from "@/lib/appearance";

/** Settings → Appearance: pick the app style (and Aurora's mood). Saved on this device, like Light/Dark. */
export function AppearanceCard() {
  const [style, set] = useState<AppStyle>("classic");
  const [mood, setM] = useState<Mood>("gold");
  useEffect(() => { set(currentStyle()); setM(currentMood()); }, []);
  const pick = (s: AppStyle) => { setStyle(s); set(s); };
  const pickMood = (m: Mood) => { setMood(m); setM(m); };
  return (
    <>
      <section className="card size-xl">
        <div className="c-h"><span className="dot" /><h3>App Style</h3><span className="meta">This Device</span></div>
        <div className="ap-grid" role="group" aria-label="App Style">
          {APP_STYLES.map((s) => (
            <button key={s.key} type="button" className="ap-opt" aria-pressed={style === s.key} onClick={() => pick(s.key)}>
              <span className={`ap-prev ${s.key}`} aria-hidden><i /><span><i /><i /><i /></span></span>
              <b>{s.label}</b><small>{s.blurb}</small>
            </button>
          ))}
        </div>
        <p className="note" style={{ margin: "12px 0 0" }}>Light or Dark Mode still uses the sun button at the top of any page. Each style has both.</p>
      </section>
      {style === "aurora" && (
        <section className="card size-xl">
          <div className="c-h"><span className="dot" /><h3>Mood Color</h3><span className="meta">Aurora Glass</span></div>
          <div className="ap-moods" role="group" aria-label="Mood Color">
            {MOODS.map((m) => <button key={m.key} type="button" className="ap-mood" data-m={m.key} aria-pressed={mood === m.key} onClick={() => pickMood(m.key)}><i />{m.label}</button>)}
          </div>
          <p className="note" style={{ margin: "12px 0 0" }}>Changes the glow, buttons and highlights everywhere.</p>
        </section>
      )}
    </>
  );
}
