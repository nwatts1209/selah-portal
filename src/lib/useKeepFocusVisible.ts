"use client";
import { useEffect } from "react";

/**
 * Keeps the field you're typing in visible above the on-screen keyboard, in every browser (iPhone, Android, installed app).
 * Uses window.visualViewport (the part of the page you can actually see) when the browser has it; otherwise just
 * centers the field after the keyboard has had time to open.
 */
export function useKeepFocusVisible() {
  useEffect(() => {
    const vv = window.visualViewport;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const field = (): HTMLElement | null => {
      const el = document.activeElement;
      return el instanceof HTMLElement && /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName) ? el : null;
    };
    const reveal = () => {
      const el = field(); if (!el) return;
      if (!vv) { el.scrollIntoView({ block: "center" }); return; }
      const r = el.getBoundingClientRect(); // layout-viewport coordinates; the visible part starts at vv.offsetTop
      if (r.top < vv.offsetTop + 8 || r.bottom > vv.offsetTop + vv.height - 8) el.scrollIntoView({ block: "center" });
    };
    const later = (ms: number) => () => { if (timer) clearTimeout(timer); timer = setTimeout(reveal, ms); };
    const onFocus = later(320), onViewport = later(60);
    document.addEventListener("focusin", onFocus);
    vv?.addEventListener("resize", onViewport);
    return () => {
      document.removeEventListener("focusin", onFocus);
      vv?.removeEventListener("resize", onViewport);
      if (timer) clearTimeout(timer);
    };
  }, []);
}
