"use server";
import { revalidatePath } from "next/cache";
import { getSessionProfile } from "@/lib/supabase/server";
import { refreshWebsite } from "@/lib/websiteRefresh";
import { keepSourceNumbers } from "@/lib/docs/linkServer";
import { BULK_REFUSED, bulkAllowed, docTier, type DocFacts } from "@/lib/deletePolicy";
import { BULK_TABLES, bulkFields, bulkWritable, friendlyBulkError, requiredFields, summarize, type BulkFailure } from "@/lib/bulk";

export type BulkResult = { ok: true; done: number; failures: BulkFailure[]; message: string } | { ok: false; error: string };
export type TagMode = "set" | "add" | "remove";

const MAX = 2000;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const GONE = "It couldn't be found, or your account can't change it.";

type Sb = Awaited<ReturnType<typeof getSessionProfile>>["sb"];

async function start(table: string, ids: string[]): Promise<{ sb: Sb; ids: string[] } | { error: string }> {
  if (!BULK_TABLES.includes(table)) return { error: "This kind of record can't be changed in bulk." };
  const clean = [...new Set((ids ?? []).filter((x) => typeof x === "string" && UUID.test(x)))];
  if (!clean.length) return { error: "Nothing is selected." };
  if (clean.length > MAX) return { error: `Pick ${MAX} or fewer at a time.` };
  const { sb, profile } = await getSessionProfile();
  if (!profile || profile.role !== "admin") return { error: "Only admins can change records in bulk." };
  return { sb, ids: clean };
}

async function after(table: string) {
  revalidatePath("/", "layout");
  if (table === "blog_posts") await refreshWebsite();
}

/** Turns one form value into what the database stores, or an error message. */
function normalize(table: string, values: Record<string, unknown>): { data: Record<string, unknown> } | { error: string } {
  const allowed = bulkWritable(table), defs = bulkFields(table), required = requiredFields(table);
  const keys = Object.keys(values ?? {});
  if (!keys.length) return { error: "Pick a field to change." };
  const data: Record<string, unknown> = {};
  for (const k of keys) {
    if (!allowed.includes(k)) return { error: "That field can't be changed in bulk." };
    const f = defs.find((d) => d.name === k)!;
    let v = values[k];
    if (f.type === "check") v = Boolean(v);
    else if (f.type === "number" || f.type === "money" || f.type === "percent") v = v === "" || v == null ? null : Number(v);
    else if (f.type === "tags") v = (Array.isArray(v) ? v : String(v ?? "").split(",")).map((s) => String(s).trim()).filter(Boolean);
    else v = typeof v === "string" ? (v.trim() || null) : v ?? null;
    if (typeof v === "number" && !Number.isFinite(v)) return { error: `${f.label} needs a number.` };
    if (f.type === "date" && v != null && !/^\d{4}-\d{2}-\d{2}$/.test(String(v))) return { error: `${f.label} needs a date.` };
    if (f.options && v != null && !f.options.includes(String(v))) return { error: `Pick ${f.label} from the list.` };
    if (v == null && required.includes(k)) return { error: `${f.label} can't be left empty.` };
    data[k] = v;
  }
  return { data };
}

/** Sets the same value on every selected record. Tags can be added to or removed from what each record already has. */
export async function bulkUpdate(table: string, ids: string[], values: Record<string, unknown>, tagMode: TagMode = "set"): Promise<BulkResult> {
  try {
    const s = await start(table, ids);
    if ("error" in s) return { ok: false, error: s.error };
    const n = normalize(table, values);
    if ("error" in n) return { ok: false, error: n.error };
    const { sb } = s;
    const failures: BulkFailure[] = [];
    let done = 0;
    const tagKey = Object.keys(n.data).find((k) => Array.isArray(n.data[k]));

    if (tagKey && tagMode !== "set") {
      const { data: rows, error } = await sb.from(table).select(`id, ${tagKey}`).in("id", s.ids);
      if (error) return { ok: false, error: friendlyBulkError(error.message) };
      const have = new Map((rows as unknown as Record<string, unknown>[]).map((r) => [String(r.id), (r[tagKey] as string[] | null) ?? []]));
      const change = n.data[tagKey] as string[];
      for (const id of s.ids) {
        const cur = have.get(id);
        if (!cur) { failures.push({ id, reason: GONE }); continue; }
        const lower = change.map((t) => t.toLowerCase());
        const next = tagMode === "add" ? [...cur, ...change.filter((t) => !cur.some((c) => c.toLowerCase() === t.toLowerCase()))] : cur.filter((c) => !lower.includes(c.toLowerCase()));
        const { error: e } = await sb.from(table).update({ ...n.data, [tagKey]: next }).eq("id", id);
        if (e) failures.push({ id, reason: friendlyBulkError(e.message) }); else done++;
      }
    } else {
      const { data: rows, error } = await sb.from(table).update(n.data).in("id", s.ids).select("id");
      if (!error) {
        const got = new Set((rows ?? []).map((r: { id: string }) => r.id));
        done = got.size;
        for (const id of s.ids) if (!got.has(id)) failures.push({ id, reason: GONE });
      } else {
        // One bad row fails the whole statement: go one by one so the good ones still save and each problem is named.
        for (const id of s.ids) {
          const { data: r, error: e } = await sb.from(table).update(n.data).eq("id", id).select("id");
          if (e) failures.push({ id, reason: friendlyBulkError(e.message) });
          else if (!r?.length) failures.push({ id, reason: GONE });
          else done++;
        }
      }
    }
    // Savings vendors keep the date a saving was confirmed on a bill (same rule as the vendor form).
    if (table === "savings_vendors" && "status" in n.data && done) {
      const ok = s.ids.filter((id) => !failures.some((f) => f.id === id));
      if (n.data.status === "Verified") await sb.from(table).update({ verified_on: new Date().toISOString().slice(0, 10) }).in("id", ok).is("verified_on", null);
      else await sb.from(table).update({ verified_on: null }).in("id", ok);
    }
    await after(table);
    return { ok: true, done, failures, message: summarize("Updated", done, failures) };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? friendlyBulkError(e.message) : "Something went wrong." };
  }
}

