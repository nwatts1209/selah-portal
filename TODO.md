# Selah Portal — To Do

## Waiting On Nathan (Claude reminds him; remove items as they're done)
- [ ] **Reconnect Outlook** (Settings → Integrations → ⋯ → Reconnect) and approve "read mail and calendar" — turns on Recent Communications + Attachments. Then try Payne Plumbing's Recent Communications and report what you see.
- [ ] **Add your other email accounts** (Settings → Integrations → + Add Account): payneplumbingco.net, watts-homes.com.
- [ ] **Re-paste the 6 sign-in email templates** (navy/gold + lion version) from the copy page into Supabase → Authentication → Emails.
- [ ] **Review Document Studio** (invoices, proposals, contracts, change orders) and send feedback.
- [ ] **Confirm delete rule:** a contract marked "Signed" by hand counts as fully signed (top protection level) — OK?
- [ ] **When you buy selahconsult.com:** tell Claude to start the domain-change checklist (email, website, portal address, sign-in settings).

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
