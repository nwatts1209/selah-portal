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
| 3 | **Rearrange Tiles.** Any page with cards/tiles (details pages, dashboards, home) gets Rearrange / Reset / Cancel / Save: drag to move, resize width and height, resize small tiles inside a main tile, hide/show tiles. Saved per user. (iPad: press and hold to start, section 11.) | Details pages, dashboards, any tile page |
| 4 | **Customizable Dashboards.** Dashboard-style pages use the shared Dashboard + Card Builder system (section 8), not one-off hard-coded cards. | Admin Home, Financials, Pipeline, any overview page |
| 5 | **Resizable table columns.** Every table and every card with columns: drag a header edge to resize, double-click to reset, "Reset Columns" option, widths saved per user. | Every table |
| 6 | **Glow Rail table headers** (section 6). Never plain headers. (iPad: lists are cards + a preview pane instead of tables, section 11.) | Every table |
| 7 | **No horizontal scrolling anywhere.** Everything is fluid, fills the full screen width, and shrinks cleanly. | Every page |
| 8 | **Drag bar between side-by-side panes** (form + preview, list + details, folders + files). Panes become tabs on phones. | Split layouts |
| 9 | **Compact KPI tiles that flip** to show their description on the back. | Metric tiles |
| 9b | **Tap for details.** If a tile or card stands for a list of things (a count, a money total, "Waiting On Clients"), tapping it opens the shared **Details panel** (`DetailsPanel.tsx`): a drawer on the right on desktop, a bottom sheet on phones, with the number, what it means, filter chips and the real rows, each opening its record. The small ⓘ on the tile flips it instead. Tiles in a row page with ‹ › (swipe on phones). Cards that show only part of a list get a **See All ›** button that opens the same panel. A tile holding one fixed value (a price, a timeline, "Last Contact") has nothing behind it, so it keeps tap-to-flip. (iPad: the Details panel opens as a side pane, section 11.) | Metric tiles, summary cards |
| 10 | **Title Case** for every heading, label, button, tab and column header. | All UI text |
| 11 | **Text never breaks mid-word.** Overflow is cut off with "…" and shows in full in a hover helper. | All UI text |
| 12 | **Documents/PDFs on white paper**, fit-to-width, with zoom, in both dark and light mode. | Document previews, proposals, invoices, deliverables |
| 13 | **Every form input labeled.** Repeated values are pick lists from data, notes are rich text, and company/contact/engagement pickers are searchable by name, domain, city **and aliases** (DBA names, former names). | Forms |
| 14 | **Client screens are simple:** big buttons, few choices, only required fields, friendly wording. Admin screens can be fuller. | Client portal pages |
| 15 | **Dark + light mode.** Default follows the system; manual toggle; both look designed. | Every page |
| 16 | **Phone-ready:** cards stack, tables become labeled cards under ~620px, safe areas respected, nothing tiny. Client Home must work great at 390px. | Every page |
| 17 | New app-wide settings live on the **Settings** page (bottom of the menu; opens directly, no sub-menu). | Settings |
| 18 | **Client portal never shows internal data** (margin, hours, costs, internal notes, research, contact roles marked internal). | Client portal |
| 19 | **Keep it light, not wordy.** No paragraph of explanation under every title. Put helper text behind an ⓘ (click or hover) or a short tooltip; keep visible text to labels, values and short status words. The main action(s) keep their own button; less-used actions go in a ⋯ menu instead of rows of buttons (Claude decides per page; Nathan may move them later). Tags/pills always stay on one line. | Every page |
| 20 | **Select many, act once.** Every list/table of records has row checkboxes (select all, shift-click ranges). Selecting shows a bulk bar: count, **Edit** (set one field on all selected), **Delete**, ⋯ for page-specific actions, Clear. Bulk delete always needs a typed confirmation (type `DELETE`) and lists what will go; records that can't be deleted are explained, not silently skipped. Single deletes use the same tiers (`src/lib/deletePolicy.ts`, shared `DeleteConfirm`): type `DELETE` for ordinary records and drafts; type the document number for sent, accepted or paid documents (single delete only); fully signed documents also need an emailed code and a reason, keep their signed PDF, and are logged (Settings → Deletion Log). Companies are never destroyed: Delete hides them, everything linked stays, and Restore brings them back. | Every list/table |

