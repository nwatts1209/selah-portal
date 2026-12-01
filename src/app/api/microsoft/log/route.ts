import { NextResponse, type NextRequest } from "next/server";
import { requireAdmin } from "@/lib/microsoftAuth";
import { adminMailbox, enc, getAttachment, getMessage, outlookError, saveToFiles } from "@/lib/outlookMail";
import { eventToItem, stripDangerousHtml, textToHtml, type GEvent } from "@/lib/comms";

export const maxDuration = 60;

const peopleText = (l: { name: string; email: string }[]) => l.map((p) => (p.name && p.name !== p.email ? `${p.name} <${p.email}>` : p.email)).join(", ");

/**
 * POST {kind: "email"|"meeting", outlookId, account, engagementId, contactId?, keepText, saveAttachments, createMeeting}
 * Logs an Outlook email or meeting to an engagement. The details are read from Outlook here (never trusted from the browser).
 */
export async function POST(req: NextRequest) {
  const b = await req.json().catch(() => ({})) as { kind?: string; outlookId?: string; account?: string | null; engagementId?: string; contactId?: string | null; keepText?: boolean; saveAttachments?: boolean; createMeeting?: boolean };
  if ((b.kind !== "email" && b.kind !== "meeting") || !b.outlookId || !b.engagementId) return NextResponse.json({ ok: false, error: "Pick an engagement first." }, { status: 400 });
  const m = await adminMailbox(b.account);
  if (!m.ok) return m.res;
  const sb = m.admin.sb;
  const { data: eng } = await sb.from("engagements").select("id, name, company_id").eq("id", b.engagementId).maybeSingle();
  if (!eng) return NextResponse.json({ ok: false, error: "That engagement wasn't found." }, { status: 404 });
  const { data: dupe } = await sb.from("logged_communications").select("id").eq("engagement_id", eng.id).eq("outlook_id", b.outlookId).maybeSingle();
  if (dupe) return NextResponse.json({ ok: true, id: dupe.id, engagementName: eng.name, already: true });
  let contactId: string | null = null;
  if (b.contactId) { const { data } = await sb.from("contacts").select("id").eq("id", b.contactId).maybeSingle(); contactId = data?.id ?? null; }
  const warnings: string[] = [];

  if (b.kind === "email") {
    let msg;
    try { msg = await getMessage(m.g, b.outlookId, m.mailboxes); } catch (e) { return outlookError(e); }
    const body = b.keepText ? stripDangerousHtml(msg.bodyType === "text" ? textToHtml(msg.bodyHtml) : msg.bodyHtml) : null;
    const { data: row, error } = await sb.from("logged_communications").insert({
      engagement_id: eng.id, company_id: eng.company_id, contact_id: contactId, kind: "email", outlook_id: msg.id,
      subject: msg.subject, from_name: msg.from?.name ?? null, from_email: msg.from?.email ?? null,
      to_text: [peopleText(msg.to), msg.cc.length ? `Cc: ${peopleText(msg.cc)}` : ""].filter(Boolean).join(" · ") || null,
      occurred_at: msg.at, body_html: body, preview: msg.preview.slice(0, 500), web_link: msg.webLink, created_by: m.admin.user.id,
    }).select("id").single();
    if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 400 });
    let saved = 0;
    if (b.saveAttachments) {
      for (const a of msg.attachments.filter((x) => x.kind !== "reference")) {
        try {
          const f = await getAttachment(m.g, msg.id, a.id);
          await saveToFiles(sb, f, { companyId: eng.company_id, folderId: null, engagementId: eng.id, uploadedBy: m.admin.user.id, uploadedByName: m.admin.profile?.full_name || m.admin.profile?.email || null });
          saved++;
        } catch (e) { warnings.push((e as Error).message); }
      }
    }
    return NextResponse.json({ ok: true, id: row.id, engagementName: eng.name, savedAttachments: saved, warnings });
  }

  // Meeting
  let ev: GEvent;
  try { ev = await m.g.req<GEvent>("GET", `/me/events/${enc(b.outlookId)}?$select=id,subject,start,end,location,attendees,organizer,webLink,isOnlineMeeting,bodyPreview,isCancelled`, undefined, { Prefer: 'outlook.timezone="UTC"' }); }
  catch (e) { return outlookError(e, "this meeting"); }
  const it = eventToItem(ev);
  let meetingId: string | null = null;
  if (b.createMeeting !== false) {
    const mins = it.end ? Math.max(0, Math.round((new Date(it.end).getTime() - new Date(it.at).getTime()) / 60000)) : null;
    const { data: mt, error } = await sb.from("engagement_meetings").insert({
      engagement_id: eng.id, company_id: eng.company_id, title: it.subject, meeting_type: "Other", scheduled_at: it.at, duration_minutes: mins,
      location: it.location ?? null, attendees: [it.from, ...it.to].filter(Boolean).map((p) => p!.name || p!.email).join(", ") || null,
      status: it.cancelled ? "Canceled" : new Date(it.at).getTime() < Date.now() ? "Completed" : "Scheduled",
    }).select("id").single();
    if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 400 });
    meetingId = mt.id;
  }
  const { data: row, error } = await sb.from("logged_communications").insert({
    engagement_id: eng.id, company_id: eng.company_id, contact_id: contactId, kind: "meeting", outlook_id: it.id,
    subject: it.subject, from_name: it.from?.name ?? null, from_email: it.from?.email ?? null, to_text: peopleText(it.to) || null,
    occurred_at: it.at, preview: it.preview.slice(0, 500), web_link: it.webLink, meeting_id: meetingId, created_by: m.admin.user.id,
  }).select("id").single();
  if (error) {
    if (meetingId) await sb.from("engagement_meetings").delete().eq("id", meetingId);
    return NextResponse.json({ ok: false, error: error.message }, { status: 400 });
  }
  return NextResponse.json({ ok: true, id: row.id, engagementName: eng.name, meetingId, warnings });
}

/** DELETE ?id= → removes it from the engagement (and the Meeting record it created). Files already saved stay in Files. */
export async function DELETE(req: NextRequest) {
  const admin = await requireAdmin();
  if (!admin) return NextResponse.json({ ok: false, error: "Not signed in." }, { status: 401 });
  const id = req.nextUrl.searchParams.get("id");
  if (!id) return NextResponse.json({ ok: false, error: "Missing id." }, { status: 400 });
  const { data: row } = await admin.sb.from("logged_communications").select("id, meeting_id").eq("id", id).maybeSingle();
  if (!row) return NextResponse.json({ ok: true });
  const { error } = await admin.sb.from("logged_communications").delete().eq("id", id);
  if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 400 });
  if (row.meeting_id) await admin.sb.from("engagement_meetings").delete().eq("id", row.meeting_id);
  return NextResponse.json({ ok: true });
}
