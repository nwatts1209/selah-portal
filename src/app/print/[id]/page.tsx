import { createClient } from "@supabase/supabase-js";
import { notFound } from "next/navigation";
import type { Snapshot } from "@/lib/esignTypes";
import type { CertSigner } from "@/components/docs/Certificate";
import { PrintView } from "./PrintView";

export const dynamic = "force-dynamic";
export const metadata = { robots: { index: false } };

type Payload = { code: string; status: string; kind: string; snapshot: Snapshot; snapshot_sha256: string; created_at: string; completed_at: string | null; signers: CertSigner[]; events: { at: string; action: string; detail: string | null }[] };

/** Printable copy of a sent document (used by the PDF printer). Needs the request's secret print key. */
export default async function PrintPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ k?: string; cert?: string }> }) {
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  if (!/^[0-9a-f-]{36}$/.test(id) || !sp.k) notFound();
  const sb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, { auth: { persistSession: false } });
  const { data } = await sb.rpc("print_payload", { p_request: id, p_key: sp.k });
  if (!data) notFound();
  return <PrintView p={data as Payload} withCertificate={sp.cert === "1"} />;
}