---

**Form fields line up (Nathan's rule).** In any grid of fields, the input boxes in a row always line up. If a label must wrap, it grows upward (labels share a row height and sit on the bottom edge), never pushing its input down. Build with CSS subgrid: each field = label / input / help rows (`grid-row: span 3; grid-template-rows: subgrid`). Field grids use `repeat(auto-fill, minmax(150px, 1fr))` so narrow panes drop to one field per row instead of squeezing.

**Info tips (ⓘ) are hover-only.** Pointing at an ⓘ shows its note; moving away hides it. No click to open, no click-outside to close. On touch screens (no hover) a tap shows it and it fades on its own after 4 seconds. Longer "How it works" explanations are collapsible sections that start collapsed.

**Everything stays contained (Nathan's rule).** Text and content never spill outside a tile, card, box or table cell, at any width. Boxes grow to fit their content (no fixed heights on anything holding text); long words and numbers wrap (`overflow-wrap:anywhere`) and big numbers shrink to the box (`container-type:inline-size` + `clamp(…cqw…)`). Flip tiles stack both faces in one grid cell so the tile is as tall as its taller face. Hidden popovers use `display:none` so they take no space. Before shipping a page, run the containment check (every box at several widths, including phone).

## 2. Tokens (`src/theme/tokens.css` — CSS variables on `:root`)

Brand palette (from the Selah brand sheet): **Primary Navy** `#111A2E`, **Metallic Gold** `#C5A059`, **Champagne Gold** `#E3C88E`, **Charcoal** `#2C2C2C`, **Fade/BG** `#F4F4F4`. Plus **Deep Gold** `#8C6A2C` for gold text on white (Metallic Gold is too light to read as text on white).
`src/theme/tokens.css` is the source of truth for exact values. Token names kept from v1: `--sl-yellow*` now holds the brand **gold**.

```css
:root {                      /* DARK (default) — built on Primary Navy */
  --sl-bg: #0B1222;  --sl-panel: #111A2E;           /* page / cards */
  --sl-text: #F1EEE6;  --sl-muted: #B4BAC6;  --sl-faint: #98A1B3;
  --sl-yellow: #C5A059;      /* Metallic Gold: main actions, active nav, glow dots, key numbers */
  --sl-yellow-ink: #E3C88E;  /* gold used as TEXT (Champagne in dark, Deep Gold #8C6A2C in light) */
  --sl-on-yellow: #111A2E;   /* navy text on a gold fill */
  --sl-lime: #6CC191;        /* done / success only */
  --sl-blue: #4F7FD6;  --sl-blue-soft: #8FB3EA;   /* info */
  --sl-red: #E37064;         /* overdue / problem */
  --sl-amber: #E09A50;       /* attention / on hold (never gold, so it can't be mistaken for a button) */
  --sl-navy: #111A2E;  --sl-champagne: #E3C88E;
  --sl-side-bg: #0A1120;     /* sidebar is navy in BOTH modes (#111A2E in light) */
  --sl-font: Inter, "Segoe UI", system-ui, sans-serif;
  --sl-font-display: Cinzel, "Trajan Pro", Georgia, serif;
  --sl-font-mono: "Inter", system-ui, sans-serif; /* numbers, dates, IDs: plain zero, digits kept even width below */
}
/* LIGHT: page #F4F4F4 (Fade/BG), white cards, text #1F2433, gold text #8C6A2C, success #2F7D52, info #2F5FB0, red #B4443A, amber #A3600F, navy sidebar. */
```
Page background: `--sl-bg` with faint topographic contour lines (`--sl-topo`), fixed.
Color roles: **Gold** = main actions, active nav item, key numbers. **Lime/green** = done/success only. **Blue** = info. **Red** = overdue/problem. **Amber** = needs attention / on hold. Never use green, red or amber as decoration.
Chart/series palette order: gold, blue-soft, blue, lime, faint, red (red only when the series means "bad").

### 2b. Appearance: Color Scheme + Layout (`src/theme/styles.css`)
Settings → Appearance has two independent choices, both saved per device (like Light/Dark) and set before paint by `appearanceInit` (`src/lib/appearance.ts`). Nothing saved → **Forge layout + Forge Copper colors**. Old saved "App Style" values map to the same-named layout (Aurora / Clean Studio / Ironwood → Classic layout) and the same-named colors.
- **Color Scheme** (`<html data-scheme>`, plus `data-pal` for the Forge / Ironwood metal and `data-mood` for Aurora): colors and page background only. Navy & Gold (`classic`, tokens.css as is), Forge Metal (`forge`: Copper / Hunter & Brass / Oxblood & Gold), Atelier (`atelier`: editorial white / graphite), Command Glow (`command`: navy + gold, gold pill, warm glow), Aurora (`aurora` + mood), Clean Studio (`studio`), Ironwood (`ironwood` + metal). Each scheme sets the `--sl-*` tokens, its menu colors (`--sl-side-*`), the menu pill (`--sl-nav-on-*`) and its dark metal plate (`--sl-plate-1..3`).
- **Layout** (`<html data-layout>`): the app frame and card finish, never colors. Reads tokens only, so any scheme works with any layout.
  - **Forge** (default, `crm-blend-forge.html`): top menu bar on desktop (main items + More menu, bell, Light/Dark, account menu with Settings / Sign Out), bottom tab bar on phones (Home, Companies, Contacts, Work, More → full menu). Riveted plate cards with a brushed sheen, sunk inputs, Cinzel titles, gold mono card eyebrows.
  - **Atelier** (Theme C, `crm-blend-atelier.html`): labeled side menu with a solid pill and a user card at the foot, icon-only menu at 901–1180px, slate metric band on KPI tiles (in the scheme's metal), roomier cards.
  - **Command Center** (Theme D): floating side rail with a lit gold edge, gold pill (glowing) for the page you're on, gold-filled tabs, lit card edges, gold table-header rule.
  - **iPad Studio** (`tablet`, section 11): slim side rail with icon + label (Home, Notifications, Companies, Contacts, Engagements, Services, Documents, Search, More, Settings), Forge plates, 44px touch targets, 16px inputs. Chosen automatically on a tablet when nothing is saved on that device; phones under 700px fall back to the tab bar.
  - **Classic**: the original side menu and card finish.
  - Every layout but Classic: pill buttons/toggles, phone bottom tab bar, user card + Light/Dark live in the menu (not repeated in page headers).
- The Shell (`src/components/ui/Shell.tsx`) renders the side menu, the Forge top bar and the phone tab bar once from one shared menu list; CSS shows the right pieces for the layout. Sticky panels use `top: calc(var(--sl-shell-top) + …)` so they sit under the Forge top bar.
- The client portal has its own frame (`PortalShell`, top bar + phone tab bar); it follows the color scheme but not the layout.

Rules: schemes only redefine tokens + page background; layouts only use tokens. Every scheme and layout must have dark + light. No live `backdrop-filter`/large `filter: blur` (it blanks the screen on some iPad/Safari setups); use soft gradients instead. New pages: check them in the Forge layout with Forge colors (dark + light) first, then the others.

**Phase 2 of Forge (Nathan, Dec 2026 — layouts built on branch `claude/forge-pages`; phase 1 was the skin above):** Shared pieces: `RecordLayout` + `IdCard` + `KeyNumbers` (`src/components/ui/RecordLayout.tsx`) for detail pages, `SplitList` (list + preview pane with a drag bar, wide screens only) for list pages, `RailMap` for the rail map (Google Static Maps through `/api/map`, address-only when the key is missing). Styles in `src/components/ui/record.css`, tokens only.
- Forge is a blend. **Main/list pages** (Companies, Contacts, Engagements) follow `crm-blend-forge.html`; keep its Contacts table/list view (Nathan likes it). **Detail pages** (one company, contact, engagement or service) follow the Forge-styled `command-center-pages.html`.
- Contact and company detail pages keep a **map in the left rail**.
- Nathan does **not** like the Forge mockup's Home page. Home gets redesigned later; until then keep the current Home layout.
- Theme letters: Atelier = Theme C, Command Center V2 = Theme D, Forge = the default.

## 3. Typography
- **Cinzel** (classic serif matching the logo) for page and card titles. **Inter** for body and big numbers. **Inter with even-width digits** (`--sl-font-mono`) for dates, times, IDs, numbers and small all-caps eyebrow labels (in gold). No fonts with a dotted or slashed zero.
- Base 14px. Labels at least 12px. Page title 28px/600 Cinzel, card title 15px/600 Cinzel, KPI value `clamp(26px, 2.5vw, 34px)`/600 Inter (tabular numbers) in the card's accent color with a faint glow.
- Title Case everywhere (all-caps short mono labels are OK).
- Text contrast is never low: secondary text is `--sl-muted`, never dimmer.

## 4. Layout
- **Shell:** depends on the Layout (section 2b). Classic: collapsible left sidebar (icon + label, active item = soft gold tint with a gold left bar, Settings pinned at the bottom), a slide-out drawer with a sticky top bar under 900px. Forge: top menu bar + phone tab bar. Atelier / Command Center: side menu + phone tab bar. iPad app: Studio side rail (section 11).
- **Header:** page title + one-line subtitle on the left; theme toggle + user chip on the right.
- **Full width**, no max-width. Tight gaps (14px), no big empty spaces.
- **Card grid:** 12 columns. Card sizes: S ¼, M ⅓, L ½, W ⅔, XL full. Under 1180px, S/M go to ½ and L/W to full. Under 620px everything is full width except S, which sits 2 per row.

## 5. Components (shared, token-only — `src/components/ui/`)
- **Card:** surface panel, 1px line border, 16px radius, soft shadow. Header = glowing accent dot + title (ellipsis) + muted mono meta chip + ⋯ menu. The border tints toward the accent color on hover.
- **KpiTile:** compact. Front = title, big value, ▲/▼ % pill vs previous period, sparkline, optional goal bar. Tap flips to the back = description. No wide boxes, no ticker strips. Pass `details` (rule 9b) when there is a list behind the number: tap then opens the Details panel, the ⓘ flips, and the front shows "Details ›". Wrap a row of tiles in `<KpiGroup>` (instead of `<div className="kpis">`) so the panel pages along the row. `KpiTrio` takes `details` the same way.
- **Metric rows are Tiles too:** put KpiTiles in a `Tiles` board as `bare` tiles (no card frame) inside a `KpiGroup`, with their own stack (Rearrange) button above the row. Extra metrics go in the same list with `startHidden` and show in the edit bar under "Add A Metric:", so people can resize, move, hide and swap metrics. Phones keep metrics two across. Home is the first page doing this.
- **Currency & percent fields (Nathan, Dec 2026):** any field holding money or a percent uses `NumberField`, with the symbol inside the value like a spreadsheet cell: money always shows `$1,234.00` (2 decimals, commas), percents `30%`, other units `36 Mo`. Click in and it turns into the plain number, selected; click out and it formats again. Never a plain `type="number"` box for money or percents, and no "($)" / "(%)" in labels (the field shows it). Form field types: `money`, `percent`. Replaces the old unit-tab style.
- **Few words (Nathan, Dec 2026):** cards and tables must be scannable, not wordy. One job per card; show 3–5 items, then "View All" or tap for the Details panel. No sentences inside cards: labels 1–3 words, values are numbers, dates or pills, helper text 6 words max (or none). Tables 4–5 columns; secondary info lives in the Details panel, not under the name. One eyebrow per card at most. Bigger key numbers, more whitespace.
- **Preferred look: Forge** (`design/mockups/crm-blend-forge.html`): Forge layout + Forge Metal colors (Copper / Hunter & Brass / Oxblood & Gold), the default (section 2b).
- **Engagement progress bar = Telemetry Blade** (Nathan picked it; build it when he says go). Reference: option 1 in `design/mockups/engagement-progress-round2.html`. A thin light-blade sized by days per stage: done = green, active = gold fill with glowing tip and a light pulse along finished work, late overrun = red hatch with "+3d". Plan ticks above with red "vernier" lines where the schedule slid; a floating HUD over the tip ("Audit · 62% · Due Sep 28"); tappable stage chips below open the shared Details panel (plan vs actual, dates, steps, Mark Step Done). Header: overall %, Day X / Y, Finish, status pill. List-row version for the Engagements list. Goes on the Engagements page and each engagement page; the Engagement Journey card on the company Command Center stays.
- **DetailsPanel:** the one list-behind-a-number panel (rule 9b). Rows: initials square, title, short sub line, pill, right-aligned value, optional progress bar, optional quick action (e.g. Remind), and a link (`href`) or `onClick` to the record. Filter chips come from each row's `group`. Footer: ‹ dots › in a group, plus "Open Full List ›" (`fullHref`). Build rows with the shared helpers in `src/lib/details.ts` (engagement, document, company, task) so the same record looks the same everywhere. `DetailsButton` is the "See All ›" for a card header (Tiles `action`).
- **Buttons:** at least 40px tall, 10px radius. Primary = solid gold with navy text + glow. The main call to action on a page gets a slow diagonal **shimmer** sweep (respect reduced motion). Secondary = outline/ghost.
- **Tabs:** pills; the active one gets a gold border + glow.
- **Pill (status):** tinted background + colored text (lime done, red problem, amber attention, blue info). **No colored left-edge bars on rows.**
- **Pipeline** ("Where Every ___ Stands"): glowing circles on a line, one per stage, with counts. Engagement stages: Lead → Proposal → Discovery → Audit → Recommendations → Implementation → Closed.
- **Inputs:** label above every field; fields visibly separated and wide enough for their contents; focus = gold border + glow. Toggle switches fill gold with a glow when on.
- **Drawer** (right side) for libraries/lists/record quick views; **Modal** for focused tasks; both full-screen on phones, over a blurred dark backdrop.
- **SplitPane** with a draggable bar (section 1 #8).
- **Toast:** bottom center, panel color, gold border, green check.
- **Swipe Cards:** for review/approval queues.
- **Glow is used sparingly:** primary buttons, active nav/tab, selected tile, focus ring, chart lines, KPI values, the one thing needing attention. Never on everything.

## 6. Tables — "Glow Rail" `DataTable` (one shared component, used everywhere)
- Real `<table>`, `table-layout: fixed`. Columns shrink together as the window narrows. Never scrolls sideways.
- **Header:** raised gradient band (`--sl-rail-a` → `--sl-rail-b`), a soft gold glow line underneath, small icon per column, sort arrows. The sorted column gets a gold glow underline.
- **Resizable columns:** a glowing grip on each header edge; drag to resize (the neighbouring column gives up the room); double-click resets; "Reset Columns" button; widths saved per user per table.
- First load: number/status columns keep their width; text columns give up room first.
- Cells cut off with "…" and show their full contents in a hover helper titled with the column name.
- Under ~620px, rows become labeled cards.

## 7. Rearrange Tiles — `Tiles` system (one shared component)
- **Fit checks are part of done.** Every new screen runs `scripts/qa/fit-checks.js` at 1440/1024/768/390, light and dark: no sideways scroll, no clipped boxes, no fields or buttons running into each other, and no text spilling out of a circle or shape it sits in (chart centers, rings, orbit "suns"). Text inside a shape shrinks to fit. Number inputs are sized for numbers (about 170px max), not stretched across a column.
- **Resizing never moves other tiles.** A side edge works like a splitter: widening a tile takes room from the tile beside it in the same row (free space first) and gives it back when narrowed; it stops at the neighbor's minimum instead of wrapping. Tiles only shift when you *move* a tile. Edge handles stay visible for a moment after the pointer leaves the tile so they can be reached.
- **The way in stays small:** a quiet icon-only button (`RearrangeButton`, layers icon, "Rearrange Tiles" tooltip) at the end of the page header or tab row. Never a full-size labeled button. Hidden on phones.
- `useTiles(pageKey, defaultLayout)` + `<TileTools/>` (Rearrange / Reset / Cancel / Save) + `<TileBoard>` with `<Tile id name>` children + `<TileGroup>` for small tiles inside a tile.
- Main grid: 24 columns, 4px rows, 16px gaps. Small-tile grid: 26px rows, 10px gaps.
- **Auto Height** by default (a tile hugs its content); dragging a tile's height turns it off for that tile; the ruler menu turns it back on.
- Edit mode: move main tiles with a floating pill (✥ grip + S/M/L/W/XL + ruler + hide) on the tile's top edge, or drag the title. A floating copy follows the pointer and a gold "Drops Here" slot shows where it lands (Esc cancels). Resize handles sit in the gaps; heights snap to 4px and to neighbors' bottoms ("Lined Up ✓"). Editing adds nothing that takes up space, so what you see is what saves. Each tile owns its 16px bottom gap and its card fills the slot, so bottoms line up exactly. Small tiles: grab anywhere to move, resize from the edges or corner.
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
- Lines: smooth, drop-shadow glow, gradient area fill. Previous period = dashed muted line. Goal = dashed gold line with a label.
- Donut with a center total and a legend. Goal ring. Ranked list with thin glowing tracks.
- Values and labels in hover tooltips; nothing overlaps at small widths.

## 10. Code Structure Rules
- `src/theme/tokens.css` + `src/theme/theme.ts` — all styling values. A Theme Guide page in Settings shows every token and where it's used.
- `src/lib/terms.ts` — every app word (Standard, Singular, Plural, Possessive, Plural Possessive, In-Sentence, Short, Code Name, Meaning). Labels call `term('company').plural`. A Settings → App Terms page shows the list.
- Shared components only: `Page`, `Card`, `KpiTile`, `KpiGroup`, `DetailsPanel`, `Tabs`, `Pill`, `Pipeline`, `DataTable`, `Tiles`, `Dashboard`, `CardBuilder`, `Drawer`, `Modal`, `SplitPane`, `SwipeCards`, `Toast`, `Picker`, `OrgChart`, `FileBrowser`.
- Interaction: 150–250ms transitions, subtle hover effects, visible gold focus outlines, `prefers-reduced-motion` respected.

### Never Lose My Work (drafts)
Nothing typed is lost unless it's saved or thrown away on purpose. Built once, used everywhere:
- `Drawer` and `Modal` autosave their own fields as a draft (search/filter boxes excluded), restore them on reopen ("Draft restored from … · Undo Changes"), and ask before closing with unsaved edits. Pass `autoDraft={false}` for prompts that hold no work (delete confirmations) or forms that keep their own draft; pass `draftId` when one page opens the same dialog for different records.
- Forms/pages whose state lives in React use `useDraft({ form, label, value, setValue, version, save })` (`src/lib/drafts/useDraft.tsx`). Call `clear()` only after the server confirms the save. RecordForm and the document editor already do.
- `UnsavedHost` (in both app shells) asks Save Changes / Leave, Keep Draft / Undo Changes And Leave (red, press-and-hold) before links and Back, uses the browser prompt on tab close, and warns (never blocks) on Sign Out.
- Drafts are per person + page + record in localStorage, survive logout, and expire after 14 days. Use `hasUnsavedChanges()` (`src/lib/drafts/guard.ts`) before anything destructive.

## 11. Tablet (iPad App) Rules — Approved By Nathan, Dec 11 2026
The iPad app has its own "Studio" look; it does not copy the website or the phone app. Mockups: `design/mockups/ipad/`.
These four rules replace the ones above **on iPad only**. Everything else in this file still applies.

| Old Rule | iPad Rule |
|---|---|
| Forge top menu bar (section 4) | **Studio side rail:** a slim left rail with icon + label (Home, Companies, Contacts, Engagements, Money, Research), Ink at the bottom, user chip last. Easier to reach with a thumb. |
| Glow Rail tables with resizable columns (rules 5, 6, section 6) | **Card list + preview pane:** lists are tappable cards on the left; the selected record previews on the right, with the drag bar between them (rule 8). Big touch targets, no tiny column edges. Glow Rail tables stay on the website. |
| Rearrange via a drag handle (rule 3, section 7) | **Press and hold to rearrange:** hold a tile until tiles jiggle, then drag and resize, like the iPad home screen. Reset / Cancel / Save still apply. |
| Details panel as an overlay drawer (rule 9b) | **Details as a side pane:** tapping a tile opens the Details panel beside the list (an inspector pane), so you never lose your place. The ⓘ still flips the tile. |

**Also on iPad:**
- **Both orientations.** Landscape (1210 × 834 on an 11" iPad Pro) is the main layout. Portrait (834 × 1194) restacks the same pieces (side-by-side panes stack, wide rows become 2-column grids); it never just shrinks.
- **Touch first.** Every tap target is at least 44px. Nothing depends on hover.
- **Apple Pencil (Ink).** Bills and PDFs open on white paper (rule 12) with pen, highlighter, lasso and eraser. Lasso turns a marked line into a Finding. Handwritten notes are read into text and linked to the right company, contact and engagement. Ink notes are internal unless marked otherwise.
- **Everything stays contained** (section above) is checked at both orientations before shipping.

