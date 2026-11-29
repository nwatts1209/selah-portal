# Payne Theme — Design System & Must-Haves

This file is the single source of truth for how every page in this app looks and behaves.
The visual reference is `design/reference-mockup.html` (the approved Dashboards & Report Builder mockup); open it in a browser.
**Match it exactly. Do not drift, do not invent a new look.** If a new style is needed, add it as a token in the theme file first, then use it.

---

## 1. Non-Negotiables — Check Every New Page Against This List

| # | Must-Have | Applies To |
|---|---|---|
| 1 | **Mockup first.** Show a clickable mockup with sample data and wait for approval before building real pages. | Every new page/feature |
| 2 | **Everything comes from the theme file and the terms file.** No hard-coded colors, sizes, radii, shadows or app words. | All code |
| 3 | **Rearrange Tiles.** Any page with cards/tiles (details pages, dashboards, home) gets Rearrange / Reset / Cancel / Save: drag to move, resize width and height, resize small tiles inside a main tile, hide/show tiles. Saved per user. | Details pages, dashboards, any tile page |
| 4 | **Customizable Dashboards.** Dashboard-style pages use the shared Dashboard + Card Builder system (section 8), not one-off hard-coded cards. | Home, Financials, HR Home, Hauling, any overview page |
| 5 | **Resizable table columns.** Every table and every card with columns: drag a header edge to resize, double-click to reset, "Reset Columns" option, widths saved per user. | Every table |
| 6 | **Glow Rail table headers** (section 6). Never plain headers. | Every table |
| 7 | **No horizontal scrolling anywhere.** Everything is fluid, fills the full screen width, and shrinks cleanly. | Every page |
| 8 | **Drag bar between side-by-side panes** (form + preview, list + details). Panes become tabs on phones. | Split layouts |
| 9 | **Compact KPI tiles that flip** to show their description on the back. | Metric tiles |
| 10 | **Title Case** for every heading, label, button, tab and column header. | All UI text |
| 11 | **Text never breaks mid-word.** Overflow is cut off with "…" and shows in full in a hover helper. | All UI text |
| 12 | **Documents/PDFs on white paper**, fit-to-width, with zoom, in both dark and light mode. | Document previews |
| 13 | **Every form input labeled.** Repeated values are pick lists from data, notes are rich text, and job/customer/location pickers are searchable by name, address, customer **and aliases** ("Joiner Rd" finds Magnolia Square). | Forms |
| 14 | **Crew screens are VERY simple:** big buttons, few choices, only required fields. Office screens can be fuller. | Crew-facing pages |
| 15 | **Dark + light mode.** Default follows the system; manual toggle; both look designed. | Every page |
| 16 | **Phone-ready:** cards stack, tables become labeled cards under ~620px, safe areas respected, nothing tiny. | Every page |
| 17 | New app-wide settings live on the **Settings** page (bottom of the menu; opens directly, no sub-menu). | Settings |

---

## 2. Tokens (`src/theme/tokens.css` — CSS variables on `:root`)

```css
:root {                      /* DARK (default) */
  --pp-bg: #070d1f;          --pp-panel: #0e1938;
  --pp-surface: rgba(18,30,64,.72);   --pp-surface-2: rgba(28,44,92,.55);
  --pp-line: rgba(120,160,255,.16);   --pp-line-strong: rgba(120,160,255,.32);
  --pp-text: #e9efff;        --pp-muted: #a3b3da;   --pp-faint: #7d8db6;
  --pp-electric: #4f8cff;    --pp-cyan: #22d3ee;    --pp-violet: #a78bfa;
  --pp-indigo: #818cf8;      --pp-amber: #f5a524;   --pp-green: #34d399;  --pp-red: #f87171;
  --pp-glow: 0 0 0 1px rgba(79,140,255,.38), 0 0 18px rgba(79,140,255,.28);
  --pp-shadow: 0 10px 30px rgba(0,0,0,.28);
  --pp-rail-a: #18306a;      --pp-rail-b: #10224f;   /* table header band */
  --pp-radius: 16px;         --pp-radius-sm: 10px;
  --pp-gap: 14px;
  --pp-font: Inter, "Segoe UI", system-ui, sans-serif;
}
:root[data-theme="light"] {
  --pp-bg: #eaf0f9;  --pp-panel: #ffffff;  --pp-surface: rgba(255,255,255,.88);  --pp-surface-2: #f2f6fd;
  --pp-line: rgba(30,60,140,.13);  --pp-line-strong: rgba(30,60,140,.26);
  --pp-text: #0f1b3d;  --pp-muted: #4d5d86;  --pp-faint: #6a7aa2;
  --pp-electric: #2563eb;  --pp-cyan: #0e7490;  --pp-violet: #7c3aed;  --pp-indigo: #4f46e5;
  --pp-amber: #b45309;  --pp-green: #047857;  --pp-red: #dc2626;
  --pp-glow: 0 0 0 1px rgba(37,99,235,.35), 0 0 14px rgba(37,99,235,.18);
  --pp-shadow: 0 8px 24px rgba(20,40,90,.10);
}
```
Page background: `--pp-bg` plus two faint fixed radial glows (electric blue top-right, indigo bottom-left).
Chart/series palette order: electric, cyan, violet, indigo, amber, green.

## 3. Typography
- Inter. Base 14px. Labels at least 12px. Page title 26px/750, card title 14.5px/650, KPI value `clamp(26px, 2.5vw, 34px)`/800 in the card's accent color with a faint glow.
- Slight negative letter-spacing on big numbers and titles.
- Title Case everywhere (all-caps short labels are OK).

