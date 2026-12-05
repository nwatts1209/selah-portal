// Website editor (Portal → Website): what can be edited on selahimpact.com, grouped the way the pages are laid out.
// Content lives in the `site_content` table (one row per key). The website repo (selah-website) has the matching
// defaults in src/lib/defaults.ts; keep field names in sync when adding fields.

export type ContentKey = "settings" | "home" | "services" | "about" | "local";
export type Faq = { q: string; a: string };
export type Tile = { title: string; text: string; icon?: string; href?: string };
export type WebService = {
  slug: string; visible: boolean; name: string; icon: string; summary: string; bestFor: string;
  tag: string; photo: string; lookAt: string[]; howItWorks: string[];
  outcomes: string[]; deliverables: string[]; duration: string; pricing: string; body: string; faqs: Faq[];
  seoTitle: string; seoDescription: string;
};
export type ContentData = Record<string, unknown>;

export type FieldKind = "text" | "textarea" | "markdown" | "list" | "tiles" | "faqs" | "bool" | "icon" | "seoTitle" | "seoDescription" | "url";
export type FieldSpec = {
  k: string; label: string; kind: FieldKind; hint?: string; full?: boolean;
  tile?: { icon?: boolean; href?: boolean }; // which extra boxes a tile list shows
  itemLabel?: string;                        // "Bullet", "Tile", "Step"…
};
export type SectionSpec = { title: string; hint?: string; where?: string; fields: FieldSpec[] };

export const ICONS: { value: string; label: string }[] = [
  { value: "ops", label: "Magnifier (Operations)" },
  { value: "bills", label: "Receipt (Bills)" },
  { value: "process", label: "Flow (Process)" },
  { value: "tech", label: "Screen (Technology)" },
  { value: "implement", label: "Pencil (Implementation)" },
  { value: "compass", label: "Compass (Plan)" },
  { value: "shield", label: "Shield (Trust)" },
  { value: "trend", label: "Trend Line (Results)" },
];

const seo = (where: string): SectionSpec => ({
  title: "Google Listing",
  hint: "What shows up as the blue link and gray text in Google search results. Mention what you do and Chattanooga.",
  where,
  fields: [
    { k: "seoTitle", label: "Search Title", kind: "seoTitle", full: true },
    { k: "seoDescription", label: "Search Description", kind: "seoDescription", full: true },
  ],
});

