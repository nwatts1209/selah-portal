import { headers } from "next/headers";
import { anonClient } from "@/lib/esignPublic";
import { clientIp } from "@/lib/esign";
import { SignView, type OpenResult } from "./SignView";

export const dynamic = "force-dynamic";
export const metadata = { title: "Review & Sign · Selah Consulting", robots: { index: false, follow: false } };

/** Public signing page. The link token is checked by the database on every step. */
export default async function SignPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const h = await headers();
  const { data } = await anonClient().rpc("sign_open", { p_token: token, p_ip: clientIp(h), p_ua: h.get("user-agent") });
  return <SignView token={token} data={(data ?? { error: "not_found" }) as OpenResult} />;
}
