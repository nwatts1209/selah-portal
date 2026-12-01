/**
 * Delete protections (DESIGN rule 20). ONE set of rules used by single delete, bulk delete and the server checks,
 * so they can never drift apart. Pure: no database or browser code here.
 *
 *  Tier 1 — ordinary records, and documents never sent (drafts): type DELETE.
 *  Tier 2 — documents that left the building or have money / signature activity but are NOT fully signed
 *           (sent, viewed, accepted, approved, partly signed, partly paid, paid…): type the document number.
 *  Tier 3 — documents fully signed by every party: type the number, enter a code emailed to you, and give a reason.
 */
import { CONFIRM_WORD } from "./bulk";

export type Tier = 1 | 2 | 3;

/** What the rules need to know about a document and its e-signature requests. */
export type DocFacts = {
  status: string | null;
  number?: string | null;
  sent_at?: string | null;
  amount_paid?: number | string | null;
  requests?: {
    kind?: string | null; status?: string | null; signed_pdf_path?: string | null;
    signers?: { status?: string | null; signed_at?: string | null }[];
  }[];
};

/** Document statuses that mean every party has signed. */
export const FULLY_SIGNED_STATUSES = ["Signed", "Active", "Completed", "Final"];
/** Statuses a document can have without ever leaving the building. */
const UNSENT_STATUSES = ["Draft", "Void", ""];

const signerSigned = (s: { status?: string | null; signed_at?: string | null }) => s.status === "Signed" || !!s.signed_at;

/** True when an e-signature request shows every signer has signed. */
function requestComplete(r: NonNullable<DocFacts["requests"]>[number]): boolean {
  if (r.status === "Completed" || r.signed_pdf_path) return true;
  const s = r.signers ?? [];
  return r.kind !== "email" && s.length > 0 && s.every(signerSigned);
}

/** The protection tier for one document. */
export function docTier(d: DocFacts): Tier {
  const reqs = d.requests ?? [];
  const status = (d.status ?? "").trim();
  if (FULLY_SIGNED_STATUSES.includes(status) || reqs.some(requestComplete)) return 3;
  const anySigned = reqs.some((r) => (r.signers ?? []).some(signerSigned));
  if (!UNSENT_STATUSES.includes(status) || !!d.sent_at || Number(d.amount_paid) > 0 || reqs.length > 0 || anySigned) return 2;
  return 1;
}

/** Tier for any record: only documents are ever above Tier 1. */
export function tierFor(table: string, doc?: DocFacts | null): Tier {
  return table === "documents" && doc ? docTier(doc) : 1;
}

/** Bulk delete only handles Tier 1. Anything higher must be deleted on its own. */
export const bulkAllowed = (tier: Tier) => tier === 1;
export const BULK_REFUSED = "Sent, signed or paid ones must be deleted on their own (open each one to confirm).";

/** Normalises a typed document number so spaces and lower case don't matter ("p-1007 " = "P-1007"). */
const normNumber = (s: string | null | undefined) => String(s ?? "").replace(/\s+/g, "").toUpperCase();

/** What the person must type for this tier: DELETE, or the document number. */
export function confirmWordFor(tier: Tier, number?: string | null): string {
  return tier === 1 || !number ? CONFIRM_WORD : number;
}

/** True when the typed text matches what this tier asks for. DELETE must be exact capitals. */
export function confirmMatches(tier: Tier, typed: string | null | undefined, number?: string | null): boolean {
  if (tier === 1 || !number) return typed === CONFIRM_WORD;
  return normNumber(typed) !== "" && normNumber(typed) === normNumber(number);
}

/** A 6-digit code (spaces ignored). */
export const cleanCode = (s: string | null | undefined) => String(s ?? "").replace(/\s+/g, "");
export const isCode = (s: string | null | undefined) => /^\d{6}$/.test(cleanCode(s));

/** Reasons must say something (at least a few characters). */
export const REASON_MIN = 4;
export const isReason = (s: string | null | undefined) => String(s ?? "").trim().length >= REASON_MIN;

/** Everything the Delete button needs before it turns on. */
export function readyToDelete(tier: Tier, input: { typed: string; code?: string; reason?: string }, number?: string | null): boolean {
  if (!confirmMatches(tier, input.typed, number)) return false;
  if (tier < 3) return true;
  return isCode(input.code) && isReason(input.reason);
}

/** Short line for the ⓘ explaining why this tier asks for what it asks for. */
export function tierHelp(tier: Tier): string {
  switch (tier) {
    case 3: return "Everyone has signed this, so it's a legal record. To delete it you confirm the number, enter a code we email to you, and say why. The signed PDF and signing record are kept, and the delete is logged.";
    case 2: return "This has been sent, signed by someone, accepted or paid, so the client may have a copy. Type its number to confirm. The delete is logged.";
    default: return "Deleting can't be undone. Type DELETE to make sure it's on purpose.";
  }
}

/** Friendly words for Supabase's "too many requests" replies. */
export function friendlyCodeError(msg: string): string {
  const m = (msg || "").toLowerCase();
  if (m.includes("seconds") || m.includes("rate") || m.includes("too many") || m.includes("security purposes")) return "A code was just sent. Wait a minute, then try again.";
  if (m.includes("error sending") || m.includes("smtp") || m.includes("email")) return "The code email couldn't be sent just now. Try again in a minute.";
  if (m.includes("expired") || m.includes("invalid") || m.includes("token")) return "That code didn't work or has expired. Email yourself a new one.";
  return msg || "Something went wrong.";
}

/** Label kept in the deletion log, e.g. "P-1007 · Proposal · Ridgeline HVAC". */
export const logLabel = (parts: (string | null | undefined)[]) => parts.map((p) => (p ?? "").trim()).filter(Boolean).join(" · ");
