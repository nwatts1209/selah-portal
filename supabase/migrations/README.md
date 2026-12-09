# Database Migrations

Migrations are applied to the Supabase project "Selah Portal" and recorded in its
migration history (`supabase_migrations.schema_migrations`):

| Version | Name | What It Does |
|---|---|---|
| 20261129211800 | create_test_items | Starter test table (dropped by the next migration) |
| 20261129223254 | crm_core_schema | Profiles, companies, locations, domains, contacts, roles, bills & services, research notes, folders, files, pick lists, user layouts, RLS, storage bucket |
| 20261129223543 | crm_seed_lists_and_examples | Contact roles, pick lists, and example companies/contacts (flagged `is_example = true`) |
| 20261129225112 | harden_functions | Locks down security-definer functions |

To pull the exact SQL into this folder: `supabase db pull` (needs the database password),
or copy it from the Supabase dashboard → Database → Migrations.
New migrations should be added here as `<version>_<name>.sql` when they are applied.

Later migrations:

| Version | Name | What It Does |
|---|---|---|
| (applied) | more_pick_lists | Industry, domain-use and billing-frequency pick lists |
| (applied) | primary_location_and_formatting | Renames is_headquarters to is_primary, one primary per company, reformats saved phone numbers |
| (applied) | engagements_core | Engagement types, discovery questions, services catalog, engagements, answers, findings, tasks, meetings; files gain engagement_id, meeting_id, file_role |
| (applied) | engagements_seed | Discovery questions per type, services catalog, example engagements, findings, tasks, meetings |
| (applied) | docs_schema / docs_seed_library / docs_touch_search_path | Document Studio tables, numbering, save_document(), clause library, pick lists (SQL saved in this folder) |
| (applied) | tagline_action | Tagline changed to "Turn insight into action." |
| 20261130052522 | services_portfolio | Services become a full portfolio: kind, summary, best for, outcomes, pricing model + range, timeline, phases, deliverables, not included, client responsibilities, add-ons, client visibility; engagements gain service_id; existing services filled with real content (SQL saved in this folder) |
| (applied) | services_default_rate_sync | Trigger keeps services.default_rate equal to price_min (null for contingency) (SQL appended to services_portfolio.sql) |
| (applied) | engagement_stage_history | When each engagement entered each stage (Engagement Tracker dates); trigger logs changes |
| (applied) | outlook_contacts_sync | Microsoft 365 connection (encrypted tokens), contact ↔ Outlook links, pending deletes, sync log |
| (applied) | contacts_full_name | Contacts get an automatic Full Name (first + last); lists sort by first name |
| (applied) | outlook_sync_automation | Sync lock, Outlook change subscription, 10-minute timer (pg_cron), instant sync when a contact is saved (pg_net) |
| (applied) | app_terms | Renames of the app's words, edited in Settings → App Terms |
| (applied) | logged_communications | Outlook emails and calendar meetings logged to an engagement (kept copy, link to the Meeting it created); admin-only (SQL saved in this folder) |
| (applied) | contacts_sync_stamp | Fixes a sync loop: sync time and edit time now use the same database clock |
| 20261201135212 | multi_email_accounts | Many Microsoft email accounts per user: unique per (provider, user, email); `contacts_sync` (one per user, existing account backfilled) picks the contact-sync account; `comms_enabled` (pause), `authority` (tenant / consumers; null = portal tenant), `display_name`, `color`; `set_contacts_account()` moves the contacts flag (SQL saved in this folder) |
| (applied) | delete_protection | Delete protections: append-only `deletion_log` (admin read/add only, no edits or removals), `delete_document_logged()` (log + delete in one step), company soft delete (`companies.deleted_at`, `deleted_by`, `set_company_deleted()`), and foreign keys to companies changed to refuse hard deletes so child records are never removed (SQL saved in this folder) |
| (applied) | company_variables | Portal address + system email on Company Profile; code reads company variables from src/lib/company.ts |
| (applied) | client_portal | Client Portal foundation: `client_contact_id()` / `client_company_id()` (signed-in person whose email matches a contact with Portal Access), Question Library columns on `discovery_questions` (unit, saves_to, min_value, archived), `service_questions` (starting sets per service, seeded from engagement types), `engagement_questions` (one client's question copies + answers), `engagements.client_now/client_next`, `findings.client_decision`, `file_requests`, `portal_messages`, new notification kinds, `Client Upload` file role. Clients have no table access: they read via `client_portal()` and write via `client_answer`, `client_approve_finding`, `client_send_message`, `client_mark_read`, `client_add_file`. Storage: clients upload to `<company>/client/` and read only files shared with them (SQL saved in this folder) |
| (applied) | client_portal_org | `client_org_info()`: the business's public details (name, website, email, phone, consultant name/title) for signed-in clients only (SQL saved in this folder) |
| (applied) | portal_alert_prefs | Client portal alerts follow the Notifications on/off switches and "Also email me" (triggers on `notifications` for `portal_*` kinds only) (SQL saved in this folder) |
| (applied) | engagement_flow | `engagement_services` (an engagement can cover several services; backfilled from `engagements.service_id`), `org_settings.process_steps` (Your Process SOP; null = built-in default), `engagement_checklist` (done/skipped Next Step items per engagement); admin-only (SQL saved in this folder) |
| (applied) | service_starting_files | `services.starting_files` ("Files To Request" per service; merged into file requests by the Start Engagement guide) (SQL saved in this folder) |
| (applied) | microsoft_signin_guard | Sign In With Microsoft safety: Microsoft can never create an account (trigger on `auth.users`), and a Microsoft identity links to an existing account only when Microsoft confirms the email (`xms_edov`, trigger on `auth.identities`) (SQL saved in this folder) |
| (applied) | engagement_v2 | Engagement page v2: `audience` (Who Answers) on library + engagement questions; calculations get `label`, `notes_raw`, `notes_list`; findings link to `calculation_id` / `comparison_id`; `calc_comparisons` (2–4 same-calculator options, base, recommended, sent, client choice); client RPCs `client_comparisons()` and `client_choose_option()`; notification kind `portal_choice` (SQL saved in this folder) |
| **PENDING (not applied)** | 20261212_crm_actions_and_pins | Forge CRM pages: `crm_action_states` (Next Best Action "Not Now" / "Done", admin-only) and `files.pinned` (Pinned Files). Until applied, snoozes last for the browser session and Pinned Files shows auto-picked key files |
