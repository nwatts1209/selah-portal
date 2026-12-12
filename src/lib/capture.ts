/**
 * Quick Capture: read a handwritten (Scribble) or typed note and suggest what it links to:
 * a contact, a company, that company's open engagement, a due date and a dollar amount.
 * Pure functions so they can be tested and run on the iPad as you write.
 */

export type CapContact = { id: string; first_name: string; last_name: string | null; company_id: string | null };
export type CapCompany = { id: string; name: string; dba?: string | null; aliases?: string[] | null; deleted_at?: string | null };
export type CapEngagement = { id: string; company_id: string; name: string; stage: string; updated_at?: string | null; created_at?: string | null };

export type CaptureLinks = {
  contactId: string | null;
  companyId: string | null;
  engagementId: string | null;
  /** yyyy-mm-dd */
  due: string | null;
  amount: number | null;
  /** "mo" or "yr" when the note said "/mo", "a month", "/yr", "a year". */
  per: "mo" | "yr" | null;
};

const norm = (s: string) => s.toLowerCase().replace(/[’']/g, "").replace(/[^a-z0-9$&]+/g, " ").trim();
/** Whole-word (or whole-phrase) match inside an already normalized text. */
const has = (text: string, phrase: string) => !!phrase && ` ${text} `.includes(` ${phrase} `);
/** Words that are too common to stand for a company on their own. */
const COMMON = new Set(["the", "and", "group", "company", "inc", "llc", "co", "services", "service", "auto", "home", "homes", "plumbing", "solutions", "partners", "consulting", "corp", "holdings", "enterprises", "systems"]);

/** Names a company goes by: its name, DBA and aliases, plus its first distinctive word ("Ridgeway" for "Ridgeway Auto Group"). */
function companyNames(c: CapCompany): { phrase: string; strong: boolean }[] {
  const full = [c.name, c.dba ?? "", ...(c.aliases ?? [])].map(norm).filter((s) => s.length >= 3);
  const out = full.map((phrase) => ({ phrase, strong: true }));
  const first = norm(c.name).split(" ")[0];
  if (first && first.length >= 4 && !COMMON.has(first)) out.push({ phrase: first, strong: false });
  return out;
}

const DAYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
const SHORT_DAYS: Record<string, number> = { sun: 0, mon: 1, tue: 2, tues: 2, wed: 3, thu: 4, thur: 4, thurs: 4, fri: 5, sat: 6 };
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

/** A due date from words like "today", "tomorrow", "Fri", "next week", "12/19" or "Dec 19". */
export function findDue(text: string, today: Date): string | null {
  const t = norm(text);
  const base = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const plus = (n: number) => iso(new Date(base.getFullYear(), base.getMonth(), base.getDate() + n));
  if (has(t, "today") || has(t, "tonight") || has(t, "eod")) return plus(0);
  if (has(t, "tomorrow") || has(t, "tmrw")) return plus(1);
  if (has(t, "next week")) return plus(((8 - base.getDay()) % 7) || 7); // next Monday
  const md = text.match(/\b(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?\b/);
  if (md) {
    const m = +md[1], d = +md[2];
    if (m >= 1 && m <= 12 && d >= 1 && d <= 31) {
      let y = md[3] ? +md[3] : base.getFullYear(); if (y < 100) y += 2000;
      let dt = new Date(y, m - 1, d);
      if (!md[3] && dt < base) dt = new Date(y + 1, m - 1, d);
      return iso(dt);
    }
  }
  const MON = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
  const mn = t.match(/\b(jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]* (\d{1,2})\b/);
  if (mn) {
    const m = MON.indexOf(mn[1].slice(0, 3)), d = +mn[2];
    let dt = new Date(base.getFullYear(), m, d);
    if (dt < base) dt = new Date(base.getFullYear() + 1, m, d);
    return iso(dt);
  }
  for (const w of t.split(" ")) {
    const day = DAYS.indexOf(w) >= 0 ? DAYS.indexOf(w) : SHORT_DAYS[w];
    if (day !== undefined && day >= 0) return plus(((day - base.getDay() + 7) % 7) || 7); // the next one, never today
  }
  return null;
}

/** A dollar amount ("$500", "$1.2k", "500/mo"), and whether it is per month or per year. */
export function findAmount(text: string): { amount: number | null; per: "mo" | "yr" | null } {
  const m = text.match(/\$\s?(\d[\d,]*(?:\.\d+)?)\s?(k|K)?|(\d[\d,]*(?:\.\d+)?)\s?(k|K)?\s?(?=\/\s?(?:mo|month|yr|year))/);
  if (!m) return { amount: null, per: null };
  const n = parseFloat((m[1] ?? m[3]).replace(/,/g, "")) * ((m[2] ?? m[4]) ? 1000 : 1);
  const after = text.slice((m.index ?? 0) + m[0].length, (m.index ?? 0) + m[0].length + 14).toLowerCase();
  const per = /^\s?(\/\s?(mo|month)|a month|per month|monthly)/.test(after) ? "mo" : /^\s?(\/\s?(yr|year)|a year|per year|yearly|annually)/.test(after) ? "yr" : null;
  return { amount: Number.isFinite(n) ? n : null, per };
}

/** Everything a note links to. A contact found brings their company; a company brings its open engagement. */
export function suggestLinks(text: string, data: { contacts: CapContact[]; companies: CapCompany[]; engagements: CapEngagement[] }, today = new Date()): CaptureLinks {
  const t = norm(text);
  const live = data.companies.filter((c) => !c.deleted_at);

  // Company: a full name/DBA/alias wins; a first distinctive word counts only if exactly one company has it.
  let companyId: string | null = null;
  const strong = live.filter((c) => companyNames(c).some((n) => n.strong && has(t, n.phrase)));
  if (strong.length) companyId = strong.sort((a, b) => b.name.length - a.name.length)[0].id;
  else {
    const weak = live.filter((c) => companyNames(c).some((n) => !n.strong && has(t, n.phrase)));
    if (weak.length === 1) companyId = weak[0].id;
  }

  // Contact: full name anywhere, or a first name that is unique (inside the company found, if any).
  let contactId: string | null = null;
  const full = data.contacts.filter((c) => c.last_name && has(t, norm(`${c.first_name} ${c.last_name}`)));
  if (full.length) contactId = (full.find((c) => c.company_id === companyId) ?? full[0]).id;
  else {
    const pool = companyId ? data.contacts.filter((c) => c.company_id === companyId) : data.contacts;
    const firsts = pool.filter((c) => norm(c.first_name).length >= 3 && has(t, norm(c.first_name)));
    if (firsts.length === 1) contactId = firsts[0].id;
  }
  if (contactId && !companyId) companyId = data.contacts.find((c) => c.id === contactId)?.company_id ?? null;

  // Engagement: named in the note, else the company's most recent open one.
  let engagementId: string | null = null;
  const named = data.engagements.filter((e) => norm(e.name).length >= 4 && has(t, norm(e.name)) && (!companyId || e.company_id === companyId));
  if (named.length) engagementId = named[0].id;
  else if (companyId) {
    const open = data.engagements.filter((e) => e.company_id === companyId && e.stage !== "Closed" && e.stage !== "Lead")
      .sort((a, b) => String(b.updated_at ?? b.created_at ?? "").localeCompare(String(a.updated_at ?? a.created_at ?? "")));
    engagementId = open[0]?.id ?? null;
  }
  if (engagementId && !companyId) companyId = data.engagements.find((e) => e.id === engagementId)?.company_id ?? null;

  const { amount, per } = findAmount(text);
  return { contactId, companyId, engagementId, due: findDue(text, today), amount, per };
}
