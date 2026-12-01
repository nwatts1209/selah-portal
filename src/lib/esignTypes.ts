/** E-signature shapes shared by the portal, the public signing page and the PDF printer. */
import type { DocFull, DocLookups, OrgSettings } from "./docs/types";

export const SIG_FONTS = ["Great Vibes", "Allura", "Dancing Script", "Homemade Apple"] as const;
export type SigFont = (typeof SIG_FONTS)[number];

/** A signature as drawn on the document. */
export type ESig = {
  party: "client" | "selah"; name: string; title?: string | null; signed_at?: string | null;
  sig_type?: "typed" | "drawn" | null; sig_font?: string | null; sig_text?: string | null; sig_image?: string | null;
};
/** The document frozen at send time (it can't change underneath a signer). */
export type Snapshot = { doc: DocFull; lookups: DocLookups; org: OrgSettings; sourceNumber: string | null };
/** What the signer adopts in the browser. */
export type AdoptedSig = { type: "typed"; font: SigFont; text: string } | { type: "drawn"; image: string; text?: string };
export type SavedSignature = { name: string; title: string | null; sig_type: "typed" | "drawn"; sig_font: string | null; sig_image: string | null };

export const fontFamily = (f?: string | null) => `'${f || "Allura"}', 'Brush Script MT', cursive`;
