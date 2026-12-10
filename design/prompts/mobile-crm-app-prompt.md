# Prompt: Design A Mobile-First CRM App For A Consulting Firm

Copy everything below the line into a new chat.

---

I want you to design and build a **mobile-first CRM app** as a single, clickable HTML prototype (one self-contained file, sample data only, no backend). It should feel like a real native phone app, not a shrunken website. I want your own original take. Don't play it safe or default to a generic dashboard with a list.

## About The Business

I run a small **diagnostic business consulting firm** that serves **small businesses** (dental offices, contractors, shops, clinics, restaurants and similar). The tagline is "Turn Insight Into Action." There are three services:

1. **Operational Efficiency Audit**: find where time and money leak in how the business runs.
2. **Process Consulting**: fix how the work flows between people, tools and steps.
3. **Vendor / Bill Cost Audit**: review bills and contracts (phone, internet, software, merchant fees, insurance, utilities and so on) and find overcharges and savings.

We are **vendor-neutral and take no referral fees**. Clients trust that our advice is unbiased.

I'm a one-person shop (maybe a small team later). I'm not a developer. I sell by meeting people in person (chamber mixers, walk-ins, referrals, coffee, trade shows), then following up until they become clients.

## What The Phone App Is For

The full system is a web portal used at a desk. **The phone app is the in-the-field side of the CRM.** It's what I pull out right after meeting someone, between meetings, or first thing in the morning. It needs to make these jobs fast, ideally one-thumb:

- **Capture a new business I just met** in seconds: search a business directory, scan a business card, add it by hand, or speak a voice note. Record who I met, where we met, and a quick note.
- **Know who needs me today**: follow-ups due, overdue, and contacts "going cold" (no touch in a while), plus signals like "they opened your email" or "they viewed the proposal."
- **Reach people fast**: call, text or email from anywhere. Email uses templates (intro, follow-up, thank-you after meeting, proposal nudge, check-in) filled in with the person's and company's names.
- **Follow-ups / tasks**: mark done, snooze, reschedule, and set "remind me if no reply in X days."
- **Opportunities (pipeline)**: each one has a company, a service, a rough dollar value and a stage (New → Talking → Proposal → Won / Lost). See the open pipeline total and what's stuck.
- **Company page**: people, next step, opportunity, and a history timeline of every touch.
- **Search everything**: companies, people, cities.

Data concepts that exist in the real system (show them where they make sense):

- Companies have **Intake** info (basic info gathered at onboarding) and **Discovery** info (software, vendors, contracts and costs gathered during an engagement).
- Clients will eventually log in to their own, simpler view. Internal data (margins, hours, costs, private notes) never shows on the client side. This prototype is the **owner's** app.

## This Will Be A Real iPhone App

I have an Apple Developer account. The final app will be a **native iPhone app built with React Native (Expo)**, sharing a Supabase backend with the web portal. Android may come later. So design for a real app, not a website:

- Follow Apple's Human Interface Guidelines so it feels at home on iPhone: native-feeling navigation, sheets, haptics, gestures and system fonts or sizes where it makes sense.
- Use real iOS features where they help:
  - **Live Activities / Dynamic Island** (e.g., "Email opened", "Follow-up due now")
  - **Home Screen and Lock Screen widgets** (e.g., who needs a touch today, open pipeline)
  - **push notifications** with quick actions (Done, Snooze, Call)
  - **camera business card scanning**
  - **one-tap call and text** that log automatically
  - **Siri / Shortcuts** ("Add a business I just met")
  - **Face ID** sign-in
  - **share sheet**
  - **works offline** and syncs later
- Show these in the prototype too: include mock widget and lock-screen views, notification examples and a Live Activity alongside the main app screens.
- Plan for App Store rules: Sign in with Apple next to Microsoft/Google sign-in, an in-app Delete Account option, and a privacy-policy link in settings.
- Keep everything buildable in React Native / Expo. Avoid effects that only work in a browser.

