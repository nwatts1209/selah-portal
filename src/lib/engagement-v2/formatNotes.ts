/**
 * "Features & Notes" formatter for saved calculations. Plain code, no AI: turns text pasted from a carrier's web page,
 * a quote email or a PDF into a clean bullet list. Pure and deterministic (same input → same list), so it's easy to test.
 *
 * What it does:
 *  - splits on line breaks and inline bullets (•, ·, ▪, -, *, ;, "1)", "2.")
 *  - strips web junk ("Learn more ›", "Shop now", "*Terms apply"), emoji, check marks and arrows
 *  - fixes spacing (around punctuation, inside parentheses, doubled spaces), "i" → "I", doubled words ("the the")
 *  - normalizes units and prices ("50gb" → "50 GB", "$35 / line" → "$35/line", "$ 35" → "$35")
 *  - capitalizes the first letter, and ends full sentences with a period while short fragments get none
 *  - drops empty and duplicate items (case- and punctuation-insensitive)
 */

/** Phrases copied from web pages that are never a feature. */
const JUNK = [
  "learn more", "read more", "see more", "show more", "see details", "view details", "more details", "details", "shop now", "buy now", "order now",
  "add to cart", "compare plans", "compare", "click here", "tap here", "see terms", "terms apply", "terms and conditions apply", "restrictions apply",
  "see full terms", "get started", "sign up", "select", "choose plan", "back to top",
];
const JUNK_RE = new RegExp(`(?:^|\\s|\\()\\*?(?:${JUNK.map((j) => j.replace(/ /g, "\\s+")).join("|")})\\*?\\s*[›»>→▸▶]*(?=$|[\\s.,;:)!])`, "gi");
const JUNK_ONLY = new RegExp(`^(?:${JUNK.map((j) => j.replace(/ /g, "\\s+")).join("|")})$`, "i");

/** Emoji, pictographs, dingbat checks/crosses, arrows, variation selectors, zero-width joiners. */
const EMOJI = /[\p{Extended_Pictographic}\u{1F1E6}-\u{1F1FF}\u{1F3FB}-\u{1F3FF}︎️​-‍⁠⃣]/gu;
const MARKS = /[✓✔✗✘☐☑☒›»→←▸▶►▹◂◀]/g;

/** Bullets that start an item (removed) or sit inline between items (split). */
const LEAD = /^\s*(?:[•·▪◦‣●○■□◆◇–—*>+-]+|\(?\d{1,2}[).]|\(?[a-z][)]|[ivx]{1,4}[).])\s+/i;
const INLINE_SPLIT = /\s*(?:[•▪◦‣●○■□◆◇]|\s[·|]\s|;|\s[–—-]\s|\s\*\s|\s\(?\d{1,2}\)\s)\s*/;

/** Units written in their usual form. */
const UNITS: [RegExp, string][] = [
  [/(\d)\s*(?:gb|gig|gigs)\b/gi, "$1 GB"], [/(\d)\s*mb\b/gi, "$1 MB"], [/(\d)\s*tb\b/gi, "$1 TB"], [/(\d)\s*kb\b/gi, "$1 KB"],
  [/(\d)\s*gbps\b/gi, "$1 Gbps"], [/(\d)\s*mbps\b/gi, "$1 Mbps"], [/(\d)\s*ghz\b/gi, "$1 GHz"],
  [/\b([345])g\b/gi, "$1G"], [/\blte\b/gi, "LTE"], [/\buhd\b/gi, "UHD"], [/\bhd\b/gi, "HD"], [/\bsd\b/gi, "SD"],
  [/\bwi-?fi\b/gi, "Wi-Fi"], [/\bvoip\b/gi, "VoIP"], [/\bpci\b/gi, "PCI"], [/\bsms\b/gi, "SMS"], [/\bmms\b/gi, "MMS"], [/\bvpn\b/gi, "VPN"],
];

/** Words that make a run of words a sentence rather than a label. */
const VERBS = /\b(is|are|was|were|be|been|has|have|had|includes?|included|comes?|gets?|lets?|allows?|requires?|needs?|can|will|would|should|must|may|works?|keeps?|offers?|provides?|charges?|costs?|pays?|renews?|ends?|starts?|applies|means)\b/i;

const collapse = (s: string) => s.replace(/\s+/g, " ").trim();

