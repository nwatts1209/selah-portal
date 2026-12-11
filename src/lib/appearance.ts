/**
 * Appearance = two independent choices, both saved per device (like Light/Dark):
 *  - Color Scheme (<html data-scheme>, plus data-pal for the Forge / Ironwood metal and data-mood for Aurora): colors only.
 *  - Layout (<html data-layout>): the app frame (menu, header, phone tab bar) and the card finish. Never colors.
 * Any scheme works with any layout: layouts only read --sl-* tokens. See src/theme/styles.css and DESIGN.md section 2b.
 * Defaults: Forge layout + Forge Copper colors; on a tablet with nothing saved, the iPad Studio layout (DESIGN.md section 11).
 */
export const SCHEMES = [
  { key: "classic", label: "Navy & Gold" },
  { key: "forge", label: "Forge Metal" },
  { key: "atelier", label: "Atelier" },
  { key: "command", label: "Command Glow" },
  { key: "aurora", label: "Aurora" },
  { key: "studio", label: "Clean Studio" },
  { key: "ironwood", label: "Ironwood" },
] as const;
export type Scheme = (typeof SCHEMES)[number]["key"];
export const DEFAULT_SCHEME: Scheme = "forge";

export const LAYOUTS = [
  { key: "forge", label: "Forge", blurb: "Top menu, riveted plates" },
  { key: "tablet", label: "iPad Studio", blurb: "Side rail, big touch targets" },
  { key: "atelier", label: "Atelier", blurb: "Clean side menu, metric band" },
  { key: "command", label: "Command Center", blurb: "Glowing rail, gold pill" },
  { key: "classic", label: "Classic", blurb: "The original side menu" },
] as const;
export type Layout = (typeof LAYOUTS)[number]["key"];
export const DEFAULT_LAYOUT: Layout = "forge";
/** Layout a tablet starts in when nothing is saved on it. */
export const TABLET_LAYOUT: Layout = "tablet";

export const MOODS = [
  { key: "gold", label: "Gold" }, { key: "ocean", label: "Ocean" }, { key: "ember", label: "Ember" },
  { key: "jade", label: "Jade" }, { key: "violet", label: "Violet" },
] as const;
export type Mood = (typeof MOODS)[number]["key"];

export const PALETTES = [
  { key: "copper", label: "Copper" }, { key: "hunter", label: "Hunter & Brass" }, { key: "oxblood", label: "Oxblood & Gold" },
] as const;
export type Palette = (typeof PALETTES)[number]["key"];

/** The tiles in Settings → Appearance → Color Scheme. Forge's three metals are their own tiles; Aurora and Ironwood show their variants under the grid. */
export const SCHEME_TILES: { id: string; label: string; scheme: Scheme; pal?: Palette }[] = [
  { id: "forge-copper", label: "Forge Copper", scheme: "forge", pal: "copper" },
  { id: "forge-hunter", label: "Forge Hunter & Brass", scheme: "forge", pal: "hunter" },
  { id: "forge-oxblood", label: "Forge Oxblood & Gold", scheme: "forge", pal: "oxblood" },
  { id: "classic", label: "Navy & Gold", scheme: "classic" },
  { id: "atelier", label: "Atelier", scheme: "atelier" },
  { id: "command", label: "Command Glow", scheme: "command" },
  { id: "aurora", label: "Aurora", scheme: "aurora" },
  { id: "studio", label: "Clean Studio", scheme: "studio" },
  { id: "ironwood", label: "Ironwood", scheme: "ironwood" },
];

const SCHEME_KEY = "sl-scheme", LAYOUT_KEY = "sl-layout", MOOD_KEY = "sl-mood", PAL_KEY = "sl-pal";
/** Before the split there was one "App Style" (sl-style). Old values map to the same-named layout (or Classic) + the same-named colors. */
const OLD_STYLE_KEY = "sl-style";
const SCHEME_KEYS: string[] = SCHEMES.map((s) => s.key);
const LAYOUT_KEYS: string[] = LAYOUTS.map((l) => l.key);

