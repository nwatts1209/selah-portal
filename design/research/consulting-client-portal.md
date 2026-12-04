# Research: Consulting Client Portals (reference for every portal decision)

Nathan asked that this be remembered and considered as the portal grows (Dec 4, 2026).
Source: ScienceSoft, "Consulting Client Portal" (https://www.scnsoft.com/web-portals/customer/consulting-client-portal). Vendor marketing copy, so treat it as a checklist of ideas, not proof.

## What a good consulting portal does (their list, mapped to Selah)

| Their idea | Selah today | Worth adding |
|---|---|---|
| One place per client for proposals, documents, invoices, updates | Client Portal (Home, Documents, Invoices, Files, Messages) | — |
| Versioned document vault; internal-only notes; only approved versions reach the client | Files with "Shared With Client"; documents snapshot on send | Version history on files; "approved for client" step on deliverables |
| E-signatures for SoWs, change orders, deliverable acceptance; sealed PDF + audit trail + file hash | Built (e-sign, certificate, verify page, hash) | **Deliverable acceptance** sign-off (final report "Accepted") |
| Shared milestone timeline (client-safe, no internal backlog) | Engagement tracker + "What The Client Sees" | — |
| Meeting notes → action items + decision log with owners/dates | Meetings & transcripts, tasks | **Decision log** per engagement; auto action items from notes |
| Status buckets: new / in review / approved / blocked | Next Step card, stages | "Blocked / waiting on client" flag on engagements |
| Threads attached to a document, task or stage; Q&A queue with response targets | Portal Messages (per company/engagement) | Comment threads on a document/finding; **response-time target** alerts |
| Structured change requests (scope, estimate, approval) | Change orders (documents) | Client-initiated "Request A Change" in the portal |
| Rate cards / retainer balance visible to client | — | Retainer/balance card on client Invoices (if retainers are used) |
| Billing view, online card/ACH payments, partial/paid status | Invoices view; Pay Now waits on Stripe | **Stripe** (card + ACH) |
| Onboarding checklist; client resource library / knowledge base | To-Do, starting questions, file requests | Client **onboarding checklist** + small help library ("What happens in an audit") |
| Notifications: real-time or daily/weekly digest; quiet hours; mute per project | Alerts + "also email me" | **Daily digest** option; quiet hours |
| Analytics: logins, file access, response times, approval cycle time, invoice-to-payment time | Dashboard tab (engagement) | Track **approval cycle time**, **client response time**, **invoice-to-payment days** as dashboard tiles |
| SSO + MFA, activity logs, client data isolation | Microsoft sign-in, client RLS, deletion log | Client activity log (who viewed/downloaded what) |
| Per-client branding, configurable home, responsive, accessible | Responsive, light/dark | — |

## Useful AI ideas (optional, later)
- Pull dates, amounts and vendors out of uploaded bills/contracts into fields (feeds calculators and renewal reminders).
- Nudges on stalled approvals / unanswered questions, with the reason shown.
- Check for sensitive data (bank details, internal rates) before something is shared with a client.

## Their advice
- Decide document structure and approval rules first, then add features that remove manual steps.
- Measure: approval cycle time, first-response time, client adoption, invoice-to-payment time.

## Gaps (Selah already goes beyond the article)
Nothing in the article covers diagnostic audits, savings tracking, calculators/comparisons or vendor-bill verification — those stay Selah's differentiators.
