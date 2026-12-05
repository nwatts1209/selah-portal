# Selah Portal — Standing Rules For Claude Code

Selah Consulting (selahimpact.com) is a diagnostic business consulting firm: operational efficiency audits, process consulting, and vendor/bill cost audits for small businesses. Vendor-neutral, no referral fees. Tagline: "Turn insight into action."

This repo is the Selah business portal: one web app with an **Admin side** (Nathan running the business: CRM, engagements, proposals, invoices) and a **Client side** (what clients log into — simpler, friendlier, same theme). The client side never shows internal data (margin, hours, costs, internal notes, research).

Stack: Next.js (App Router) + TypeScript + Tailwind, Supabase (auth, Postgres, storage), Stripe (later), Vercel. Owner/admin login: nathan@selahimpact.com.

Before designing or building ANY page or component, read `design/DESIGN.md`, skim `design/research/` (consulting client portals; how expense-audit firms run each service — Nathan wants both considered), and open `design/reference-mockup.html` (the layout and behavior reference; colors come from DESIGN.md, not from that file).

Every new page must:
1. Start as a clickable mockup with sample data (in `design/mockups/`). Wait for Nathan's approval before building it for real.
2. Use only theme tokens (`src/theme/`), terms (`src/lib/terms.ts`) and company variables (`src/lib/company.ts`: `company().website`, `.domain`, `.email`, `.systemEmail`, `appUrl()`, `verifyUrl()`). No hard-coded colors, sizes, app words, domains, URLs or company emails. If a page needs a new company-wide value, add it to Company Profile + `company.ts` first.
3. Pass the "Non-Negotiables" checklist in DESIGN.md section 1. That includes Rearrange Tiles, Customizable Dashboards, resizable tiles, resizable table columns, Glow Rail headers, no horizontal scrolling, drag bars between panes, flip KPI tiles, tap-for-details on any tile or card with a list behind it (shared Details panel, rule 9b), Title Case, phone-ready layout, and dark + light mode.
4. Reuse the shared components (DataTable, Tiles, Dashboard, CardBuilder, KpiTile/KpiGroup, DetailsPanel, etc.). Never write one-off versions of them.

Data rules:
- When a screen needs a new field, add it to the database (a Supabase migration in `supabase/migrations/`) and the screen together.
- Every table has row-level security. Client users only ever see their own company's client-safe data.
- Company data is tagged by when it is collected: **Intake** (standard company info at onboarding) or **Discovery** (software, vendors, contracts, costs — gathered during an engagement).

When you finish a page, list which Non-Negotiables it uses and which don't apply.
Explain decisions to Nathan in plain language. He is not a developer. Keep it short.