export const PAGES: Record<Exclude<ContentKey, "services">, { title: string; sub: string; path: string; sections: SectionSpec[] }> = {
  home: {
    title: "Home Page", sub: "The first page visitors see. Each card below matches a section of the page, top to bottom.", path: "/",
    sections: [
      seo("/"),
      { title: "Top Banner", where: "/", fields: [
        { k: "heroEyebrow", label: "Small Gold Label", kind: "text" },
        { k: "heroButton", label: "Button Text", kind: "text" },
        { k: "heroTitle", label: "Headline (White Part)", kind: "text" },
        { k: "heroAccent", label: "Headline (Gold Part)", kind: "text" },
        { k: "heroText", label: "Intro Paragraph", kind: "textarea", full: true },
        { k: "heroBullets", label: "Check-Mark Bullets", kind: "list", itemLabel: "Bullet", full: true },
        { k: "orbit", label: "Cards Floating Around The Lion (First 4 Show)", kind: "tiles", itemLabel: "Card", full: true },
      ] },
      { title: "Scrolling Band", hint: "The slow-moving row of words just under the top banner. Leave empty to hide it.", fields: [
        { k: "tickerWords", label: "Words", kind: "list", itemLabel: "Word", full: true },
      ] },
      { title: "Sound Familiar?", hint: "The problems your ideal client recognizes.", fields: [
        { k: "painsEyebrow", label: "Small Gold Label", kind: "text" },
        { k: "painsTitle", label: "Heading", kind: "text" },
        { k: "painsText", label: "Paragraph", kind: "textarea", full: true },
        { k: "pains", label: "Problem List", kind: "list", itemLabel: "Problem", full: true },
      ] },
      { title: "What We Do Tiles", fields: [
        { k: "pillarsEyebrow", label: "Small Gold Label", kind: "text" },
        { k: "pillarsTitle", label: "Heading", kind: "text" },
        { k: "pillarsText", label: "Sub-Heading", kind: "text", full: true },
        { k: "pillars", label: "Tiles", kind: "tiles", itemLabel: "Tile", tile: { icon: true, href: true }, full: true },
      ] },
      { title: "How It Works Steps", fields: [
        { k: "stepsEyebrow", label: "Small Gold Label", kind: "text" },
        { k: "stepsTitle", label: "Heading", kind: "text" },
        { k: "stepsText", label: "Sub-Heading", kind: "text", full: true },
        { k: "steps", label: "Steps (Numbered In This Order)", kind: "tiles", itemLabel: "Step", full: true },
      ] },
      { title: "Why Selah Tiles", fields: [
        { k: "whyEyebrow", label: "Small Gold Label", kind: "text" },
        { k: "whyTitle", label: "Heading", kind: "text" },
        { k: "why", label: "Tiles", kind: "tiles", itemLabel: "Tile", tile: { icon: true }, full: true },
      ] },
      { title: "Common Questions", hint: "Questions and answers can appear directly in Google results.", fields: [
        { k: "faqTitle", label: "Heading", kind: "text" },
        { k: "faqs", label: "Questions", kind: "faqs", full: true },
      ] },
    ],
  },
  about: {
    title: "About Page", sub: "Your story, who you help and how you work.", path: "/about",
    sections: [
      seo("/about"),
      { title: "Top Banner", fields: [
        { k: "heroTitle", label: "Headline", kind: "text", full: true },
        { k: "heroText", label: "Intro Paragraph", kind: "textarea", full: true },
      ] },
      { title: "Our Story", fields: [
        { k: "storyEyebrow", label: "Small Gold Label", kind: "text" },
        { k: "storyTitle", label: "Heading", kind: "text" },
        { k: "story", label: "Story", kind: "markdown", full: true },
      ] },
      { title: "Meet The Founder", hint: "This section stays hidden until the bio has text.", fields: [
        { k: "founderName", label: "Name", kind: "text" },
        { k: "founderTitle", label: "Title", kind: "text" },
        { k: "founderBio", label: "Bio", kind: "markdown", full: true },
      ] },
      { title: "Who We Help", fields: [
        { k: "whoTitle", label: "Heading", kind: "text", full: true },
        { k: "whoText", label: "Paragraph", kind: "textarea", full: true },
        { k: "whoList", label: "Check-Mark List", kind: "list", itemLabel: "Item", full: true },
      ] },
      { title: "How We Work Tiles", fields: [
        { k: "valuesTitle", label: "Heading", kind: "text" },
        { k: "values", label: "Tiles", kind: "tiles", itemLabel: "Tile", tile: { icon: true }, full: true },
      ] },
    ],
  },
  local: {
    title: "Chattanooga Page", sub: "Your local landing page. This is the main page Google uses for “business consultant Chattanooga” searches.", path: "/business-consultant-chattanooga-tn",
    sections: [
      seo("/business-consultant-chattanooga-tn"),
      { title: "Top Banner", fields: [
        { k: "heroTitle", label: "Headline", kind: "text", full: true },
        { k: "heroText", label: "Intro Paragraph", kind: "textarea", full: true },
      ] },
      { title: "Main Article", hint: "Longer, helpful text ranks better. Mention local places and the problems you solve.", fields: [
        { k: "body", label: "Article", kind: "markdown", full: true },
      ] },
      { title: "Industries", fields: [
        { k: "industriesTitle", label: "Heading", kind: "text" },
        { k: "industriesText", label: "Sub-Heading", kind: "text" },
        { k: "industries", label: "Industry Tiles", kind: "tiles", itemLabel: "Industry", full: true },
      ] },
      { title: "Common Questions", fields: [{ k: "faqs", label: "Questions", kind: "faqs", full: true }] },
    ],
  },
  settings: {
    title: "Site Settings", sub: "Contact details, service area and the call-to-action band at the bottom of every page.", path: "/",
    sections: [
      { title: "Business Details", hint: "Shown in the footer and given to Google as your business information.", fields: [
        { k: "businessName", label: "Business Name", kind: "text" },
        { k: "tagline", label: "Tagline", kind: "text" },
        { k: "email", label: "Email", kind: "text" },
        { k: "phone", label: "Phone (Leave Blank To Hide)", kind: "text" },
        { k: "city", label: "City", kind: "text" },
        { k: "region", label: "State (2 Letters)", kind: "text" },
        { k: "regionName", label: "State (Full Name)", kind: "text" },
        { k: "contactName", label: "Your Name (Contact Card)", kind: "text" },
        { k: "contactTitle", label: "Your Title (Contact Card)", kind: "text" },
        { k: "contactNote", label: "Save Contact Note", kind: "textarea", full: true, hint: "The short description saved with your details when a visitor taps Save Contact in the website header." },
      ] },
      { title: "Service Area", hint: "Towns and regions you serve. Shown on the site and sent to Google.", fields: [
        { k: "serviceAreas", label: "Areas", kind: "list", itemLabel: "Area", full: true },
      ] },
      { title: "Links", hint: "Adding your Google Business Profile and LinkedIn links helps Google connect them to your website.", fields: [
        { k: "googleBusinessUrl", label: "Google Business Profile Link", kind: "url", full: true },
        { k: "linkedinUrl", label: "LinkedIn Company Page Link", kind: "url", full: true },
        { k: "bookingUrl", label: "Scheduling Link (Microsoft Bookings, Calendly…)", kind: "url", full: true, hint: "When set, people can pick a time right after sending the consultation form." },
      ] },
      { title: "Bottom Call-To-Action Band", fields: [
        { k: "ctaEyebrow", label: "Small Gold Label", kind: "text" },
        { k: "ctaButton", label: "Button Text", kind: "text" },
        { k: "ctaTitle", label: "Heading", kind: "text", full: true },
        { k: "ctaText", label: "Paragraph", kind: "textarea", full: true },
      ] },
    ],
  },
};

