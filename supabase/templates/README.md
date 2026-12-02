# Selah Auth Email Templates

Branded versions of every Supabase sign-in email. The easy way to install them: `SUPABASE_ACCESS_TOKEN=sbp_... node scripts/upload-email-templates.mjs` (fills in the portal address and website from Company Profile and uploads all six).

| Template file | Supabase name | Subject line | Button goes to |
|---|---|---|---|
| magic-link | Magic link | Your Selah Portal sign-in link | `/auth/confirm?…&type=email` |
| confirm-signup | Confirm sign up | Confirm your Selah Portal account | `/auth/confirm?…&type=email` |
| invite | Invite user | You’re invited to the Selah Portal | `/auth/confirm?…&type=invite` |
| reset-password | Reset password | Reset your Selah Portal password | `/auth/confirm?…&type=recovery` (then "Choose A New Password") |
| change-email | Change email address | Confirm your new email address | Supabase's own link (unchanged) |
| reauthentication | Reauthentication | Your Selah Portal verification code | code only |

## Why the links changed (Dec 2026)
Links used to be `{{ .ConfirmationURL }}`, which only finished signing in when opened in the **same browser** that asked for it (a link requested in Edge but opened in Safari, or in the installed iPhone app, failed and showed "expired"). The new links go to the portal's `/auth/confirm` page, which checks the link on the server, so it works in **any browser or device**. The first four emails also show the one-time code, which can be typed on the sign-in screen instead.

Old emails still work: `/auth/callback` keeps handling Supabase's own links.

## Installing by hand (only if not using the script)
For each file: Supabase Dashboard → **Authentication → Emails → Templates** → pick the template (names above) → paste the subject, then switch the message body to **Source** and paste the whole file. Before pasting, replace:
- `%%PORTAL_URL%%` → the portal address, e.g. `https://portal.selahimpact.com`
- `%%WEBSITE%%` → the website, e.g. `https://selahimpact.com`
- `%%DOMAIN%%` → `selahimpact.com`

Leave everything in `{{ … }}` exactly as is. `{{ .SiteURL }}` comes from **Authentication → URL Configuration → Site URL**, which must be the portal address.

Variables used: `{{ .SiteURL }}`, `{{ .TokenHash }}`, `{{ .Token }}`, `{{ .ConfirmationURL }}` (change-email only), `{{ .Email }}`, `{{ .NewEmail }}`. Colors match `src/theme` (Selah navy, gold); emails can't read app tokens, so they're written inline here.
