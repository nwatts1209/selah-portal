"use server";
/**
 * Single-record delete with protections (DESIGN rule 20). The browser never decides the tier: every check here
 * re-reads the record from the database and applies the same rules as lib/deletePolicy.ts.
 */
import { revalidatePath } from "next/cache";
import { createClient } from "@supabase/supabase-js";
import { getSessionProfile } from "@/lib/supabase/server";
import { WRITABLE } from "@/lib/forms";
import { friendlyBulkError } from "@/lib/bulk";
import { DOC_TYPES, isDocType, type DocType } from "@/lib/docs/types";
import { keepSourceNumbers } from "@/lib/docs/linkServer";
import { cleanCode, confirmMatches, docTier, friendlyCodeError, isCode, isReason, logLabel, type DocFacts, type Tier } from "@/lib/deletePolicy";

type Ok = { ok: true; message?: string };
type Fail = { ok: false; error: string };
export type DeleteInfo = { ok: true; tier: Tier; number: string | null; label: string; email: string | null } | Fail;

/** Tables a single delete may touch besides WRITABLE ones (each has its own form elsewhere). */
const EXTRA_TABLES = ["files", "contract_clauses", "document_templates", "documents", "companies"];

/** A Supabase client that never reads or writes cookies, so it can't change the signed-in browser session. */
const detached = () => createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, {
  auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
});

async function admin() {
  const s = await getSessionProfile();
  if (!s.user || !s.profile || !["admin", "staff"].includes(s.profile.role)) return null;
  return { ...s, email: (s.profile.email || s.user.email || "").trim().toLowerCase() || null };
}
type Admin = NonNullable<Awaited<ReturnType<typeof admin>>>;

/** Everything about a document the tier rules and the log need. */
async function loadDoc(sb: Admin["sb"], id: string) {
  const { data: doc, error } = await sb.from("documents").select("*, companies(name)").eq("id", id).maybeSingle();
  if (error || !doc) return null;
  const { data: reqs } = await sb.from("signature_requests")
    .select("id, code, kind, status, signed_pdf_path, signed_pdf_sha256, snapshot_sha256, completed_at, created_at, signature_signers(party, name, email, status, sent_at, viewed_at, signed_at)")
    .eq("document_id", id);
  const requests = (reqs ?? []).map((r) => ({ ...r, signers: r.signature_signers ?? [] }));
  const facts: DocFacts = { status: doc.status, number: doc.number, sent_at: doc.sent_at, amount_paid: doc.amount_paid, requests };
  const typeLabel = isDocType(doc.doc_type) ? DOC_TYPES[doc.doc_type as DocType].label : String(doc.doc_type ?? "");
  const label = logLabel([doc.number, typeLabel, doc.title, (doc.companies as { name?: string } | null)?.name]);
  return { doc, requests, tier: docTier(facts), label };
}

/** Which tier a record needs, read fresh from the database. */
export async function deleteInfo(table: string, id: string): Promise<DeleteInfo> {
  const a = await admin();
  if (!a) return { ok: false, error: "Only admins can delete records." };
  if (table !== "documents") return { ok: true, tier: 1, number: null, label: "", email: a.email };
  const d = await loadDoc(a.sb, id);
  if (!d) return { ok: false, error: "It couldn't be found. It may already be deleted." };
  return { ok: true, tier: d.tier, number: d.doc.number ?? null, label: d.label, email: a.email };
}

// Best-effort limit on top of Supabase's own (one code per address per minute).
const lastSent = new Map<string, number>();
const WAIT_MS = 60_000;

/** Emails a 6-digit code to the signed-in admin's OWN address (never anyone else's). */
export async function requestDeleteCode(): Promise<Ok | Fail> {
  const a = await admin();
  if (!a) return { ok: false, error: "Only admins can delete records." };
  if (!a.email) return { ok: false, error: "Your login has no email address to send a code to." };
  const prev = lastSent.get(a.email) ?? 0;
  if (Date.now() - prev < WAIT_MS) return { ok: false, error: "A code was just sent. Wait a minute, then try again." };
  lastSent.set(a.email, Date.now());
  const { error } = await detached().auth.signInWithOtp({ email: a.email, options: { shouldCreateUser: false } });
  if (error) {
    // Supabase's own "too many requests" keeps our timer; any other failure lets the person try again right away.
    if (!/seconds|rate|too many|security purposes/i.test(error.message)) lastSent.delete(a.email);
    return { ok: false, error: friendlyCodeError(error.message) };
  }
  return { ok: true, message: `Code sent to ${a.email}.` };
}

/** Checks a code against the admin's own email on a throwaway client, then ends that throwaway session. */
async function verifyCode(email: string, code: string): Promise<boolean> {
  const c = detached();
  const { data, error } = await c.auth.verifyOtp({ email, token: cleanCode(code), type: "email" });
  if (error || !data.session) return false;
  await c.auth.signOut({ scope: "local" }).catch(() => undefined);
  return true;
}

