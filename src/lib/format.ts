/** Normalizers applied when a form is saved, so data is stored in one consistent format. */

export function formatPhone(raw: string): string {
  const s = raw.trim();
  if (!s) return "";
  const extMatch = s.match(/(?:x|ext\.?|extension|#)\s*(\d+)\s*$/i);
  const body = extMatch ? s.slice(0, extMatch.index) : s;
  let d = body.replace(/\D/g, "");
  if (d.length === 11 && d.startsWith("1")) d = d.slice(1);
  if (d.length !== 10) return s; // leave international or partial numbers as typed
  return `(${d.slice(0, 3)}) ${d.slice(3, 6)}-${d.slice(6)}${extMatch ? ` x${extMatch[1]}` : ""}`;
}

export function formatEin(raw: string): string {
  const s = raw.trim(); const d = s.replace(/\D/g, "");
  return d.length === 9 ? `${d.slice(0, 2)}-${d.slice(2)}` : s;
}

export function formatZip(raw: string): string {
  const s = raw.trim(); const d = s.replace(/\D/g, "");
  if (d.length === 5) return d;
  if (d.length === 9) return `${d.slice(0, 5)}-${d.slice(5)}`;
  return s;
}

const STATES: Record<string, string> = {
  alabama: "AL", alaska: "AK", arizona: "AZ", arkansas: "AR", california: "CA", colorado: "CO", connecticut: "CT", delaware: "DE",
  "district of columbia": "DC", florida: "FL", georgia: "GA", hawaii: "HI", idaho: "ID", illinois: "IL", indiana: "IN", iowa: "IA",
  kansas: "KS", kentucky: "KY", louisiana: "LA", maine: "ME", maryland: "MD", massachusetts: "MA", michigan: "MI", minnesota: "MN",
  mississippi: "MS", missouri: "MO", montana: "MT", nebraska: "NE", nevada: "NV", "new hampshire": "NH", "new jersey": "NJ",
  "new mexico": "NM", "new york": "NY", "north carolina": "NC", "north dakota": "ND", ohio: "OH", oklahoma: "OK", oregon: "OR",
  pennsylvania: "PA", "rhode island": "RI", "south carolina": "SC", "south dakota": "SD", tennessee: "TN", texas: "TX", utah: "UT",
  vermont: "VT", virginia: "VA", washington: "WA", "west virginia": "WV", wisconsin: "WI", wyoming: "WY", "puerto rico": "PR",
};
export function formatState(raw: string): string {
  const s = raw.trim();
  if (!s) return "";
  if (/^[a-z]{2}$/i.test(s)) return s.toUpperCase();
  return STATES[s.toLowerCase()] ?? s;
}

/** Bare domain: lowercase, no protocol, no "www.", no path. */
export function formatDomain(raw: string): string {
  return raw.trim().toLowerCase().replace(/^https?:\/\//, "").replace(/^www\./, "").replace(/\/.*$/, "");
}

export function formatUrl(raw: string): string {
  const s = raw.trim();
  if (!s) return "";
  return /^https?:\/\//i.test(s) ? s : `https://${s}`;
}

export const formatEmail = (raw: string) => raw.trim().toLowerCase();

/** Title-case words for names and cities typed in all-lowercase or ALL CAPS. */
export function tidyCase(raw: string): string {
  const s = raw.trim().replace(/\s+/g, " ");
  if (s !== s.toLowerCase() && s !== s.toUpperCase()) return s; // respect mixed case the user typed
  return s.toLowerCase().replace(/\b([a-z])/g, (m) => m.toUpperCase());
}

export type FormatKind = "phone" | "ein" | "zip" | "state" | "domain" | "url" | "email" | "tidy";
/** One place that applies the standard format for a field kind. Used by every form and by display code. */
export function formatAs(kind: FormatKind | undefined, raw: string | null | undefined): string {
  const x = String(raw ?? "");
  if (!x.trim() || !kind) return x.trim();
  switch (kind) {
    case "phone": return formatPhone(x);
    case "ein": return formatEin(x);
    case "zip": return formatZip(x);
    case "state": return formatState(x);
    case "domain": return formatDomain(x);
    case "url": return formatUrl(x);
    case "email": return formatEmail(x);
    case "tidy": return tidyCase(x);
  }
}
/** Website shown on paper/screens without the https:// prefix. */
export const displayUrl = (raw: string | null | undefined) => String(raw ?? "").trim().replace(/^https?:\/\//i, "").replace(/\/$/, "");
