# Selah iPad App — Mockups (Waiting For Approval)

Design canvas: https://claude.ai/artifact/Fwkw3CibDZN2mPHXKaKb7b

Tablet-first design for iPad Pro 11": landscape (1210 × 834) is the main layout; portrait (834 × 1194) restacks the same pieces. Sample data only; every name and company is made up.

| Screen | File | What It Shows |
|---|---|---|
| Home · Today | Main.dc.html | Today River timeline, money rings, Needs You list, pipeline constellation, flip Savings tile, Ink Notes |
| Companies | Companies.dc.html | Filterable list with a split-view preview: health ring, stage bar, "Connected To" grid |
| Contacts | Contacts.dc.html | People wall with "warmth" rings, split-view preview |
| Company Details | Company.dc.html | Health ring, KPI tiles, "How It All Connects" hub map, spend donut, story timeline |
| Contact Details | Contact.dc.html | Same layout as Company Details, tuned for a person |
| Engagements | Engagements.dc.html | Stage pipeline filter, engagement cards with service rings and report lock state |
| Engagement Workspace | Engagement.dc.html | Collect → Findings → Release Report, with the payment-based Release Gate |
| Research Bench | Research.dc.html | Apple Pencil markup on a bill, lasso to make a Finding, market comparison |
| Finding Detail | Finding.dc.html | The math, the proof pages, who can see it, priority, client decision |
| Report Builder | Report.dc.html | Section list with locks, live page preview, "Show As Client" switch, ready check |
| What The Client Sees | ClientView.dc.html | Client portal view: open sections, locked sections, payment plan, Pay Now |
| Money & Payment Plans | Money.dc.html | Invoices with payment dots; each payment shows which report sections it unlocks |
| Quick Capture | Capture.dc.html | Write with Pencil; the app reads it and suggests links (contact, company, due date) |
| Meeting Mode | Meeting.dc.html | Walk findings with a client, record Yes / Thinking / Not Now live, private notes |
| Home · Upright | HomePortrait.dc.html | Home restacked for portrait (834 × 1194) |
| Research · Upright | ResearchPortrait.dc.html | Research restacked for portrait: full-height bill, tools below |

`*.dc.html` files are design-canvas artboards (built from `<x-dc>` templates), not app code.
The Release Gate needs new database fields before it can be built for real.

## Built In The App

- **Phase 1 (merged):** the iPad Studio frame: side rail, 44px touch targets, picked automatically on a tablet.
- **Phase 2:** Home (Today River, Money rings, Needs You, stage constellation, flip Savings tile) as its own iPad page; Companies, Contacts and Engagements as card lists with a preview pane from 1000px wide; "How It All Connects" and "Story So Far" tiles on Company and Contact; the progress band on Engagement. Shared pieces live in `src/components/studio/`; `useStudio()` (`src/lib/useStudio.ts`) turns them on only in the iPad Studio layout, so other layouts are unchanged.
- **Phase 3 (first part):** the Release Gate card on an engagement's Findings tab (When Paid / By Payment / Right Away, which invoice, how many payments, which payment opens each finding, Release Now / Lock Again, and a "What The Client Sees" list); the client's Savings page shows locked findings by category only plus "Your Payment Plan"; and a new Money page (all layouts) with payment dots and what each payment unlocks. Database side: `supabase/migrations/20261211_release_gate.sql`. The Release Gate card stays hidden until that migration is applied.
- **Phase 3 (second part):** Finding Detail (`/engagements/[id]/findings/[fid]`: the numbers, confidence, the math from the saved calculation or comparison, proof files, who can see it and which payment opens it, priority, client decision, private notes) and the Report Builder (`/engagements/[id]/report`: sections built from the findings, move and hide, page preview, Show As Client, Ready Check, Release Plan, Publish To Client). Database side: `supabase/migrations/20261212_finding_detail_report.sql`.
- **Phase 4 (first part):** Quick Capture and Ink Notes. The Ink button on the iPad rail (also "Quick Capture" in Search and in Home's New menu) opens a sheet: write with Apple Pencil (iPadOS Scribble turns it into text as you write), add a drawing if you like (pen, highlighter, eraser; a resting palm never draws), and the note links itself to the contact, company, open engagement, due date and $ amount it mentions (tap a link to turn it off, or Change to pick by hand). Saved as a Task, it also becomes a task on that engagement. The latest notes show on the iPad Home in the Ink Notes tile. Internal only. Database side: `supabase/migrations/20261213_ink_notes.sql`; the tile stays hidden until it is applied.
- **Phase 4 (second part):** Meeting Mode and Research Bench.
  - **Meeting Mode** (engagement page → Meeting Mode): agenda, one finding at a time as the client sees it (Today/After, proof, savings), and three answers (They Said Yes / Thinking About It / Not Now) that save to the finding right away. Swipe or ‹ › to move. My Notes (Pencil) and the agenda hide with Hide My Notes when sharing the screen. End & Recap saves the answers and notes as an Ink Note on the engagement. No database change.
  - **Research Bench** (iPad rail → Research, or engagement page → Research Bench): bills uploaded to open engagements (PDFs and photos) on the left; the bill on paper in the middle, read on the iPad itself (nothing goes to an outside service). Pen, highlighter, lasso, eraser; fingers scroll, only the Pencil draws. Lasso a charge to pick up its words and $ amount, then Make Finding (saved hidden from the client, with the bill as proof). Bill Checklist per kind of bill (from the expense-audit research) and Possible Savings from that bill. The compare-to-market chart waits for market data. Database side: `supabase/migrations/20261214_research_bench.sql` (Pencil marks + checklist); until applied, everything works except saving marks and checks.