## What I Want From You

- **Design the app from scratch.** Pick your own visual style, colors, type and layout. Make it distinctive and polished. I don't want a template look.
- Think hard about what makes the **home screen** worth opening every morning. Feel free to invent a better way to run a sales day than "a list of tasks."
- It must be **fully clickable**: every button does something believable, state carries through (sending an email marks the follow-up done and logs it on the company), and there's undo where it matters.
- **Phone-first**: show it inside a phone frame on desktop, and full-screen on a real phone. Big tap targets, nothing smaller than 44px, no sideways scrolling, and it works with one thumb.
- Support **dark and light mode** with a switch.
- Use **Title Case** for headings, buttons and labels.
- Use fictional sample data only: about 8–10 small businesses with contacts, opportunities, tasks and history.
- Respect reduced-motion settings. Keep animations smooth and purposeful, not noisy.
- When you're done, list which patterns from the catalog below you used and why, and tell me the weakest parts of your design.

## UI Pattern Catalog

Here's my catalog of UI patterns I like. Use the ones that genuinely make the app better. Combining them in fresh ways is encouraged. Don't cram all of them in. Patterns made for websites or desktops (website sections, desktop menus) are here for reference and usually won't fit a phone app.

### Layout & Containers
- Draggable Bottom Sheet (also called: Snap Sheet, Drawer, Pull-Up Panel) — A panel that peeks up from the bottom of a phone screen. Drag it up to half or full height (it snaps to each stop), or flick it back down to see the map. Good for a map or list on top with details in the sheet.
- Card (also called: Tile, Panel) — A boxed group for one thing — a job, a customer, a metric. The building block of almost every page.
- Flip Card (also called: Flip Tile, Two-Sided Card) — A compact metric on the front, the explanation on the back. Keeps KPI rows small.
- Bento Grid (also called: Mosaic Layout, Dashboard Grid) — Boxes of different sizes fitted together like a lunch box. Great for dashboard home pages.
- Carousel (also called: Slider, Swiper, Slideshow) — Cards that slide sideways, one at a time. Good for services, photos or featured jobs.
- Accordion (also called: Collapsible, Expander, FAQ List) — Sections that open and close. Hides detail until someone asks for it — FAQs, policies, job notes.
- Tabs (also called: Tab Bar, Tabbed Panel) — Switch between views of the same record without leaving the page — Details, Crew, Files.
- Modal (also called: Dialog, Popup, Lightbox) — A box that pops up over the page and dims everything behind it. For confirmations and quick forms.
- Drawer (also called: Side Panel, Slide-Over, Off-Canvas) — A panel that slides in from the edge to show details while keeping your place on the page.
- Split Pane With Drag Bar (also called: Resizable Panels, Splitter) — Two panels side by side with a handle you drag to resize — a form beside a PDF preview.

