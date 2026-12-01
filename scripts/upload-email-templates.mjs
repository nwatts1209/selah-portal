/**
 * Uploads the branded sign-in email templates (supabase/templates/*.html) to Supabase Auth.
 * Fills %%PORTAL_URL%%, %%WEBSITE%%, %%DOMAIN%% from Settings → Company Profile (org_settings), so a domain change
 * only needs: update Company Profile, then re-run this script.
 *
 * Usage:  SUPABASE_ACCESS_TOKEN=sbp_... node scripts/upload-email-templates.mjs
 * (The token is a Supabase personal access token; never commit it.)
 */
import fs from "node:fs";
import path from "node:path";

const REF = "dzbofddodovefvknyvwj";
const token = process.env.SUPABASE_ACCESS_TOKEN;
if (!token) { console.error("Set SUPABASE_ACCESS_TOKEN"); process.exit(1); }
const api = (p, init = {}) => fetch(`https://api.supabase.com/v1/projects/${REF}${p}`, { ...init, headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json", ...(init.headers || {}) } });

// Company variables (same fallbacks as src/lib/company.ts)
const q = await api("/database/query", { method: "POST", body: JSON.stringify({ query: "select website, portal_url from public.org_settings where id = 1" }) });
const row = q.ok ? (await q.json())[0] ?? {} : {};
const withScheme = (u) => (/^https?:\/\//i.test(u) ? u : `https://${u}`).replace(/\/$/, "");
const website = withScheme(row.website || "selahimpact.com");
const portal = withScheme(row.portal_url || "portal.selahimpact.com");
const domain = website.replace(/^https?:\/\//, "").replace(/^www\./, "").replace(/\/.*$/, "");

const T = { // file → [subject key, content key, subject]
  "confirm-signup": ["mailer_subjects_confirmation", "mailer_templates_confirmation_content", "Confirm your Selah Portal account"],
  "invite": ["mailer_subjects_invite", "mailer_templates_invite_content", "You’re invited to the Selah Portal"],
  "magic-link": ["mailer_subjects_magic_link", "mailer_templates_magic_link_content", "Your Selah Portal sign-in link"],
  "reset-password": ["mailer_subjects_recovery", "mailer_templates_recovery_content", "Reset your Selah Portal password"],
  "change-email": ["mailer_subjects_email_change", "mailer_templates_email_change_content", "Confirm your new email address"],
  "reauthentication": ["mailer_subjects_reauthentication", "mailer_templates_reauthentication_content", "Your Selah Portal verification code"],
};
const body = {};
for (const [file, [sk, ck, subject]] of Object.entries(T)) {
  const html = fs.readFileSync(path.join("supabase/templates", `${file}.html`), "utf8")
    .replaceAll("%%PORTAL_URL%%", portal).replaceAll("%%WEBSITE%%", website).replaceAll("%%DOMAIN%%", domain);
  if (html.includes("%%")) throw new Error(`Unfilled placeholder in ${file}`);
  body[sk] = subject; body[ck] = html;
}
const r = await api("/config/auth", { method: "PATCH", body: JSON.stringify(body) });
console.log(r.ok ? `Uploaded ${Object.keys(T).length} templates (portal ${portal}, website ${website})` : `Failed: ${r.status} ${(await r.text()).slice(0, 300)}`);
