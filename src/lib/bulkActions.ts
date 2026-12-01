"use server";
import { revalidatePath } from "next/cache";
import { getSessionProfile } from "@/lib/supabase/server";
import { refreshWebsite } from "@/lib/websiteRefresh";
import { BULK_TABLES, PROTECTED_DOC_STATUSES, bulkFields, bulkWritable, friendlyBulkError, requiredFields, summarize, type BulkFailure } from "@/lib/bulk";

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
    else if (f.type === "number" || f.type === "money") v = v === "" || v == null ? null : Number(v);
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

    // Temporary safety: company delete must never remove engagements, contacts, locations or notes.
    // Blocked until "soft delete" (keep everything, mark the company Deleted, allow Restore) ships.
    if (table === "companies") return { ok: false, error: "Deleting companies is paused while it's changed to keep everything linked to them. Try again shortly." };

    // Documents: same delete as Document Studio, but signed / accepted / approved / paid ones are protected here.
    if (table === "documents") {
      const [{ data: docs, error }, { data: sigs }] = await Promise.all([
        sb.from("documents").select("id, status, amount_paid").in("id", todo),
        sb.from("signature_requests").select("document_id, status, signed_pdf_path").in("document_id", todo),
      ]);
      if (error) return { ok: false, error: friendlyBulkError(error.message) };
      const signed = new Set((sigs ?? []).filter((r) => r.status === "Completed" || r.signed_pdf_path).map((r) => r.document_id as string));
      const byId = new Map((docs ?? []).map((d) => [d.id as string, d]));
      todo = todo.filter((id) => {
        const d = byId.get(id);
        if (!d) { failures.push({ id, reason: GONE }); return false; }
        if (PROTECTED_DOC_STATUSES.includes(d.status) || Number(d.amount_paid) > 0 || signed.has(id)) {
          failures.push({ id, reason: "It's signed, accepted or paid (open it to delete it on its own)." });
          return false;
        }
        return true;
      });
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
    return { ok: true, done: deleted.length, failures, message: summarize("Deleted", deleted.length, failures) };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? friendlyBulkError(e.message) : "Something went wrong." };
  }
}
