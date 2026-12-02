"use client";
import { createContext, useContext } from "react";
import { setPortalTimeZone } from "@/lib/portal/derive";
import type { Portal } from "@/lib/portal/types";

const Ctx = createContext<Portal | null>(null);

/** Gives every client-portal screen the data the layout loaded once (client_portal()), and the visitor's time zone. */
export function PortalProvider({ portal, timeZone, children }: { portal: Portal; timeZone?: string | null; children: React.ReactNode }) {
  setPortalTimeZone(timeZone);
  return <Ctx.Provider value={portal}>{children}</Ctx.Provider>;
}

export function usePortal(): Portal {
  const p = useContext(Ctx);
  if (!p) throw new Error("usePortal must be used inside <PortalProvider>.");
  return p;
}
