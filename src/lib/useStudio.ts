"use client";
import { useSyncExternalStore } from "react";

/**
 * iPad Studio (DESIGN.md section 11): true when <html data-layout="tablet"> and the screen is tablet-sized.
 * Phones in that layout keep the regular pages (they get the phone top bar and tab bar).
 * False while the server renders; pages that swap on it hide the regular view with `.std-only` until then.
 */
export const STUDIO_MIN = 700;
/** Width at and above which iPad Studio list pages show the preview pane (an 11" iPad in landscape is 1194px). */
export const STUDIO_SPLIT_MIN = 1000;

function subscribe(cb: () => void) {
  const mqs = [matchMedia(`(min-width: ${STUDIO_MIN}px)`), matchMedia(`(min-width: ${STUDIO_SPLIT_MIN}px)`)];
  mqs.forEach((m) => m.addEventListener("change", cb));
  const mo = new MutationObserver(cb);
  mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-layout"] });
  return () => { mqs.forEach((m) => m.removeEventListener("change", cb)); mo.disconnect(); };
}
const isTablet = () => document.documentElement.dataset.layout === "tablet";

export function useStudio() {
  return useSyncExternalStore(subscribe, () => isTablet() && matchMedia(`(min-width: ${STUDIO_MIN}px)`).matches, () => false);
}
/** iPad Studio and wide enough for a list + preview pane. */
export function useStudioSplit() {
  return useSyncExternalStore(subscribe, () => isTablet() && matchMedia(`(min-width: ${STUDIO_SPLIT_MIN}px)`).matches, () => false);
}