/** Tidies one item. Returns "" when nothing useful is left. */
export function cleanItem(input: string): string {
  let s = input.replace(EMOJI, " ").replace(MARKS, " ");
  s = s.replace(JUNK_RE, " ");
  s = collapse(s);
  // Leading bullets / numbering (repeat: "• 1) text").
  for (let i = 0; i < 3 && LEAD.test(s); i++) s = s.replace(LEAD, "");
  s = s.replace(/^[\s.,;:!?*•·-]+/, "");
  // Footnote stars and superscript markers stuck to words ("Unlimited*", "data¹").
  s = s.replace(/([\w)])\*+(?=\s|$|[.,;:])/g, "$1").replace(/[¹²³⁴⁵⁶⁷⁸⁹⁰†‡]+/g, "");
  // Prices: "$ 35" → "$35", "35$" → "$35", "$35 / line" → "$35/line", "/ mo" → "/mo", "per month" stays.
  s = s.replace(/\$\s+(?=\d)/g, "$").replace(/\b(\d[\d,]*(?:\.\d+)?)\s?\$/g, "$$$1");
  s = s.replace(/(\d)\s*\/\s*([a-z]{1,6})\b/gi, (_, d: string, u: string) => `${d}/${u.toLowerCase()}`);
  s = s.replace(/\b(mo|month|line|user|seat|yr|year)\s*\/\s*([a-z]{1,6})\b/gi, "$1/$2");
  // Units.
  for (const [re, to] of UNITS) s = s.replace(re, to);
  // Spacing around punctuation.
  s = s.replace(/\s+([,.;:!?%)])/g, "$1").replace(/([(])\s+/g, "$1");
  s = s.replace(/([,;:])(?=[A-Za-z$(])/g, "$1 ");           // "fast,reliable" → "fast, reliable" (keeps 1,000 and 10:30)
  s = s.replace(/([.!?])(?=[A-Z][a-z])/g, "$1 ");             // "done.Next" → "done. Next"
  s = s.replace(/(\S)\(/g, "$1 (").replace(/\)(?=[A-Za-z0-9$])/g, ") ");
  s = s.replace(/([!?.]){2,}/g, "$1").replace(/,{2,}/g, ",");
  // "i" on its own is "I" (also i'm, i've, i'll, i'd).
  s = s.replace(/\bi\b(?=$|[\s'’.,;:!?])/g, "I");
  // Doubled words: "the the" → "the" (numbers too: "2 2 lines" is almost always a paste slip).
  s = s.replace(/\b([A-Za-z]+|\d+)(?:\s+\1\b)+/gi, "$1");
  s = collapse(s).replace(/^[,.;:]+|[,;:]+$/g, "").trim();
  if (!s || !/[A-Za-z0-9]/.test(s) || JUNK_ONLY.test(s.replace(/[.!?]+$/, ""))) return "";
  // Capitalize the first letter (leave "$35" and "5G" alone; keep "iPhone"-style brand words).
  s = s.replace(/^([a-z])(?![A-Z])/, (c) => c.toUpperCase());
  return endPunctuation(s);
}

/** No period on short fragments, a period on full sentences, and "!" / "?" kept as written. */
export function endPunctuation(s: string): string {
  if (/[!?]$/.test(s)) return s;
  const hadPeriod = /\.$/.test(s) && !/\b(?:etc|inc|ltd|co|corp|jr|sr|vs|approx|e\.g|i\.e)\.$/i.test(s);
  const bare = s.replace(/[.\s]+$/, "");
  if (/\b(?:etc|inc|ltd|co|corp|jr|sr|vs|approx)\.$/i.test(s)) return s;
  const words = bare.split(/\s+/).filter((w) => /[A-Za-z]/.test(w)).length;
  const sentence = words >= 9 || (words >= 5 && (hadPeriod || VERBS.test(bare))) || /[.!?]\s+[A-Z]/.test(bare);
  return sentence ? `${bare}.` : bare;
}

/** Key used to spot duplicates: lowercase letters and digits only. */
export const itemKey = (s: string) => s.toLowerCase().replace(/[^a-z0-9$]+/g, "");

/** Splits pasted text into rough items (before cleaning). */
export function splitItems(raw: string): string[] {
  const text = (raw ?? "").replace(/\r\n?/g, "\n").replace(/ /g, " ").replace(/\t/g, " ");
  const out: string[] = [];
  for (const line of text.split("\n")) {
    // A bullet or numbered marker in the middle of a line starts a new item.
    const parts = line.replace(/\s(\d{1,2})[).]\s(?=[A-Za-z$])/g, "\n$1) ").split("\n").flatMap((p) => p.split(INLINE_SPLIT));
    for (const p of parts) if (p && p.trim()) out.push(p);
  }
  return out;
}

/** Pasted text → clean, de-duplicated bullet list. */
export function formatNotes(raw: string | null | undefined): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const part of splitItems(raw ?? "")) {
    const item = cleanItem(part);
    if (!item) continue;
    const k = itemKey(item);
    if (!k || seen.has(k)) continue;
    seen.add(k);
    out.push(item);
  }
  return out;
}

/** Edited list (one item per line in a textarea) → clean list, keeping the person's wording but tidying it the same way. */
export const listFromText = (text: string) => formatNotes(text);
export const listToText = (list: string[]) => list.join("\n");