### Navigation
- Morphing Menu Bar (also called: Stripe-Style Mega Menu, Morphing Dropdown, Animated Nav) — A top menu where one dropdown box follows you from item to item — it smoothly stretches and shrinks to fit each menu’s content and slides the new content in from the side you came from, while a soft pill tracks your pointer along the bar.
- Liquid Glass Dock (also called: macOS Dock, App Launcher Bar, Magnifying Dock) — A frosted glass bar of app icons that gently swell as your pointer glides across them, with a label above the one you’re on. A premium quick-launch bar for the portal.
- Glassy Navigation Tabs (also called: Glass Tab Bar, Bottom Nav, Bump / Spotlight / Notch Tabs) — Three tab bar styles. A · Bump: the top edge of the bar rises into a glowing dome over the selected tab and glides to the next one when you tap; tapping Search drops a search field down above the bar. B · Spotlight: a small lamp on the top edge shines a soft cone of light down on the selected icon. C · Notch: a curved notch dips into the bar and the selected icon sits in a floating glass circle inside it. Hovering only tints the icon.
- Collapsible Sidebar (also called: Side Nav, Nav Rail) — The main menu down the left side. Collapses to icons only to save room.
- Top Nav Bar (also called: Header, App Bar, Navbar) — The strip across the top with your logo, main links and account menu.
- Breadcrumbs (also called: Path Trail) — Shows where you are — Jobs › Subdivision › Lot — and lets you jump back up a level.
- Pagination (also called: Pager, Page Numbers) — Splits a long list into pages with numbered buttons underneath.
- Segmented Control (also called: Toggle Group, Pill Switcher, Button Group) — A row of joined buttons where one is picked — Day / Week / Month filters.
- Stepper / Wizard (also called: Multi-Step Form, Progress Steps) — Breaks a long form into numbered steps so it feels shorter — creating an invoice or onboarding a hire.
- Bottom Tab Bar (also called: Mobile Nav, Bottom Navigation) — Big icon buttons along the bottom of a phone screen. Best for crew-facing mobile apps.
- Dropdown Menu (also called: Action Menu, Context Menu, Kebab Menu) — A button that drops down a short list of actions. Keeps rarely used buttons out of sight.
- Notification Center (also called: Bell Menu, Inbox Dropdown) — A bell with a red count badge that opens recent alerts.
- Command Palette (also called: Quick Search, Cmd+K Menu, Spotlight) — A search box that jumps anywhere or runs any action by typing. Power-user shortcut.

### Forms & Inputs
- Slide To Confirm (also called: Slide To Unlock, Swipe Button, Swipe To Confirm) — Instead of tapping, you slide a knob all the way across to confirm. Let go early and it springs back. Perfect for crew actions you don’t want done by accident — clock in, mark complete, submit a timecard.
- Floating Label Input (also called: Material Input, Animated Label) — The label sits inside the box, then floats up small when you type. Clean and always labeled.
- Searchable Picker (also called: Combobox, Autocomplete, Typeahead) — Type a few letters and matching jobs, addresses or customers appear. Better than a long dropdown.
- Toggle Switch (also called: Switch, On/Off) — An on/off switch for settings that take effect right away.
- Checkboxes & Radio Buttons (also called: Check List, Option Group) — Checkboxes pick any number of items; radio buttons pick exactly one.
- Range Slider (also called: Slider Input) — Drag a knob to pick a number in a range — markup %, radius, budget.
- Number Stepper (also called: Quantity Picker, Spinner Input) — Minus and plus buttons around a number. Easy for crews with gloves on.
- Tag / Chip Input (also called: Tokens, Multi-Select Chips) — Add labels as little pills you can remove with an x. For tags, categories, crew members.
- File Drop Zone (also called: Upload Area, Dropzone) — A dashed box you drop files onto or tap to browse. For tickets, receipts, photos.
- Date Picker (also called: Calendar Picker) — A small calendar that pops up to pick a date — scheduling, due dates, time-off requests.
- Star Rating (also called: Rating Input) — Tap stars to rate. For job quality checks or customer feedback.
- Rich Text Editor (also called: WYSIWYG, Formatted Notes) — A notes box with bold, italic, lists and color — for job scope and descriptions.

### Feedback & Status
- Toast Notification (also called: Snackbar, Flash Message) — A small message that slides in at the corner, then disappears on its own. “Saved!”
- Badges & Status Pills (also called: Tags, Labels, Chips, Status Indicators) — Small colored labels that show status at a glance — Paid, Overdue, Pending.
- Progress Bars (also called: Progress Indicator, Meter) — A bar that fills to show how far along something is — job completion, budget used.
- Progress Ring (also called: Radial Progress, Gauge, Circle Meter) — A glowing circle that fills around — a single percentage that pops.
- Skeleton Loader (also called: Shimmer Placeholder, Ghost Loading) — Gray shapes that shimmer while data loads, so the page doesn’t jump around.
- Tooltip (also called: Hover Hint, Info Bubble) — A small bubble that explains something when you hover or tap.
- Empty State (also called: Zero State, Blank Slate) — What a list shows when there’s nothing in it yet — a friendly picture and a “get started” button.
- Loading Spinners (also called: Loader, Activity Indicator) — Something moving to show the app is working. Spinner, bouncing dots or a sliding bar.
- Alert Banners (also called: Callout, Notice, Inline Message) — A colored strip that stays on the page — info, warning or success — until dismissed.

