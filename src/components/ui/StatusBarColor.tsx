"use client";
import { useEffect } from "react";
import { usePathname } from "next/navigation";

/** Paints the phone status bar (and the browser's top area) the same color as the visible top bar, for every scheme,
 *  palette, light/dark and layout. The app no longer draws under the iPhone status bar (iOS adds a dark fade there). */
/** An open phone menu drawer comes first: it slides up under the status bar, so the bar must match it (no light fade over a dark menu). */
const BARS = [".side.open", ".app > .tbar", ".mtop", ".cp-top"];
/** Any CSS color (incl. color-mix results like "color(srgb …)") → #rrggbb, the form every browser takes in theme-color. */
function toHex(c: string): string {
  const cv = document.createElement("canvas"); cv.width = cv.height = 1;
  const x = cv.getContext("2d"); if (!x) return c;
  x.fillStyle = c; x.fillRect(0, 0, 1, 1);
  const [r, g, b] = x.getImageData(0, 0, 1, 1).data;
  return "#" + [r, g, b].map((n) => n.toString(16).padStart(2, "0")).join("");
}
export function StatusBarColor() {
  const path = usePathname();
  useEffect(() => {
    const paint = () => {
      const bar = BARS.map((s) => document.querySelector<HTMLElement>(s)).find((el) => el && el.offsetHeight > 0);
      const raw = getComputedStyle(bar ?? document.body).backgroundColor;
      if (!raw || raw === "transparent" || raw === "rgba(0, 0, 0, 0)") return;
      const c = toHex(raw);
      const metas = document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]');
      if (metas.length) metas.forEach((m) => { m.content = c; m.removeAttribute("media"); });
      else { const m = document.createElement("meta"); m.name = "theme-color"; m.content = c; document.head.appendChild(m); }
    };
    paint();
    const later = () => requestAnimationFrame(paint);
    const obs = new MutationObserver(later);
    obs.observe(document.documentElement, { attributes: true, attributeFilter: ["data-scheme", "data-layout", "data-pal", "data-mood", "data-theme", "class"] });
    // The menu drawer opens and closes by toggling its own class, so watch it too.
    document.querySelectorAll(".side").forEach((el) => obs.observe(el, { attributes: true, attributeFilter: ["class"] }));
    const mq = matchMedia("(prefers-color-scheme: dark)"); mq.addEventListener("change", later);
    const wide = matchMedia("(max-width: 900px)"); wide.addEventListener("change", later);
    return () => { obs.disconnect(); mq.removeEventListener("change", later); wide.removeEventListener("change", later); };
  }, [path]);
  return null;
}
