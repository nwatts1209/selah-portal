# Payne Plumbing Operations — Standing Rules For Claude Code

Before designing or building ANY page or component, read `design/DESIGN.md` and open `design/reference-mockup.html`.

Every new page must:
1. Start as a clickable mockup with sample data. Wait for Nathan's approval before building it for real.
2. Use only theme tokens (`src/theme/`) and terms (`src/lib/terms.ts`). No hard-coded colors, sizes or app words.
3. Pass the "Non-Negotiables" checklist in DESIGN.md section 1. That includes Rearrange Tiles, Customizable Dashboards, resizable tiles, resizable table columns, Glow Rail headers, no horizontal scrolling, drag bars between panes, flip KPI tiles, Title Case, phone-ready layout, and dark + light mode.
4. Reuse the shared components (DataTable, Tiles, Dashboard, CardBuilder, etc.). Never write one-off versions of them.

When you finish a page, list which Non-Negotiables it uses and which don't apply.
Explain decisions to Nathan in plain language. He is not a developer. Keep it short.
