import "server-only";
import { cache } from "react";
import { supabaseServer } from "@/lib/supabase/server";
import { appUrl, buildCompanyInfo, setCompanyInfo, type CompanyInfo, type CompanyInput } from "@/lib/company";
import { unsealText } from "@/lib/esign";
import type { Portal, PortalChoice, PortalFinding, PortalLocked, PortalChoiceOption, PortalDocument, PortalOrg, RawDocument, RawPortal } from "./types";

type OrgRow = CompanyInput & { consultant_name?: string | null; consultant_title?: string | null };

/** Business details for the client side. Clients cannot read org_settings, so this goes through client_org_info(). */
async function loadOrg(): Promise<{ info: CompanyInfo; row: OrgRow }> {
  const sb = await supabaseServer();
  const { data, error } = await sb.rpc("client_org_info");
  const row = (!error && data ? data : {}) as OrgRow;
  const info = buildCompanyInfo(row);
  setCompanyInfo(info);
  return { info, row };
}

/** Turns the database's document rows into browser-safe rows: signing tokens are decrypted here and only the final link leaves the server. */
function safeDoc(d: RawDocument): PortalDocument {
  const { request, ...rest } = d;
  const signer = request?.my_signer ?? null;
  const token = signer ? unsealText(signer.token_enc) : null;
  return {
    ...rest,
    needsMySignature: !!signer,
    signUrl: token ? `${appUrl()}/sign/${encodeURIComponent(token)}` : null,
    viewUrl: request?.id && request.print_key ? `/print/${request.id}?k=${encodeURIComponent(request.print_key)}` : null,
    signed: !!request?.signed || !!request?.completed_at,
    completedAt: request?.completed_at ?? null,
  };
}

/** Comparisons sent to this client to choose. Only what the cards need leaves the server (the saved results are dropped). */
function safeChoices(data: unknown): PortalChoice[] {
  if (!Array.isArray(data)) return [];
  return (data as (PortalChoice & { options: (PortalChoiceOption & { results?: unknown })[] | null })[]).map((c) => ({
    id: c.id, title: c.title, calc_key: c.calc_key, engagement_id: c.engagement_id, base_id: c.base_id, recommended_id: c.recommended_id,
    chosen_id: c.chosen_id, chosen_at: c.chosen_at, sent_at: c.sent_at,
    options: (c.options ?? []).map((o) => ({ id: o.id, label: o.label, inputs: o.inputs ?? {}, annual_value: o.annual_value == null ? null : Number(o.annual_value), features: o.features ?? [] })),
  }));
}

/**
 * Everything the signed-in client may see, loaded once per request.
 * Returns null when this login has no portal access (not a client, or Portal Access is off).
 */
export const loadPortal = cache(async (): Promise<{ portal: Portal | null; company: CompanyInfo }> => {
  const sb = await supabaseServer();
  const [{ data }, org, cmp] = await Promise.all([sb.rpc("client_portal"), loadOrg(), sb.rpc("client_comparisons")]);
  if (!data) return { portal: null, company: org.info };
  const raw = data as RawPortal;
  const lastSelah = [...(raw.messages ?? [])].reverse().find((m) => m.sender === "selah" && m.author_name)?.author_name;
  const orgOut: PortalOrg = {
    consultantName: org.row.consultant_name?.trim() || lastSelah || org.info.name,
    consultantTitle: org.row.consultant_title?.trim() || null,
    phone: org.info.phone, email: org.info.email,
  };
  const portal: Portal = {
    contact: raw.contact, company: raw.company,
    engagements: raw.engagements ?? [], questions: raw.questions ?? [],
    findings: (raw.findings ?? []).filter((f): f is PortalFinding => !("locked" in f && f.locked)),
    locked: (raw.findings ?? []).filter((f): f is PortalLocked => "locked" in f && f.locked === true),
    file_requests: raw.file_requests ?? [], files: raw.files ?? [], meetings: raw.meetings ?? [], messages: raw.messages ?? [],
    documents: (raw.documents ?? []).map(safeDoc),
    org: orgOut,
    choices: cmp.error ? [] : safeChoices(cmp.data),
  };
  return { portal, company: org.info };
});
