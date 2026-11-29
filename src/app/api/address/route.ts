import { NextResponse } from "next/server";
import { getSessionProfile } from "@/lib/supabase/server";
import { formatState, formatZip } from "@/lib/format";

/**
 * Address lookup. Uses Google Places autocomplete when GOOGLE_MAPS_API_KEY is set,
 * otherwise the free US Census Bureau geocoder, which verifies full street addresses
 * (it needs the city/state or ZIP and does not suggest as you type). Signed-in admins only.
 */
export type AddressSuggestion = { id: string; label: string; sub?: string; address1?: string; city?: string; state?: string; postal_code?: string };

const UA = "SelahPortal/1.0 (address autocomplete)";

export async function GET(req: Request) {
  const { profile } = await getSessionProfile();
  if (!profile || !["admin", "staff"].includes(profile.role)) return NextResponse.json({ error: "Not allowed" }, { status: 401 });
  const url = new URL(req.url);
  const q = (url.searchParams.get("q") ?? "").trim();
  const place = url.searchParams.get("place");
  const key = process.env.GOOGLE_MAPS_API_KEY || process.env.Google_Maps_Api_Key;
  try {
    if (key && place) return NextResponse.json(await googleDetails(place, key));
    if (q.length < 3) return NextResponse.json([]);
    return NextResponse.json(key ? await googleSearch(q, key) : await censusSearch(q));
  } catch {
    return NextResponse.json([], { status: 200 });
  }
}

const KEEP_UPPER = new Set(["N", "S", "E", "W", "NE", "NW", "SE", "SW", "PO"]);
const nice = (t: string) => t.toLowerCase().split(" ").map((w) => (KEEP_UPPER.has(w.toUpperCase()) ? w.toUpperCase() : /^\d/.test(w) ? w : w.charAt(0).toUpperCase() + w.slice(1))).join(" ");

async function censusSearch(q: string): Promise<AddressSuggestion[]> {
  // Needs a house number plus a city/state or ZIP to match.
  if (!/^\s*\d+/.test(q) || !(/,/.test(q) || /\b\d{5}\b/.test(q) || q.trim().split(/\s+/).length >= 5)) return [];
  const r = await fetch(`https://geocoding.geo.census.gov/geocoder/locations/onelineaddress?address=${encodeURIComponent(q)}&benchmark=Public_AR_Current&format=json`, { headers: { "User-Agent": UA }, next: { revalidate: 86400 } });
  const j = (await r.json()) as { result?: { addressMatches?: { matchedAddress: string; addressComponents: { city: string; state: string; zip: string } }[] } };
  return (j.result?.addressMatches ?? []).slice(0, 5).map((m, i) => {
    const street = nice(m.matchedAddress.split(",")[0] ?? "");
    const city = nice(m.addressComponents.city ?? "");
    const state = formatState(m.addressComponents.state ?? "");
    const zip = formatZip(m.addressComponents.zip ?? "");
    return { id: `c${i}`, label: street, sub: `${[city, state].filter(Boolean).join(", ")} ${zip} · Verified Address`.trim(), address1: street, city, state, postal_code: zip };
  });
}

async function googleSearch(q: string, key: string): Promise<AddressSuggestion[]> {
  const r = await fetch("https://places.googleapis.com/v1/places:autocomplete", {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Goog-Api-Key": key },
    // Favor results near Chattanooga (Selah's home base) without excluding the rest of the US.
    body: JSON.stringify({ input: q, includedRegionCodes: ["us"], locationBias: { circle: { center: { latitude: 35.0456, longitude: -85.3097 }, radius: 50000 } } }),
  });
  const j = (await r.json()) as { suggestions?: { placePrediction?: { placeId: string; structuredFormat?: { mainText?: { text: string }; secondaryText?: { text: string } } } }[] };
  return (j.suggestions ?? []).filter((s) => s.placePrediction).map((s) => ({
    id: s.placePrediction!.placeId,
    label: s.placePrediction!.structuredFormat?.mainText?.text ?? "",
    sub: s.placePrediction!.structuredFormat?.secondaryText?.text,
  }));
}

async function googleDetails(id: string, key: string): Promise<AddressSuggestion> {
  const r = await fetch(`https://places.googleapis.com/v1/places/${encodeURIComponent(id)}`, { headers: { "X-Goog-Api-Key": key, "X-Goog-FieldMask": "addressComponents" } });
  const j = (await r.json()) as { addressComponents?: { longText: string; shortText: string; types: string[] }[] };
  const get = (t: string, short = false) => { const c = j.addressComponents?.find((x) => x.types.includes(t)); return c ? (short ? c.shortText : c.longText) : ""; };
  const address1 = [get("street_number"), get("route", true)].filter(Boolean).join(" ");
  return { id, label: address1, address1, city: get("locality") || get("sublocality") || get("postal_town"), state: get("administrative_area_level_1", true), postal_code: get("postal_code") };
}
