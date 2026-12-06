import { NextResponse, type NextRequest } from "next/server";
import { hasSyncSecret, systemClient } from "@/lib/microsoftAuth";
import { sendBox, sendMail } from "@/lib/microsoft";
import { appUrl } from "@/lib/esign";
import { emailHtml, textToHtml } from "@/lib/emailHtml";

const esc = (s: string | null | undefined) => (s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** Called by the database when someone books a consultation on the website: alert Selah and auto-reply to the person. */
export async function POST(req: NextRequest) {
  if (!hasSyncSecret(req.headers.get("x-sync-secret"))) return NextResponse.json({ ok: false }, { status: 401 });
  const { id } = (await req.json().catch(() => ({}))) as { id?: string };
  const sb = await systemClient();
  if (!sb) return NextResponse.json({ ok: false, error: "Background user is not set up." }, { status: 500 });
  const { data: q } = await sb.from("website_inquiries").select("*").eq("id", id ?? "").maybeSingle();
  if (!q || q.alert_sent_at) return NextResponse.json({ ok: true, skipped: true });
  const box = await sendBox(sb);
  if (!box.ok || !box.email) return NextResponse.json({ ok: false, error: box.ok ? "No mailbox address." : box.error }, { status: 503 });
  const first = (q.name as string).split(/\s+/)[0];
  const card = q.source === "Digital Card";
  const rows = [
    `<b>${esc(q.name)}</b>${q.job_title ? `, ${esc(q.job_title)}` : ""}${q.company ? ` · ${esc(q.company)}` : ""}`,
    [q.email, q.phone].filter(Boolean).map(esc).join(" · "),
    q.company_size ? `${esc(q.company_size)} employees` : "",
    q.interests?.length ? `Interested in: ${esc(q.interests.join(", "))}` : "",
    q.preferred_times ? `Best times: ${esc(q.preferred_times)}` : "",
    q.how_heard ? `Heard about us: ${esc(q.how_heard)}` : "",
  ].filter(Boolean).join("<br>");
  await sendMail(box.g, {
    to: [{ email: box.email, name: box.name ?? undefined }], ...(q.email ? { replyTo: q.email } : {}),
    subject: `${card ? "New card contact" : "New consultation request"}: ${q.name}${q.company ? `, ${q.company}` : ""}`,
    html: emailHtml({ appUrl: appUrl(), heading: card ? "Someone saved your digital card" : "New consultation request", body: q.challenge ? `<p style="margin:0 0 14px"><b>${card ? "Where we met" : "Biggest challenge"}:</b><br>${esc(q.challenge).replace(/\n/g, "<br>")}</p>` : "", card: rows,
      button: { label: "Open In Portal", url: `${appUrl()}/website?s=requests` }, fine: q.email ? "Reply to this email to answer them directly." : "They left a phone number only." }),
  });
  if (!q.email) {
    await sb.from("website_inquiries").update({ alert_sent_at: new Date().toISOString() }).eq("id", q.id);
    return NextResponse.json({ ok: true });
  }
  const times = q.preferred_times ? `\n\nYou mentioned ${q.preferred_times} works best. I'll aim for that.` : "";
  if (card) await sendMail(box.g, {
    to: [{ email: q.email, name: q.name }],
    subject: "Great connecting with you",
    html: emailHtml({ appUrl: appUrl(), body: textToHtml(`Hi ${first},\n\nGreat connecting with you, and thanks for sharing your info. My details are saved on your phone now, so reach out anytime.\n\nIf it ever helps to have a second set of eyes on how your business runs or what you're paying vendors, I'm happy to take a look.\n\nTalk soon,\n${box.name || "Nathan Watts"}\nSelah Consulting · Chattanooga, TN`) }),
  });
  else await sendMail(box.g, {
    to: [{ email: q.email, name: q.name }],
    subject: "Thanks for reaching out to Selah Consulting",
    html: emailHtml({ appUrl: appUrl(), body: textToHtml(`Hi ${first},\n\nThanks for reaching out to Selah Consulting. I've got your request and will be in touch within one business day to set up your free consultation.${times}\n\nTalk soon,\n${box.name || "Nathan Watts"}\nSelah Consulting · Chattanooga, TN`) }),
  });
  await sb.from("website_inquiries").update({ alert_sent_at: new Date().toISOString() }).eq("id", q.id);
  return NextResponse.json({ ok: true });
}