/** Pure version of the start-up rule, so it can be tested. */
export function resolveAppearance(saved: { scheme?: string | null; layout?: string | null; style?: string | null }, tablet = false): { scheme: Scheme; layout: Layout } {
  const old = saved.style ?? null;
  const s = saved.scheme ?? old;
  const l = saved.layout ?? (old ? (LAYOUT_KEYS.includes(old) ? old : "classic") : null);
  return {
    scheme: (s && SCHEME_KEYS.includes(s) ? s : DEFAULT_SCHEME) as Scheme,
    layout: (l && LAYOUT_KEYS.includes(l) ? l : tablet ? TABLET_LAYOUT : DEFAULT_LAYOUT) as Layout,
  };
}

/**
 * Runs before the page paints (inlined in the root layout) so there's no flash of the wrong colors or frame.
 * Mirrors resolveAppearance. Nothing saved (or storage blocked) → Forge layout + Forge Copper (iPad Studio layout on a tablet).
 * Tablet = an iPad (iPadOS reports itself as a Mac with touch) or a touch-first screen at least 700px on its short side.
 */
export const appearanceInit = `;(function(){var d=document.documentElement,g=function(k){try{return localStorage.getItem(k)}catch(e){return null}},S=${JSON.stringify(SCHEME_KEYS)},L=${JSON.stringify(LAYOUT_KEYS)},o=g('${OLD_STYLE_KEY}'),s=g('${SCHEME_KEY}'),l=g('${LAYOUT_KEY}'),m=g('${MOOD_KEY}'),p=g('${PAL_KEY}');if(!s)s=o;if(!l&&o)l=L.indexOf(o)>=0?o:'classic';d.dataset.scheme=S.indexOf(s)>=0?s:'${DEFAULT_SCHEME}';var t=false;try{var n=navigator,u=n.userAgent||'';t=/iPad/.test(u)||(/Macintosh/.test(u)&&n.maxTouchPoints>1)||(!!window.matchMedia&&matchMedia('(pointer:coarse)').matches&&Math.min(screen.width,screen.height)>=700)}catch(e){}d.dataset.layout=L.indexOf(l)>=0?l:(t?'${TABLET_LAYOUT}':'${DEFAULT_LAYOUT}');if(m&&m!=='gold')d.dataset.mood=m;if(p&&p!=='copper')d.dataset.pal=p})();`;

const root = () => (typeof document !== "undefined" ? document.documentElement : null);
const save = (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* storage blocked */ } };

export function currentScheme(): Scheme {
  const s = root()?.dataset.scheme;
  return (SCHEME_KEYS.includes(s ?? "") ? s : DEFAULT_SCHEME) as Scheme;
}
export function setScheme(s: Scheme) {
  const r = root(); if (!r) return;
  r.dataset.scheme = s;
  save(SCHEME_KEY, s);
}
export function currentLayout(): Layout {
  const l = root()?.dataset.layout;
  return (LAYOUT_KEYS.includes(l ?? "") ? l : DEFAULT_LAYOUT) as Layout;
}
export function setLayout(l: Layout) {
  const r = root(); if (!r) return;
  r.dataset.layout = l;
  save(LAYOUT_KEY, l);
}
export function currentMood(): Mood {
  const m = root()?.dataset.mood;
  return (MOODS.find((x) => x.key === m)?.key ?? "gold") as Mood;
}
export function setMood(m: Mood) {
  const r = root(); if (!r) return;
  if (m === "gold") delete r.dataset.mood; else r.dataset.mood = m;
  save(MOOD_KEY, m);
}
export function currentPalette(): Palette {
  const p = root()?.dataset.pal;
  return (PALETTES.find((x) => x.key === p)?.key ?? "copper") as Palette;
}
export function setPalette(p: Palette) {
  const r = root(); if (!r) return;
  if (p === "copper") delete r.dataset.pal; else r.dataset.pal = p;
  save(PAL_KEY, p);
}
