# Selah Theme — Design System & Must-Haves

This file is the single source of truth for how every page in this app looks and behaves.
The layout and behavior reference is `design/reference-mockup.html` (the approved Dashboards & Report Builder mockup, originally built for another project); open it in a browser.
**Match its layout, components and behavior exactly, but use the Selah colors and fonts below, not the blue palette in that file.** If a new style is needed, add it as a token in the theme file first, then use it.

---

## 1. Non-Negotiables — Check Every New Page Against This List

| # | Must-Have | Applies To |
|---|---|---|
| 1 | **Mockup first.** Show a clickable mockup with sample data and wait for approval before building real pages. | Every new page/feature |
| 2 | **Everything comes from the theme file and the terms file.** No hard-coded colors, sizes, radii, shadows or app words. | All code |
| 3 | **Rearrange Tiles.** Any page with cards/tiles (details pages, dashboards, home) gets Rearrange / Reset / Cancel / Save: drag to move, resize width and height, resize small tiles inside a main tile, hide/show tiles. Saved per user. | Details pages, dashboards, any tile page |
| 4 | **Customizable Dashboards.** Dashboard-style pages use the shared Dashboard + Card Builder system (section 8), not one-off hard-coded cards. | Admin Home, Financials, Pipeline, any overview page |
| 5 | **Resizable table columns.** Every table and every card with columns: drag a header edge to resize, double-click to reset, "Reset Columns" option, widths saved per user. | Every table |
| 6 | **Glow Rail table headers** (section 6). Never plain headers. | Every table |
| 7 | **No horizontal scrolling anywhere.** Everything is fluid, fills the full screen width, and shrinks cleanly. | Every page |
| 8 | **Drag bar between side-by-side panes** (form + preview, list + details, folders + files). Panes become tabs on phones. | Split layouts |
| 9 | **Compact KPI tiles that flip** to show their description on the back. | Metric tiles |
| 10 | **Title Case** for every heading, label, button, tab and column header. | All UI text |
| 11 | **Text never breaks mid-word.** Overflow is cut off with "…" and shows in full in a hover helper. | All UI text |
| 12 | **Documents/PDFs on white paper**, fit-to-width, with zoom, in both dark and light mode. | Document previews, proposals, invoices, deliverables |
| 13 | **Every form input labeled.** Repeated values are pick lists from data, notes are rich text, and company/contact/engagement pickers are searchable by name, domain, city **and aliases** (DBA names, former names). | Forms |
| 14 | **Client screens are simple:** big buttons, few choices, only required fields, friendly wording. Admin screens can be fuller. | Client portal pages |
| 15 | **Dark + light mode.** Default follows the system; manual toggle; both look designed. | Every page |
| 16 | **Phone-ready:** cards stack, tables become labeled cards under ~620px, safe areas respected, nothing tiny. Client Home must work great at 390px. | Every page |
| 17 | New app-wide settings live on the **Settings** page (bottom of the menu; opens directly, no sub-menu). | Settings |
| 18 | **Client portal never shows internal data** (margin, hours, costs, internal notes, research, contact roles marked internal). | Client portal |

---

## 2. Tokens (`src/theme/tokens.css` — CSS variables on `:root`)

```css
:root {                      /* DARK (default) */
  --sl-bg: #060A13;          --sl-panel: #0D1424;
  --sl-surface: rgba(13,20,36,.94);   --sl-surface-2: rgba(22,32,54,.90);
  --sl-line: rgba(150,180,255,.17);   --sl-line-strong: rgba(150,180,255,.32);
  --sl-text: #F4F7FF;        --sl-muted: #A9B6D0;   --sl-faint: #8E9BB8;
  --sl-yellow: #FFC400;      /* main actions, active nav (filled), key numbers */
  --sl-yellow-ink: #FFC400;  /* yellow used as TEXT (darker in light mode) */
  --sl-on-yellow: #060A13;   /* text on a yellow fill */
  --sl-lime: #C6FF3D;        /* done / success only */
  --sl-blue: #2F7BFF;        --sl-blue-soft: #7FB0FF;   /* info */
  --sl-red: #FF5F4A;         /* overdue / problem */
  --sl-glow: 0 0 0 1px rgba(255,196,0,.45), 0 0 18px rgba(255,196,0,.28);
  --sl-shadow: 0 10px 30px rgba(0,0,0,.35);
  --sl-rail-a: #141E34;      --sl-rail-b: #0D1424;   /* table header band */
  --sl-topo: rgba(150,180,255,.07);                  /* contour line color */
  --sl-radius: 16px;         --sl-radius-sm: 10px;
  --sl-gap: 14px;
  --sl-font: Inter, "Segoe UI", system-ui, sans-serif;
  --sl-font-display: Oswald, "Arial Narrow", sans-serif;
  --sl-font-mono: "JetBrains Mono", ui-monospace, monospace;
}
:root[data-theme="light"] {
  --sl-bg: #EEF1F7;  --sl-panel: #FFFFFF;  --sl-surface: rgba(255,255,255,.94);  --sl-surface-2: #F3F5FA;
  --sl-line: rgba(20,40,90,.14);  --sl-line-strong: rgba(20,40,90,.28);
  --sl-text: #0B1222;  --sl-muted: #44506A;  --sl-faint: #5B6782;
  --sl-yellow: #FFC400;  --sl-yellow-ink: #8A6400;  --sl-on-yellow: #060A13;
  --sl-lime: #3F7A00;  --sl-blue: #1F5FD6;  --sl-blue-soft: #1F5FD6;  --sl-red: #C8341F;
  --sl-glow: 0 0 0 1px rgba(200,150,0,.45), 0 0 14px rgba(255,196,0,.25);
  --sl-shadow: 0 8px 24px rgba(20,40,90,.10);
  --sl-rail-a: #E3E8F2;  --sl-rail-b: #D7DEEB;  --sl-topo: rgba(20,40,90,.06);
}
```
Page background: `--sl-bg` with faint topographic contour lines (`--sl-topo`), fixed.
Color roles: **Yellow** = main actions, active nav item (filled), key numbers. **Lime** = done/success only. **Blue** = info. **Red** = overdue/problem. Never use lime or red as decoration.
Chart/series palette order: yellow, blue-soft, blue, lime, faint, red (red only when the series means "bad").

