/**
 * App style (Classic / Aurora Glass / Clean Studio / Ironwood), Aurora's mood color and Ironwood's color.
 * Saved per device like Light/Dark, applied as <html data-style / data-mood> (see src/theme/styles.css and the init script in app/layout.tsx).
 */
export const APP_STYLES = [
  { key: "classic", label: "Classic", blurb: "Navy and gold, the original Selah look." },
  { key: "aurora", label: "Aurora Glass", blurb: "Frosted panels over soft light. Pick a mood color below." },
  { key: "studio", label: "Clean Studio", blurb: "Airy and white with a black pill. Calm and easy to read." },
  { key: "ironwood", label: "Ironwood", blurb: "Dark and rugged with one metal accent. Pick a color below." },
] as const;
export type AppStyle = (typeof APP_STYLES)[number]["key"];

export const MOODS = [
  { key: "gold", label: "Gold" }, { key: "ocean", label: "Ocean" }, { key: "ember", label: "Ember" },
  { key: "jade", label: "Jade" }, { key: "violet", label: "Violet" },
] as const;
export type Mood = (typeof MOODS)[number]["key"];

export const PALETTES = [
  { key: "copper", label: "Slate & Copper" }, { key: "hunter", label: "Hunter Green" }, { key: "oxblood", label: "Oxblood" },
] as const;
export type Palette = (typeof PALETTES)[number]["key"];

const STYLE_KEY = "sl-style", MOOD_KEY = "sl-mood", PAL_KEY = "sl-pal";

/** Runs before the page paints (inlined in the root layout) so there's no flash of the wrong style. */
export const appearanceInit = `try{var s=localStorage.getItem('${STYLE_KEY}');if(s==='aurora'||s==='studio'||s==='ironwood')document.documentElement.dataset.style=s;var m=localStorage.getItem('${MOOD_KEY}');if(m&&m!=='gold')document.documentElement.dataset.mood=m;var p=localStorage.getItem('${PAL_KEY}');if(p&&p!=='copper')document.documentElement.dataset.pal=p}catch(e){}`;

export function currentStyle(): AppStyle {
  const s = typeof document !== "undefined" ? document.documentElement.dataset.style : undefined;
  return s === "aurora" || s === "studio" || s === "ironwood" ? s : "classic";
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
export function currentPalette(): Palette {
  const p = typeof document !== "undefined" ? document.documentElement.dataset.pal : undefined;
  return (PALETTES.find((x) => x.key === p)?.key ?? "copper") as Palette;
}
export function setPalette(p: Palette) {
  const root = document.documentElement;
  if (p === "copper") delete root.dataset.pal; else root.dataset.pal = p;
  try { localStorage.setItem(PAL_KEY, p); } catch { /* storage blocked */ }
}
