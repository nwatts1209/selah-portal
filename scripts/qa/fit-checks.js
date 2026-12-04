/**
 * Browser-side fit checks for Playwright: `await page.evaluate(fitChecks)` (read this file and pass its function).
 * Returns a list of problems. Run on every new screen at 1440, 1024, 768 and 390, light and dark.
 *  1. Page scrolls sideways.
 *  2. A box whose content is wider than it (except "…" text that has a hover title, and strips meant to scroll).
 *  4. Two form fields or buttons that overlap / run into each other.
 *  3. Text drawn over a solid circle (chart centers, rings, the savings "sun") that pokes outside that circle.
 */
function fitChecks() {
  const out = [];
  if (document.documentElement.scrollWidth > innerWidth) out.push(`page scrolls sideways by ${document.documentElement.scrollWidth - innerWidth}px`);
  document.querySelectorAll("body *").forEach((el) => {
    const cs = getComputedStyle(el);
    if (!el.clientWidth || el.scrollWidth <= el.clientWidth + 1 || cs.overflowX === "visible") return;
    if (cs.overflowX === "auto" || cs.overflowX === "scroll") return; // meant to scroll
    if (cs.textOverflow === "ellipsis" && el.title) return; // intentional "…" with a hover title
    out.push(`clipped: ${el.tagName.toLowerCase()}.${String(el.className).slice(0, 40)} "${(el.textContent || "").trim().slice(0, 30)}"`);
  });
  document.querySelectorAll("svg text").forEach((t) => {
    const tb = t.getBoundingClientRect(); if (!tb.width) return;
    const mx = tb.left + tb.width / 2, my = tb.top + tb.height / 2;
    const solid = [...t.ownerSVGElement.querySelectorAll("circle")].filter((c) => {
      const cs = getComputedStyle(c); return cs.fill !== "none" && !String(cs.fill).includes("url") && parseFloat(cs.opacity) >= 0.9 && parseFloat(cs.fillOpacity || "1") >= 0.9 && !c.closest(".planet");
    }).map((c) => c.getBoundingClientRect()).filter((r) => r.width > 20 && mx > r.left && mx < r.right && my > r.top && my < r.bottom).sort((a, b) => a.width - b.width)[0];
    if (!solid) return;
    const R = solid.width / 2, cx = solid.left + R, cy = solid.top + R;
    if ([[tb.left, tb.top], [tb.right, tb.top], [tb.left, tb.bottom], [tb.right, tb.bottom]].some(([x, y]) => (x - cx) ** 2 + (y - cy) ** 2 > R * R + 1))
      out.push(`text spills out of its circle: "${t.textContent.trim().slice(0, 30)}"`);
  });
  // Only controls you can actually see and reach (not ones covered by a popup or scrolled off screen).
  const reachable = (e) => { const r = e.getBoundingClientRect(); const x = r.left + r.width / 2, y = r.top + r.height / 2;
    if (x < 0 || y < 0 || x > innerWidth || y > innerHeight) return true; const hit = document.elementFromPoint(x, y); return !!hit && (hit === e || e.contains(hit) || hit.contains(e)); };
  const ctl = [...document.querySelectorAll("input, select, textarea, button")].filter((e) => e.offsetParent && !e.closest("[aria-hidden=true]") && reachable(e))
    .map((e) => ({ e, r: e.getBoundingClientRect() })).filter(({ r }) => r.width && r.height);
  for (let i = 0; i < ctl.length; i++) for (let j = i + 1; j < ctl.length; j++) {
    const a = ctl[i].r, c = ctl[j].r;
    if (ctl[i].e.contains(ctl[j].e) || ctl[j].e.contains(ctl[i].e)) continue;
    if (a.left < c.right - 2 && c.left < a.right - 2 && a.top < c.bottom - 2 && c.top < a.bottom - 2)
      out.push(`controls overlap: ${ctl[i].e.id || ctl[i].e.textContent.trim().slice(0, 20)} × ${ctl[j].e.id || ctl[j].e.textContent.trim().slice(0, 20)}`);
  }
  return out;
}
if (typeof module !== "undefined") module.exports = { fitChecks };
