import { NextResponse } from "next/server";
import { getSessionProfile } from "@/lib/supabase/server";
import { formatState, formatZip } from "@/lib/format";

/**
 * Address autocomplete. Uses Google Places when GOOGLE_MAPS_API_KEY is set,
 * otherwise the free Photon (OpenStreetMap) service. Signed-in admins only.
 */
export type AddressSuggestion = { id: string; label: string; sub?: string; address1?: string; city?: string; state?: string; postal_code?: string };

const UA = "SelahPortal/1.0 (address autocomplete)";

export async function GET(req: Request) {
  const { profile } = await getSessionProfile();
  if (!profile || !["admin", "staff"].includes(profile.role)) return NextResponse.json({ error: "Not allowed" }, { status: 401 });
  const url = new URL(req.url);
  const q = (url.searchParams.get("q") ?? "").trim();
  const place = url.searchParams.get("place");
  const key = process.env.GOOGLE_MAPS_API_KEY;
  try {
    if (key && place) return NextResponse.json(await googleDetails(place, key));
    if (q.length < 3) return NextResponse.json([]);
    return NextResponse.json(key ? await googleSearch(q, key) : await photonSearch(q));
  } catch {
    return NextResponse.json([], { status: 200 });
  }
}

async function photonSearch(q: string): Promise<AddressSuggestion[]> {
  const r = await fetch(`https://photon.komoot.io/api/?q=${encodeURIComponent(q)}&limit=6&lang=en&bbox=-170,15,-60,72`, { headers: { "User-Agent": UA }, next: { revalidate: 3600 } });
  const j = (await r.json()) as { features: { properties: Record<string, string> }[] };
  const seen = new Set<string>();
  return j.features.filter((f) => f.properties.countrycode === "US").map((f, i) => {
    const p = f.properties;
    const street = [p.housenumber, p.street].filter(Boolean).join(" ") || (p.type === "street" ? p.name : "");
    const address1 = street || p.name || "";
    const city = p.city || p.town || p.village || p.district || "";
    const state = formatState(p.state || "");
    const sub = [city, state, p.postcode].filter(Boolean).join(", ");
    const label = p.name && street && p.name !== street ? `${p.name} — ${street}` : address1;
    return { id: `p${i}`, label, sub, address1, city, state, postal_code: p.postcode ? formatZip(p.postcode) : "" };
  }).filter((s) => { const k = `${s.address1}|${s.sub}`; if (!s.address1 || seen.has(k)) return false; seen.add(k); return true; });
}

async function googleSearch(q: string, key: string): Promise<AddressSuggestion[]> {
  const r = await fetch("https://places.googleapis.com/v1/places:autocomplete", {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Goog-Api-Key": key },
    body: JSON.stringify({ input: q, includedRegionCodes: ["us"] }),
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
  const address1 = [get("street_number"), get("route")].filter(Boolean).join(" ");
  return { id, label: address1, address1, city: get("locality") || get("sublocality") || get("postal_town"), state: get("administrative_area_level_1", true), postal_code: get("postal_code") };
}