## 4. Layout
- **Shell:** collapsible left sidebar (dark navy gradient, icon + label, active item = blue gradient fill + thin glowing inset border, Settings pinned at the bottom). Under 900px it becomes a slide-out drawer with a sticky top bar.
- **Header:** page title + one-line subtitle on the left; theme toggle + user chip on the right.
- **Full width**, no max-width. Tight gaps (14px), no big empty spaces.
- **Card grid:** 12 columns. Card sizes: S ¼, M ⅓, L ½, W ⅔, XL full. Under 1180px, S/M go to ½ and L/W to full. Under 620px everything is full width except S, which sits 2 per row.

## 5. Components (shared, token-only — `src/components/ui/`)
- **Card:** glass surface, 1px line border, 16px radius, backdrop blur, soft shadow. Header = glowing accent dot + title (ellipsis) + muted meta chip + ⋯ menu. The border tints toward the accent color on hover.
- **KpiTile:** compact. Front = title, big value, ▲/▼ % pill vs previous period, sparkline, optional goal bar. Tap flips to the back = description. No wide boxes, no ticker strips.
- **Buttons:** at least 40px tall, 10px radius. Primary = electric→indigo gradient + glow. The main call to action on a page gets a slow **shimmer** sweep (respect reduced motion). Secondary = outline/ghost.
- **Tabs:** pills; the active one gets an electric border + glow.
- **Pill (status):** tinted background + colored text (green good, red bad, amber warning, blue info). **No colored left-edge bars on rows.**
- **Pipeline** ("Where Every ___ Stands"): glowing circles on a line, one per stage, with counts.
- **Inputs:** label above every field; fields visibly separated and wide enough for their contents; focus = electric border + glow. Toggle switches fill electric with a glow when on.
- **Drawer** (right side) for libraries/lists; **Modal** for focused tasks; both full-screen on phones, over a blurred dark backdrop.
- **SplitPane** with a draggable bar (section 1 #8).
- **Toast:** bottom center, panel color, electric border, green check.
- **Swipe Cards:** for review/approval queues — swipe a card away to clear it (like the mobile Approvals deck).
- **Glow is used sparingly:** primary buttons, active tab, selected tile, focus ring, chart lines, KPI values. Never on everything.

## 6. Tables — "Glow Rail" `DataTable` (one shared component, used everywhere)
- Real `<table>`, `table-layout: fixed`. Columns shrink together as the window narrows. Never scrolls sideways.
- **Header:** raised navy gradient band (`--pp-rail-a` → `--pp-rail-b`), a soft blue glow line underneath, small icon per column, sort arrows. The sorted column gets a cyan glow underline.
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
- Multiple dashboards per user, shown as tabs; **+ New Dashboard** (blank or from a template); visibility: Only Me / Admin + Office / Everyone.
- Dashboard toolbar: date range, job filter, Edit Dashboard, **+ Add Card** (shimmer).
- Edit mode: drag cards to reorder, S/M/L/W/XL size chips, ⋯ menu (Edit, Duplicate, View Data + Export, Resize, Move, Copy To Another Dashboard, Reset Columns, Remove).
- **Report Library** drawer: "Build From Scratch" plus suggested templates grouped by Billing & Cash, Jobs & Profit, Crew & Time, Hauling, Inventory, Vendors & Costs, Equipment; searchable; Add or Customize.
- **Card Builder** (split pane with a drag bar + live preview):
  - **Data Sources — multi-select.** Combine any sources (e.g., Vendor Bills + Hauling Logs + Material Orders + Shop Take Items). Only measures and groupings shared by all selected sources are offered, plus "Source" as a grouping.
  - **How To Combine:** Add Together / Stack By Source / Side By Side.
  - Show As: Number, Bar, Sideways Bar, Line, Area, Donut, Table, Goal Tracker, Ranked List.
  - Measure + Calculation (Total, Average, Count, Highest, Lowest) + **Custom Formula** (e.g., `[Revenue] - [Cost]`).
  - Group By, Sort, Show Top, Date Range (own or the dashboard's), Filters (field / is / is not / value, stackable).
  - Goal line, Compare To Previous Period, Show Values, Color, Size, Back-Of-Card Description (auto-written if blank), Tap Action.
- **Data model rule:** every cost source (time, vendor bill lines, hauling, material orders, shop take items) shares common fields — Job, Customer, Cost Code, Date, Cost, Unbilled Cost, Billing Status — so any source can plug into any card.
- Card configs and layouts are saved per user in the database.

## 9. Charts
- Bars: rounded tops, accent gradient, soft glow. Stacked = one color segment per source.
- Lines: smooth, drop-shadow glow, gradient area fill. Previous period = dashed muted line. Goal = dashed amber line with a label.
- Donut with a center total and a legend. Goal ring. Ranked list with thin glowing tracks.
- Values and labels in hover tooltips; nothing overlaps at small widths.

## 10. Code Structure Rules
- `src/theme/tokens.css` + `src/theme/theme.ts` — all styling values. A Theme Guide page in Settings shows every token and where it's used.
- `src/lib/terms.ts` — every app word (Standard, Singular, Plural, Possessive, Plural Possessive, In-Sentence, Short, Code Name, Meaning). Labels call `term('customer').plural`. A Settings → App Terms page shows the list.
- Shared components only: `Page`, `Card`, `KpiTile`, `Tabs`, `Pill`, `Pipeline`, `DataTable`, `Tiles`, `Dashboard`, `CardBuilder`, `Drawer`, `Modal`, `SplitPane`, `SwipeCards`, `Toast`, `Picker`.
- Interaction: 150–250ms transitions, subtle hover effects, visible cyan focus outlines, `prefers-reduced-motion` respected.
