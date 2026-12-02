import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { docPayload } from "@/lib/docs/payload";
import { depositInvoice } from "@/lib/startEngagement";
import { todayIso } from "@/components/docs/format";
import type { DocFull, OrgSettings } from "@/lib/docs/types";

/**
 * When a proposal made by Start Engagement (with "Add a 50% deposit invoice after it's signed") is fully signed,
 * draft the deposit invoice. Never sent automatically. Safe to run again: one deposit invoice per proposal.
 */
export async function draftDepositOnSign(sb: SupabaseClient, proposalId: string): Promise<{ ok: boolean; id?: string; error?: string }> {
  const { data: d } = await sb.from("documents").select("*, document_lines(*)").eq("id", proposalId).maybeSingle();
  if (!d || d.doc_type !== "proposal" || !d.extras?.deposit_on_sign) return { ok: true };
  const { data: have } = await sb.from("documents").select("id").eq("source_doc_id", proposalId).eq("doc_type", "invoice").contains("extras", { deposit: true }).limit(1);
  if (have?.length) return { ok: true, id: have[0].id as string };
  const { data: org } = await sb.from("org_settings").select("*").eq("id", 1).maybeSingle();
  const { document_lines, ...h } = d as Record<string, unknown> & { document_lines: Record<string, unknown>[] };
  const proposal = {
    ...h, sections: [], discounts: [], options: [], payments: [], clauses: [],
    lines: (document_lines ?? []).map((l) => ({ ...l, qty: Number(l.qty ?? 0), rate: Number(l.rate ?? 0) })),
  } as unknown as DocFull;
  const o = { ...(org ?? { company_name: "" }), default_tax_rate: Number(org?.default_tax_rate ?? 0), default_valid_days: Number(org?.default_valid_days ?? 30) } as OrgSettings;
  const inv = depositInvoice(proposal, o, todayIso());
  if (!inv) return { ok: true };
  const { data: id, error } = await sb.rpc("save_document", { p: docPayload(inv) });
  if (error) return { ok: false, error: error.message };
  return { ok: true, id: id as string };
}
