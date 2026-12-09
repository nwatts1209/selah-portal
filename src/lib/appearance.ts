/**
 * App style, Aurora's mood color and the metal color (Forge / Ironwood).
 * Saved per device like Light/Dark, applied as <html data-style / data-mood / data-pal> (see src/theme/styles.css and the init script in app/layout.tsx).
 * Forge is the default: with nothing saved, the init script sets data-style="forge". Classic is saved as "classic" and means no data-style.
 */
export const APP_STYLES = [
  { key: "forge", label: "Forge", blurb: "Brushed metal and rivets. Default." },
  { key: "atelier", label: "Atelier", blurb: "Editorial white, slate metric band." },
  { key: "command", label: "Command Center", blurb: "Navy and gold, softly glowing." },
  { key: "classic", label: "Classic", blurb: "The original navy and gold." },
  { key: "aurora", label: "Aurora Glass", blurb: "Frosted panels. Pick a mood." },
  { key: "studio", label: "Clean Studio", blurb: "Airy white, black pill." },
  { key: "ironwood", label: "Ironwood", blurb: "Dark, rugged, one metal accent." },
] as const;
export type AppStyle = (typeof APP_STYLES)[number]["key"];
export const DEFAULT_STYLE: AppStyle = "forge";
/** Styles that set data-style (every style but Classic). */
const STYLED: string[] = APP_STYLES.map((s) => s.key).filter((k) => k !== "classic");
/** Styles that show the metal color picker (data-pal). */
export const HAS_PALETTE: readonly AppStyle[] = ["forge", "ironwood"];

export const MOODS = [
  { key: "gold", label: "Gold" }, { key: "ocean", label: "Ocean" }, { key: "ember", label: "Ember" },
  { key: "jade", label: "Jade" }, { key: "violet", label: "Violet" },
] as const;
export type Mood = (typeof MOODS)[number]["key"];

export const PALETTES = [
  { key: "copper", label: "Copper" }, { key: "hunter", label: "Hunter & Brass" }, { key: "oxblood", label: "Oxblood & Gold" },
] as const;
export type Palette = (typeof PALETTES)[number]["key"];

const STYLE_KEY = "sl-style", MOOD_KEY = "sl-mood", PAL_KEY = "sl-pal";

/**
 * Runs before the page paints (inlined in the root layout) so there's no flash of the wrong style.
 * Nothing saved (or storage blocked) → Forge. "classic" → no data-style.
 */
export const appearanceInit = `;(function(){var d=document.documentElement,s=null,m=null,p=null;try{s=localStorage.getItem('${STYLE_KEY}');m=localStorage.getItem('${MOOD_KEY}');p=localStorage.getItem('${PAL_KEY}')}catch(e){}if(s!=='classic')d.dataset.style=${JSON.stringify(STYLED)}.indexOf(s)>=0?s:'${DEFAULT_STYLE}';if(m&&m!=='gold')d.dataset.mood=m;if(p&&p!=='copper')d.dataset.pal=p})();`;

export function currentStyle(): AppStyle {
  const s = typeof document !== "undefined" ? document.documentElement.dataset.style : undefined;
  return (STYLED.find((k) => k === s) ?? "classic") as AppStyle;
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