export const SERVICE_SECTIONS: SectionSpec[] = [
  { title: "Service Card", hint: "Shown on the Services page and the service's own page.", fields: [
    { k: "name", label: "Service Name", kind: "text" },
    { k: "icon", label: "Icon", kind: "icon" },
    { k: "duration", label: "Timeline", kind: "text" },
    { k: "pricing", label: "Pricing Line", kind: "text" },
    { k: "summary", label: "One-Sentence Summary", kind: "textarea", full: true },
    { k: "bestFor", label: "Best For", kind: "textarea", full: true },
    { k: "outcomes", label: "What You Get", kind: "list", itemLabel: "Outcome", full: true },
    { k: "deliverables", label: "Deliverables", kind: "list", itemLabel: "Deliverable", full: true },
    { k: "tag", label: "Photo Label (Home Page Card)", kind: "text" },
    { k: "photo", label: "Photo (Home Page Card)", kind: "text", hint: "A photo file on the website, e.g. /photos/bills.jpg" },
    { k: "lookAt", label: "What We Look At (Home Page Card)", kind: "list", itemLabel: "Item", full: true },
    { k: "howItWorks", label: "How It Works (Home Page Card)", kind: "list", itemLabel: "Step", full: true },
    { k: "visible", label: "Show On Website", kind: "bool" },
  ] },
  { title: "Service Page Article", hint: "The main text on this service's own page. Aim for 300+ words using the phrases people search for.", fields: [
    { k: "body", label: "Article", kind: "markdown", full: true },
  ] },
  { title: "Common Questions", fields: [{ k: "faqs", label: "Questions", kind: "faqs", full: true }] },
  { title: "Google Listing", hint: "Include the service and “Chattanooga” in the title.", fields: [
    { k: "seoTitle", label: "Search Title", kind: "seoTitle", full: true },
    { k: "seoDescription", label: "Search Description", kind: "seoDescription", full: true },
  ] },
];

export const INQUIRY_STATUSES = ["New", "Contacted", "Scheduled", "Proposal Sent", "Won", "Not A Fit"] as const;
export const INQUIRY_PILL: Record<string, string> = {
  New: "p-gold", Contacted: "p-info", Scheduled: "p-vio", "Proposal Sent": "p-att", Won: "p-done", "Not A Fit": "p-mute",
};

export type Inquiry = {
  id: string; created_at: string; name: string; email: string; phone: string | null; company: string | null; job_title: string | null;
  company_size: string | null; interests: string[]; challenge: string | null; preferred_times: string | null; how_heard: string | null;
  status: string; internal_notes: string | null; company_id: string | null; contact_id: string | null;
};
export type BlogPost = {
  id: string; slug: string; title: string; excerpt: string | null; content_md: string; category: string | null; author: string;
  read_minutes: number | null; published: boolean; published_at: string | null; created_at: string; updated_at: string;
};

export const slugify = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "").replace(/&/g, " and ").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 80);
export const readMinutes = (md: string) => Math.max(1, Math.round((md.trim().split(/\s+/).filter(Boolean).length || 0) / 220));
