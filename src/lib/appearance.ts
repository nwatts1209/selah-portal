/**
 * App style (Classic / Aurora Glass / Clean Studio) and Aurora's mood color.
 * Saved per device like Light/Dark, applied as <html data-style / data-mood> (see src/theme/styles.css and the init script in app/layout.tsx).
 */
export const APP_STYLES = [
  { key: "classic", label: "Classic", blurb: "Navy and gold, the original Selah look." },
  { key: "aurora", label: "Aurora Glass", blurb: "Frosted panels over soft light. Pick a mood color below." },
  { key: "studio", label: "Clean Studio", blurb: "Airy and white with a black pill. Calm and easy to read." },
] as const;
export type AppStyle = (typeof APP_STYLES)[number]["key"];

export const MOODS = [
  { key: "gold", label: "Gold" }, { key: "ocean", label: "Ocean" }, { key: "ember", label: "Ember" },
  { key: "jade", label: "Jade" }, { key: "violet", label: "Violet" },
] as const;
export type Mood = (typeof MOODS)[number]["key"];

const STYLE_KEY = "sl-style", MOOD_KEY = "sl-mood";

/** Runs before the page paints (inlined in the root layout) so there's no flash of the wrong style. */
export const appearanceInit = `try{var s=localStorage.getItem('${STYLE_KEY}');if(s==='aurora'||s==='studio')document.documentElement.dataset.style=s;var m=localStorage.getItem('${MOOD_KEY}');if(m&&m!=='gold')document.documentElement.dataset.mood=m}catch(e){}`;

export function currentStyle(): AppStyle {
  const s = typeof document !== "undefined" ? document.documentElement.dataset.style : undefined;
  return s === "aurora" || s === "studio" ? s : "classic";
}
export function currentMood(): Mood {
  const m = typeof document !== "undefined" ? document.documentElement.dataset.mood : undefined;
  return (MOODS.find((x) => x.key === m)?.key ?? "gold") as Mood;
}
export function setStyle(s: AppStyle) {
  const root = document.documentElement;
  if (s === "classic") delete root.dataset.style; else root.dataset.style = s;
  try { localStorage.setItem(STYLE_KEY, s); } catch { /* storage blocked */ }
}
export function setMood(m: Mood) {
  const root = document.documentElement;
  if (m === "gold") delete root.dataset.mood; else root.dataset.mood = m;
  try { localStorage.setItem(MOOD_KEY, m); } catch { /* storage blocked */ }
}
