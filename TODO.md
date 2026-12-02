# Selah Portal — To Do

## Waiting On Nathan (Claude reminds him; remove items as they're done)
- [ ] **Review Document Studio** (invoices, proposals, contracts, change orders) and send feedback.
- [ ] **Confirm delete rule:** a contract marked "Signed" by hand counts as fully signed (top protection level) — OK?
- [ ] **When you buy selahconsult.com:** tell Claude to start the domain-change checklist (email, website, portal address, sign-in settings).
- [ ] **Turn on "Sign In With Microsoft"** (about 15 minutes; steps below). Until then the button just says it isn't turned on yet.

### Sign In With Microsoft — Steps For Nathan
Who can use it: you, and any client whose company uses Microsoft 365 / Outlook for work. It only signs people in to an account that **already exists** (made by Invite To Portal or an emailed code). It can never create an account or make anyone an admin. Personal Outlook.com / Hotmail accounts are not allowed.

**Before you start (Claude does this):** apply `supabase/migrations/20261208_microsoft_signin_guard.sql`. Do not turn the provider on before that.

**Part 1 — Microsoft Entra admin center** (sign in as the Selah Microsoft 365 admin)
1. Go to **entra.microsoft.com** → **Identity** → **Applications** → **App registrations** → **+ New registration**.
2. Name: `Selah Portal Sign-In`. (Use a new app, not the Outlook Contacts one, so sign-in only ever asks for name + email.)
3. Supported account types: **Accounts in any organizational directory (Any Microsoft Entra ID tenant — Multitenant)**. Not the option that adds personal Microsoft accounts.
4. Redirect URI: platform **Web**, address `https://dzbofddodovefvknyvwj.supabase.co/auth/v1/callback`. Click **Register**.
5. On the app's **Overview** page, copy the **Application (client) ID**.
6. **Certificates & secrets** → **+ New client secret** → description `Supabase`, expires **24 months** → **Add**. Copy the **Value** right away (not the "Secret ID"). Put a calendar reminder to renew it a month before it expires.
7. **Token configuration** → **+ Add optional claim** → token type **ID** → tick **email** and **xms_edov** → **Add** (if asked, tick "Turn on the Microsoft Graph email permission" and save). Repeat **+ Add optional claim** → token type **Access** → tick **xms_edov** → **Add**.
   - If **xms_edov** isn't in the list: open **Manifest**, find `"optionalClaims"`, and make the `idToken` list contain `{"name":"email","essential":false}` and `{"name":"xms_edov","essential":false}`, and the `accessToken` list contain `{"name":"xms_edov","essential":false}`. Save.
   - This claim is the important safety switch: it is Microsoft saying "this company really owns this email's domain". Without it, the portal refuses to link Microsoft to anyone.
8. **API permissions**: leave the default **Microsoft Graph → User.Read**. Nothing else is needed.

**Part 2 — Supabase dashboard** (supabase.com → project Selah Portal)
1. **Authentication** → **Sign In / Providers** → **Azure** → turn it **on**.
2. **Application (client) ID**: paste from step 5. **Secret Value**: paste from step 6.
3. **Azure Tenant URL**: `https://login.microsoftonline.com/organizations` (work accounts only).
4. **Save**.
5. **Authentication** → **URL Configuration**: make sure **Site URL** is the portal address and **Redirect URLs** includes the portal address followed by `/**` (so `…/auth/callback?next=…` is allowed).

**Then test:** sign out, click **Sign In With Microsoft**, use your selahimpact.com account. The first time, it links to your existing account. Settings → My Account → Sign-In & Security should then show **Microsoft: Linked**.

**Good to know:** some client companies block their staff from approving new apps. Those people will see "Need admin approval" from Microsoft; their IT person approves it once (or they keep using email/password). Microsoft may show "unverified" next to the app name until Selah completes Microsoft publisher verification (needs a Microsoft Partner Network ID) — optional.

### Sign-In Settings To Check In Supabase (Claude can set these with the Management API)
- Password minimum length **12**; **leaked-password protection on** (Authentication → Policies / Passwords → "Prevent use of leaked passwords"; needs the Pro plan).
- **Manual linking on** (Authentication → Sign In / Providers → "Allow manual linking") so the **Link** button in Sign-In & Security works. Without it, people link Microsoft by signing in with it once.
- **Secure password change on** (asks for an emailed code if the session is more than a day old).
- Sessions: **Time-box** and **Inactivity timeout** both **off (0)** so people stay signed in; refresh-token rotation on. (Checked Dec 2, 2026: already this way.)
- Email OTP length can stay 8 — the code box takes 6 to 8 digits.

## Next Up

### Outlook Contacts Two-Way Sync — BUILT Nov 30, 2026 (waiting on Nathan's first Connect)
Built: Settings → Outlook Contacts card; /api/microsoft/* routes; src/lib/microsoft.ts. Not yet: background schedule while the app is closed (needs a server key), review queue screen (review items show in Recent Activity).

Sync contacts between Nathan's Microsoft 365 / Outlook account and the CRM.

- **Connection:** Microsoft Graph API. Nathan signs in once from Settings and approves contact access (`Contacts.ReadWrite`, `offline_access`). Needs an app registration in Microsoft Entra ID (Azure) — walk Nathan through it with direct links.
- **Scope:** sync a dedicated **"Selah CRM"** contacts folder in Outlook, not all personal contacts.
- **Outlook → CRM:** scheduled job every few minutes using Graph delta queries (new, changed, deleted). Optionally Graph change notifications (webhooks) for near-instant updates.
- **CRM → Outlook:** push on save (create/update) from the contact form.
- **Matching:** by email address first, then name + company. Outlook "Company" maps to a CRM company (auto-link on exact/alias match, otherwise flag for review).
- **CRM-only fields stay in the CRM:** roles, Reports To, portal access, internal notes.
- **Conflicts:** latest edit wins; keep a sync log table (what changed, when, which side).
- **Deletes:** deleting in Outlook marks the CRM contact "Former" (keeps history); deleting in the CRM removes it from the Outlook folder.
- **Database:** `integrations` (encrypted tokens per user), `contact_sync_links` (contact_id ↔ Outlook id, etag, last synced), `sync_log`.
- **UI:** Settings → Integrations → Microsoft 365 (Connect, last sync time, Sync Now, review queue for unmatched companies).

## Later
- Engagements (pipeline, phases, tasks, findings, documents)
- Proposals & invoices (Stripe)
- Client portal
- Admin Home dashboard
- SmartSuite import
- Pull exact migration SQL into `supabase/migrations/`