### Data Display
- Budget Gauge Dial (also called: Speedometer Gauge, KPI Dial, Radial Gauge) — A speedometer for money: a needle swings across green, amber and red zones to show how much of a job’s budget is used. It springs past and settles like a real needle, and goes red when you’re over.
- Activity Heatmap Calendar (also called: Contribution Graph, Calendar Heatmap, GitHub Grid) — A grid of little squares — one per day — that get darker the busier the day was. In one glance you see activity over the last few months, slow weeks and crunch weeks. Hover any day for its details.
- Data Flow Map (also called: Animated Data Beams, Flow Diagram, Sankey Chart, Money Flow, Connection Map) — Shows how data or money moves between groups. You choose what goes on each side — like Clients → Vendors → Savings Found.Styles include tubes, beams, ribbons and circuit lines. Hover anything to light up its whole path; click to filter the records behind it.
- KPI Tiles (also called: Stat Cards, Metric Tiles, Scorecards) — Small glowing boxes with one big number each.
- Sparkline Card (also called: Mini Chart, Trend Line) — A tiny line chart inside a card to show the trend without a full graph.
- Sortable Table (also called: Data Grid, List View) — Rows and columns you can sort by tapping a header. For jobs, bills, logs.
- Kanban Board (also called: Task Board, Columns Board, Pipeline Board) — Columns for each stage with cards you move across — To Do, Doing, Done.
- Timeline / Activity Feed (also called: History, Audit Trail, Event Log) — A vertical line of events in order — what happened on a job and when.
- Pipeline View (also called: Stage Counts, Funnel Tiles) — Each stage as a tile with a count.
- Flow Chart (also called: Process Flow, Step Diagram) — Icons joined by moving dashed lines to show how work flows.
- Avatar Stack (also called: Face Pile, User Group) — Overlapping profile circles to show who’s on a job or team.
- Donut Chart (also called: Ring Chart, Pie Chart) — A ring split into colored parts to show how a total breaks down.
- Bar Chart (also called: Column Chart) — Glowing columns to compare amounts — revenue by month, hours by crew.

### Styles & Effects
- Text Scramble Reveal (also called: Decode Text, Encrypted Text, Glitch Reveal) — Words and numbers start as scrambled characters and “decode” into place, left to right. Gives headlines and big KPI numbers a high-tech moment when the page loads or you hover them.
- Glassmorphism (also called: Frosted Glass, Glass Card) — See-through, blurred panels floating over color. Feels premium; use over a colorful background.
- Neumorphism (also called: Soft UI, Embossed) — Shapes that look pressed into or pushed out of the surface using soft shadows. Subtle, tactile.
- Glow Effect (also called: Neon Border, Glow Card) — A soft colored halo around a card, button or pill. Use sparingly.
- Shimmer Button (also called: Shine Button, Sheen Effect) — A primary button with a light streak sweeping across it.
- Animated Gradient Border (also called: Rainbow Border, Conic Border) — A border that slowly cycles through colors to make one card stand out.
- Mesh Gradient Background (also called: Aurora Background, Blob Gradient) — Soft overlapping color clouds behind a hero or login screen.
- Hover Lift & 3D Tilt (also called: Parallax Card, Hover Effect) — Cards that rise or tilt toward your mouse. Makes clickable things feel alive.
- Ripple Click (also called: Material Ripple, Press Effect) — A circle that spreads from where you tap a button. Confirms the press.
- Marquee / Ticker (also called: Scrolling Strip, Logo Wall) — A strip that scrolls endlessly — services, partner logos, live stats.
- Typewriter Text (also called: Typing Animation, Rotating Headline) — Words that type out and erase in a loop — a lively website headline.
- Count-Up Numbers (also called: Animated Counter, Number Ticker) — Numbers that roll up from zero when they appear. Great for stats on a website.
- Scroll Reveal (also called: Fade-In On Scroll, Entrance Animation) — Sections slide up and fade in as you scroll down to them.
- Dark / Light Toggle (also called: Theme Switcher, Dark Mode) — A switch that flips the app between dark and light mode.