export type DeleteInput = { table: string; id: string; typed: string; code?: string; reason?: string };

/** Deletes one record after re-checking its protection tier on the server. */
export async function protectedDelete(input: DeleteInput): Promise<Ok | Fail> {
  try {
    const a = await admin();
    if (!a) return { ok: false, error: "Only admins can delete records." };
    const { table, id, typed } = input;
    if (!WRITABLE[table] && !EXTRA_TABLES.includes(table)) return { ok: false, error: "This kind of record can't be deleted here." };
    const { sb } = a;

    if (table === "documents") {
      const d = await loadDoc(sb, id);
      if (!d) return { ok: false, error: "It couldn't be found. It may already be deleted." };
      const number = d.doc.number ?? null;
      if (!confirmMatches(d.tier, typed, number)) return { ok: false, error: d.tier === 1 ? "Type DELETE to confirm." : `Type ${number} to confirm.` };
      if (d.tier === 3) {
        if (!isReason(input.reason)) return { ok: false, error: "Say why you're deleting it." };
        if (!isCode(input.code)) return { ok: false, error: "Enter the 6-digit code from your email." };
        if (!a.email || !(await verifyCode(a.email, input.code!))) return { ok: false, error: "That code didn't work or has expired. Email yourself a new one." };
      }
      // The signed PDFs stay in storage (signed-documents) and the e-signature records stay too (their link to the
      // document is simply cleared), so /verify keeps working. The log records where they are.
      // Documents made from this one keep a note of its number (their link clears itself when it goes).
      await keepSourceNumbers(sb, [id]);
      const kept = d.requests.filter((r) => r.signed_pdf_path).map((r) => ({ bucket: "signed-documents", path: r.signed_pdf_path, request: r.code, sha256: r.signed_pdf_sha256 }));
      if (d.tier === 1) {
        const { data, error } = await sb.from("documents").delete().eq("id", id).select("id");
        if (error) return { ok: false, error: friendlyBulkError(error.message) };
        if (!data?.length) return { ok: false, error: "It couldn't be found, or your account can't delete it." };
      } else {
        const [lines, payments] = await Promise.all([
          sb.from("document_lines").select("*").eq("document_id", id),
          sb.from("document_payments").select("*").eq("document_id", id),
        ]);
        const snapshot = { document: d.doc, lines: lines.data ?? [], payments: payments.data ?? [], signature_requests: d.requests.map(({ signature_signers: _s, ...r }) => { void _s; return r; }) };
        const { error } = await sb.rpc("delete_document_logged", { p_id: id, p_label: d.label, p_tier: d.tier, p_reason: input.reason ?? null, p_snapshot: snapshot, p_kept: kept });
        if (error) return { ok: false, error: friendlyBulkError(error.message) };
      }
      revalidatePath("/", "layout");
      return { ok: true };
    }

    if (!confirmMatches(1, typed)) return { ok: false, error: "Type DELETE to confirm." };

    if (table === "companies") {
      const { error } = await sb.rpc("set_company_deleted", { p_id: id, p_deleted: true, p_reason: input.reason ?? null });
      if (error) return { ok: false, error: friendlyBulkError(error.message) };
      revalidatePath("/", "layout");
      return { ok: true };
    }

    let path: string | null = null;
    if (table === "files") {
      const { data } = await sb.from("files").select("storage_path").eq("id", id).maybeSingle();
      path = data?.storage_path ?? null;
    }
    const { data, error } = await sb.from(table).delete().eq("id", id).select("id");
    if (error) return { ok: false, error: friendlyBulkError(error.message) };
    if (!data?.length) return { ok: false, error: "It couldn't be found, or your account can't delete it." };
    if (path) await sb.storage.from("company-files").remove([path]);
    revalidatePath("/", "layout");
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? friendlyBulkError(e.message) : "Something went wrong." };
  }
}

/** Brings a soft-deleted company back (logged). */
export async function restoreCompanies(ids: string[]): Promise<{ ok: true; done: number; message: string } | Fail> {
  const a = await admin();
  if (!a) return { ok: false, error: "Only admins can restore records." };
  let done = 0; const errs: string[] = [];
  for (const id of [...new Set(ids)].slice(0, 2000)) {
    const { error } = await a.sb.rpc("set_company_deleted", { p_id: id, p_deleted: false });
    if (error) errs.push(friendlyBulkError(error.message)); else done++;
  }
  revalidatePath("/", "layout");
  if (!done && errs.length) return { ok: false, error: errs[0] };
  return { ok: true, done, message: `Restored ${done}.${errs.length ? ` ${errs.length} couldn't be restored.` : ""}` };
}
