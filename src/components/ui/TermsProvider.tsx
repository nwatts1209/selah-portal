"use client";
import { setTermOverrides, type TermOverride } from "@/lib/terms";

/** Applies Settings → App Terms renames before any page below it renders. */
export function TermsProvider({ overrides, children }: { overrides: Record<string, TermOverride>; children: React.ReactNode }) {
  setTermOverrides(overrides);
  return <>{children}</>;
}