### Website Sections
- Hero Section (also called: Banner, Above The Fold) — The big first block of a website: headline, one line, and a main button.
- Feature Grid (also called: Services Grid, Icon Grid) — Short benefits laid out in boxes, each with an icon. Explains what you do at a glance.
- Call-To-Action Banner (also called: CTA Strip, Conversion Banner) — A bold colored strip near the bottom of a page asking for the one action you want.

### Interactive
- Before / After Slider (also called: Comparison Slider, Image Reveal) — Drag a handle across one photo to reveal the other. Perfect for job-site before and after shots on the website.
- Swipe Actions (also called: Swipe To Approve, Swipeable Rows) — Swipe a row right to approve or left to reject. Fast one-thumb review on a phone — timecards, bills, logs.
- Live Estimate Calculator (also called: Price Calculator, Quote Builder, Configurator) — Change the inputs and the price and breakdown update instantly. Good for a website quote tool or a quick in-house estimate.
- Radial Action Menu (also called: Pie Menu, Circular Menu, Ray Menu) — Press and hold the center button and your actions fan out in a circle. Slide toward one and let go to pick it — fast, thumb-friendly, and fun. Also works with simple taps. The actions pop out on a solid backing so nothing behind them shows through.
- Speed Dial Button (also called: Floating Action Button, FAB Menu, Quick Actions) — One round “+” button that lives in the corner of every page. Tap it and your most-used actions spring up in a stack with labels, while the page dims. Keeps screens clean but every shortcut one tap away.
- Magnifier Lens (also called: Zoom Lens, Loupe, Image Magnifier) — A round magnifying glass that follows your pointer over a drawing or photo, so you can read tiny details — like line sizes and depths on a site plan — without opening a new window.
- Tile Board (Rearrange & Resize) (also called: Drag-And-Drop Grid, Dashboard Layout Editor, Resizable Tiles, Gridstack) — A free-placement tile grid: drag any card anywhere — left, right, above or below others — and the rest make room; resize width and height from the corner with snap-to-grid and neighbor alignment; copy a size and paste it to a row, a column or picked tiles.
- Dynamic Island Alerts (also called: Live Activity Pill, Island Toast) — A small black pill at the top that springs open into a live update — a truck en route with ETA, an upload with progress, a payment landing — then shrinks back down.
- Morphing Expand Card (also called: Shared Element Transition, Expandable Card) — Tap a small card and it physically grows out of its spot into a full detail view — no pop-up appearing from nowhere. Tap close and it shrinks back into place. A modern take on the Modal.
- Image Accordion Panels (also called: Horizontal Accordion, Expanding Gallery) — An accordion that runs sideways with pictures. Each panel is a slim strip with a vertical label; hover or tap one and it widens to show its photo and story. A modern take on the Accordion.
- Card Swap Deck (also called: Card Stack, Rotating Highlights) — A neat stack of cards in 3D. Every few seconds — or when you tap — the front card tucks itself to the back. Great for rotating highlights or job wins without taking space.
- Stacked Notification Deck (also called: Notification Stack, Fan-Out Alerts) — Alerts pile into a tidy 3D stack instead of a long list. Tap the stack and it fans out; dismiss any with the x and the rest slide up to fill the gap. A modern take on the Notification Center.
- Scroll Stack Cards (also called: Sticky Stacking Cards, Scroll Stack) — As you scroll, each card slides up and parks on top of the last one while the ones underneath shrink and dim — like dealing a hand of cards. Great for services or a step-by-step story.
- Unsaved Changes Guard (also called: Are You Sure Popup, Leave Page Warning, Orbit Popover) — A compact warning that grows out of the button you pressed. A comet of light orbits its edge, it tilts toward your pointer, Save And Leave shimmers, every tap ripples, and Delete Changes And Leave needs a press-and-hold so nobody loses work by accident.
- Hold-To-Delete Button (also called: Press And Hold Trash, Long-Press Delete) — A round trash button with a red ring that fills while you hold it. Let go early and nothing happens — stops accidental deletes on lists, photos and logs.
- Spatial Browsing (also called: Focus Lineup, Spotlight Carousel) — A row of items where the chosen one steps forward and the rest blur back, with a details panel beside it. Great for equipment, services or packages.
- Touchable Surface (also called: Sketch-To-Real Reveal, Spotlight Reveal) — A line drawing that turns into the finished picture wherever you move or touch. A showstopper hero for showing plans becoming real work.
- Transition As Scroll (also called: Scroll Story, Scrollytelling, Chapter Scroll) — Scrolling drives the scene: each chapter zooms, blurs and hands off to the next. Makes a website feel like a short film.
- Live 3D Hero (also called: Hologram Pedestal, 3D Object Showcase) — A slowly spinning 3D object floating between glowing rings, with sparks rising. A premium hero for a homepage or product page.
- RGB Glitch Transition (also called: Chromatic Split, Glitch Text) — Text that splits into red and cyan and jitters as it changes. A bold, techy way to switch headlines or slides. Use sparingly.
- Dual Range Slider (also called: Min–Max Slider, Range Filter) — Two handles on one slider to pick a range — job value, dates, hours. Results filter live as you drag.
- Drag To Reorder (also called: Sortable List, Drag Handle) — Grab the dots and drag a row up or down to change the order. For job steps, priorities or punch lists.
- Interactive Job Map (also called: Map Pins, Location View) — Glowing pins for every job on a map, with filters and a details card. Tap a pin to see the job.
- Signature Pad (also called: E-Sign, Sign Here Box) — Draw a signature with a finger or mouse. For customer sign-off, change orders and timecards.
- Photo Gallery With Zoom (also called: Lightbox, Image Viewer) — Tap a thumbnail to open it big, swipe through with arrows, tap to zoom in. For job photos.
- Drag-To-Schedule Calendar (also called: Dispatch Board, Scheduler) — Drag unscheduled jobs onto days of the week. A simple dispatch board for crews.
- Voice Note Button (also called: Hold To Record, Audio Memo) — Hold a big mic button to record a quick note, with a live waveform. Easier than typing for crews in the field.
- Confetti Celebration (also called: Success Moment, Celebration Burst) — A burst of confetti when something big gets finished — job complete, invoice paid. Makes wins feel good.
- Cursor Spotlight (also called: Spotlight Border, Glow Follow) — A soft glow that follows your mouse across a grid of cards, lighting up their edges. Subtle, premium hover effect.

### Profile Layouts
- Hybrid Profile (Customizable) (also called: Customizable Profile, Dashboard Profile, Personalized Layout) — The combined Command Header + Split Rail profile, fully customizable — KPI tiles you can edit, hide, add from templates or build custom, and every card can be dragged anywhere and resized on a snap grid, with copy/paste sizing.
- Command Header Profile (also called: Customer Profile, Hero Header Layout) — A profile page led by a big glowing banner — logo, tags and main actions up top, a row of KPI tiles, then tabs for everything else. Best for customers and companies where the numbers matter.
- Split Rail Profile (also called: Side Panel Profile, Contact Card Layout) — A profile with the person’s details in a column on the left — photo ring, one-tap Call / Text / Email / Map, gate code — and tabbed work on the right. Best for homeowners and contacts.