/** Deletes every selected record it safely can, and explains each one it couldn't. */
export async function bulkDelete(table: string, ids: string[]): Promise<BulkResult> {
  try {
    const s = await start(table, ids);
    if ("error" in s) return { ok: false, error: s.error };
    const { sb } = s;
    const failures: BulkFailure[] = [];
    let todo = s.ids;

    // Companies are never destroyed: "Delete" hides them (soft delete, logged) and every child record stays.
    if (table === "companies") {
      const deleted: string[] = [];
      for (const id of todo) {
        const { error } = await sb.rpc("set_company_deleted", { p_id: id, p_deleted: true });
        if (error) failures.push({ id, reason: error.message.includes("not found") ? GONE : friendlyBulkError(error.message) });
        else deleted.push(id);
      }
      await after(table);
      return { ok: true, done: deleted.length, failures, message: summarize("Deleted", deleted.length, failures) };
    }

    // Documents: the same protection rules as single delete (lib/deletePolicy). Only Tier 1 (never sent) goes in bulk.
    if (table === "documents") {
      const [{ data: docs, error }, { data: sigs }] = await Promise.all([
        sb.from("documents").select("id, status, sent_at, amount_paid").in("id", todo),
        sb.from("signature_requests").select("document_id, kind, status, signed_pdf_path, signature_signers(status, signed_at)").in("document_id", todo),
      ]);
      if (error) return { ok: false, error: friendlyBulkError(error.message) };
      const reqs = new Map<string, NonNullable<DocFacts["requests"]>>();
      for (const r of sigs ?? []) {
        const k = r.document_id as string;
        reqs.set(k, [...(reqs.get(k) ?? []), { kind: r.kind, status: r.status, signed_pdf_path: r.signed_pdf_path, signers: r.signature_signers ?? [] }]);
      }
      const byId = new Map((docs ?? []).map((d) => [d.id as string, d]));
      todo = todo.filter((id) => {
        const d = byId.get(id);
        if (!d) { failures.push({ id, reason: GONE }); return false; }
        if (!bulkAllowed(docTier({ ...d, requests: reqs.get(id) ?? [] }))) { failures.push({ id, reason: BULK_REFUSED }); return false; }
        return true;
      });
      // Documents made from these keep a note of the number (their link clears itself when the parent goes).
      await keepSourceNumbers(sb, todo);
    }

    // Question Library: questions already used on an engagement are archived (taken out of every starting set), not deleted.
    let archived = 0;
    if (table === "discovery_questions" && todo.length) {
      const [eq, da] = await Promise.all([
        sb.from("engagement_questions").select("question_id").in("question_id", todo),
        sb.from("discovery_answers").select("question_id").in("question_id", todo),
      ]);
      const used = new Set([...(eq.data ?? []), ...(da.data ?? [])].map((r) => r.question_id as string));
      const keep = todo.filter((id) => used.has(id));
      if (keep.length) {
        const { error } = await sb.from("discovery_questions").update({ archived: true }).in("id", keep);
        if (error) keep.forEach((id) => failures.push({ id, reason: friendlyBulkError(error.message) }));
        else { archived = keep.length; await sb.from("service_questions").delete().in("question_id", keep); }
        todo = todo.filter((id) => !used.has(id));
      }
    }

    // Files: remember where each one is stored so the stored copy is removed too.
    const paths = new Map<string, string>();
    if (table === "files" && todo.length) {
      const { data } = await sb.from("files").select("id, storage_path").in("id", todo);
      for (const f of data ?? []) if (f.storage_path) paths.set(f.id, f.storage_path);
    }

    const deleted: string[] = [];
    if (todo.length) {
      const { data: rows, error } = await sb.from(table).delete().in("id", todo).select("id");
      if (!error) {
        const got = new Set((rows ?? []).map((r: { id: string }) => r.id));
        for (const id of todo) if (got.has(id)) deleted.push(id); else failures.push({ id, reason: GONE });
      } else {
        // One record in use blocks the whole batch: delete one at a time so the rest still go and each problem is named.
        for (const id of todo) {
          const { data: r, error: e } = await sb.from(table).delete().eq("id", id).select("id");
          if (e) failures.push({ id, reason: friendlyBulkError(e.message) });
          else if (!r?.length) failures.push({ id, reason: GONE });
          else deleted.push(id);
        }
      }
    }
    const stored = deleted.map((id) => paths.get(id)).filter((p): p is string => !!p);
    if (stored.length) await sb.storage.from("company-files").remove(stored);

    await after(table);
    const extra = archived ? ` ${archived} ${archived === 1 ? "was" : "were"} archived instead, because ${archived === 1 ? "it's" : "they're"} used on engagements.` : "";
    return { ok: true, done: deleted.length, failures, message: summarize("Deleted", deleted.length, failures) + extra };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? friendlyBulkError(e.message) : "Something went wrong." };
  }
}