## 3. Typography
- **Oswald** for headings and big numbers. **Inter** for body. **JetBrains Mono** for dates, times, IDs, and small all-caps eyebrow labels (in yellow).
- Base 14px. Labels at least 12px. Page title 28px/600 Oswald, card title 15px/600 Oswald, KPI value `clamp(26px, 2.5vw, 34px)`/600 Oswald in the card's accent color with a faint glow.
- Title Case everywhere (all-caps short mono labels are OK).
- Text contrast is never low: secondary text is `--sl-muted`, never dimmer.

## 4. Layout
- **Shell:** collapsible left sidebar (dark panel, icon + label, active item = **filled yellow** with dark text and a soft glow, Settings pinned at the bottom). Under 900px it becomes a slide-out drawer with a sticky top bar.
- **Header:** page title + one-line subtitle on the left; theme toggle + user chip on the right.
- **Full width**, no max-width. Tight gaps (14px), no big empty spaces.
- **Card grid:** 12 columns. Card sizes: S ¼, M ⅓, L ½, W ⅔, XL full. Under 1180px, S/M go to ½ and L/W to full. Under 620px everything is full width except S, which sits 2 per row.

## 5. Components (shared, token-only — `src/components/ui/`)
- **Card:** surface panel, 1px line border, 16px radius, soft shadow. Header = glowing accent dot + title (ellipsis) + muted mono meta chip + ⋯ menu. The border tints toward the accent color on hover.
- **KpiTile:** compact. Front = title, big value, ▲/▼ % pill vs previous period, sparkline, optional goal bar. Tap flips to the back = description. No wide boxes, no ticker strips.
- **Buttons:** at least 40px tall, 10px radius. Primary = solid yellow with dark text + glow. The main call to action on a page gets a slow diagonal **shimmer** sweep (respect reduced motion). Secondary = outline/ghost.
- **Tabs:** pills; the active one gets a yellow border + glow.
- **Pill (status):** tinted background + colored text (lime done, red problem, yellow attention, blue info). **No colored left-edge bars on rows.**
- **Pipeline** ("Where Every ___ Stands"): glowing circles on a line, one per stage, with counts. Engagement stages: Lead → Proposal → Discovery → Audit → Recommendations → Implementation → Closed.
- **Inputs:** label above every field; fields visibly separated and wide enough for their contents; focus = yellow border + glow. Toggle switches fill yellow with a glow when on.
- **Drawer** (right side) for libraries/lists/record quick views; **Modal** for focused tasks; both full-screen on phones, over a blurred dark backdrop.
- **SplitPane** with a draggable bar (section 1 #8).
- **Toast:** bottom center, panel color, yellow border, lime check.
- **Swipe Cards:** for review/approval queues.
- **Glow is used sparingly:** primary buttons, active nav/tab, selected tile, focus ring, chart lines, KPI values, the one thing needing attention. Never on everything.

## 6. Tables — "Glow Rail" `DataTable` (one shared component, used everywhere)
- Real `<table>`, `table-layout: fixed`. Columns shrink together as the window narrows. Never scrolls sideways.
- **Header:** raised gradient band (`--sl-rail-a` → `--sl-rail-b`), a soft yellow glow line underneath, small icon per column, sort arrows. The sorted column gets a yellow glow underline.
- **Resizable columns:** a glowing grip on each header edge; drag to resize (the neighbouring column gives up the room); double-click resets; "Reset Columns" button; widths saved per user per table.
- First load: number/status columns keep their width; text columns give up room first.
- Cells cut off with "…" and show their full contents in a hover helper titled with the column name.
- Under ~620px, rows become labeled cards.

## 7. Rearrange Tiles — `Tiles` system (one shared component)
- `useTiles(pageKey, defaultLayout)` + `<TileTools/>` (Rearrange / Reset / Cancel / Save) + `<TileBoard>` with `<Tile id name>` children + `<TileGroup>` for small tiles inside a tile.
- Main grid: 24 columns, 4px rows, 16px gaps. Small-tile grid: 26px rows, 10px gaps.
- **Auto Height** by default (a tile hugs its content); dragging a tile's height turns it off for that tile; the ruler menu turns it back on.
- Edit mode: move main tiles with a floating pill; resize handles sit in the gaps. Editing adds nothing that takes up space, so what you see is what saves. Small tiles: grab anywhere to move, resize from the edges or corner.
- Ruler menu: Copy / Paste Size, Paste Width Only, Paste Height Only, Match All In This Group, Auto Height, Shrink Group To Fit Tiles, Stretch Tiles To Fill Group.
- Hide tiles; bring them back from a Hidden Tiles tray.
- Under 860px: tiles stack in saved order and editing is off.
- **Saved per user** in the database (`user_layouts`: user_id, key, json), with a local copy for an instant load.

## 8. Customizable Dashboards & Card Builder (shared system)
See `reference-mockup.html` for the exact behavior.
- Multiple dashboards per user, shown as tabs; **+ New Dashboard** (blank or from a template); visibility: Only Me / Admin / Everyone (internal team).
- Dashboard toolbar: date range, client/engagement filter, Edit Dashboard, **+ Add Card** (shimmer).
- Edit mode: drag cards to reorder, S/M/L/W/XL size chips, ⋯ menu (Edit, Duplicate, View Data + Export, Resize, Move, Copy To Another Dashboard, Reset Columns, Remove).
- **Report Library** drawer: "Build From Scratch" plus suggested templates grouped by Pipeline & Sales, Billing & Cash, Engagements & Delivery, Time & Utilization, Findings & Savings, Clients & Contacts; searchable; Add or Customize.
- **Card Builder** (split pane with a drag bar + live preview):
  - **Data Sources — multi-select.** Combine any sources (e.g., Invoices + Time Entries + Findings). Only measures and groupings shared by all selected sources are offered, plus "Source" as a grouping.
  - **How To Combine:** Add Together / Stack By Source / Side By Side.
  - Show As: Number, Bar, Sideways Bar, Line, Area, Donut, Table, Goal Tracker, Ranked List.
  - Measure + Calculation (Total, Average, Count, Highest, Lowest) + **Custom Formula** (e.g., `[Fee] - [Cost]`).
  - Group By, Sort, Show Top, Date Range (own or the dashboard's), Filters (field / is / is not / value, stackable).
  - Goal line, Compare To Previous Period, Show Values, Color, Size, Back-Of-Card Description (auto-written if blank), Tap Action.
- **Data model rule:** every money/time source (time entries, invoices + lines, expenses, findings $ impact) shares common fields — Client, Engagement, Service, Date, Amount, Billing Status — so any source can plug into any card.
- Card configs and layouts are saved per user in the database.

## 9. Charts
- Bars: rounded tops, accent gradient, soft glow. Stacked = one color segment per source.
- Lines: smooth, drop-shadow glow, gradient area fill. Previous period = dashed muted line. Goal = dashed yellow line with a label.
- Donut with a center total and a legend. Goal ring. Ranked list with thin glowing tracks.
- Values and labels in hover tooltips; nothing overlaps at small widths.

## 10. Code Structure Rules
- `src/theme/tokens.css` + `src/theme/theme.ts` — all styling values. A Theme Guide page in Settings shows every token and where it's used.
- `src/lib/terms.ts` — every app word (Standard, Singular, Plural, Possessive, Plural Possessive, In-Sentence, Short, Code Name, Meaning). Labels call `term('company').plural`. A Settings → App Terms page shows the list.
- Shared components only: `Page`, `Card`, `KpiTile`, `Tabs`, `Pill`, `Pipeline`, `DataTable`, `Tiles`, `Dashboard`, `CardBuilder`, `Drawer`, `Modal`, `SplitPane`, `SwipeCards`, `Toast`, `Picker`, `OrgChart`, `FileBrowser`.
- Interaction: 150–250ms transitions, subtle hover effects, visible yellow focus outlines, `prefers-reduced-motion` respected.
