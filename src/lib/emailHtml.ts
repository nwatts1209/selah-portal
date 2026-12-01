/** Branded, email-client-safe HTML (tables + inline styles). Used for documents, signing links, codes and lead alerts. */
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
export const textToHtml = (s: string) => esc(s.trim()).split(/\n{2,}/).map((p) => `<p style="margin:0 0 14px;line-height:1.6">${p.replace(/\n/g, "<br>")}</p>`).join("");

export function emailHtml({ heading, body, button, card, fine, appUrl }: {
  heading?: string; body: string; button?: { label: string; url: string }; card?: string; fine?: string; appUrl: string;
}) {
  return `<!doctype html><html><body style="margin:0;padding:0;background:#F4F4F4">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F4F4F4;padding:24px 12px"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#FFFFFF;border-radius:12px;overflow:hidden;font-family:Inter,'Segoe UI',Arial,sans-serif;color:#1F2433;font-size:15px">
<tr><td style="height:6px;background:#111A2E;font-size:0;line-height:0">&nbsp;</td></tr>
<tr><td style="padding:22px 28px 6px"><table role="presentation" cellpadding="0" cellspacing="0"><tr>
<td style="padding-right:10px"><img src="${appUrl}/brand/lion-email.png" width="40" height="42" alt="Selah Consulting" style="display:block;border:0"></td>
<td><div style="font-family:Georgia,'Times New Roman',serif;letter-spacing:2px;color:#111A2E;font-weight:bold;font-size:16px">SELAH CONSULTING</div>
<div style="color:#8C6A2C;font-size:12px;font-weight:bold">Turn insight into action.</div></td></tr></table></td></tr>
<tr><td style="padding:14px 28px 8px">
${heading ? `<div style="font-size:18px;font-weight:bold;margin:0 0 14px;color:#111A2E">${esc(heading)}</div>` : ""}
${body}
${card ? `<div style="border:1px solid #E4E2DC;background:#F7F6F2;border-radius:10px;padding:12px 14px;margin:4px 0 16px;font-size:14px;line-height:1.6">${card}</div>` : ""}
${button ? `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:6px 0 18px"><tr><td style="background:#C5A059;border-radius:10px"><a href="${esc(button.url)}" style="display:inline-block;padding:13px 26px;color:#111A2E;font-weight:bold;text-decoration:none;font-size:15px">${esc(button.label)}</a></td></tr></table>` : ""}
</td></tr>
${fine ? `<tr><td style="padding:0 28px 22px"><div style="border-top:1px solid #EEEEEE;padding-top:12px;font-size:12px;line-height:1.5;color:#696E78">${fine}</div></td></tr>` : ""}
</table></td></tr></table></body></html>`;
}
