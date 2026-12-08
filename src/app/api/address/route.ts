import { NextResponse } from "next/server";
import { getSessionProfile } from "@/lib/supabase/server";
import { formatState, formatZip } from "@/lib/format";
import { appUrl } from "@/lib/company";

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
  const biz = (url.searchParams.get("biz") ?? "").trim();
  const bizPlace = url.searchParams.get("bizPlace");
  const key = (process.env.GOOGLE_MAPS_API_KEY || process.env.Google_Maps_Api_Key || "").trim();
  try {
    if (biz || bizPlace) {
      // Business lookup needs Google; say so plainly if it can't run.
      if (!key) return NextResponse.json({ error: "No Google key is set up for the portal (GOOGLE_MAPS_API_KEY in Vercel)." }, { status: 400 });
      try {
        return NextResponse.json(bizPlace ? await businessDetails(bizPlace, key) : await businessSearch(biz, key));
      } catch (e) {
        const why = e instanceof GoogleError ? e.message : "Google did not answer.";
        console.error("[address] Google business lookup failed:", why);
        return NextResponse.json({ error: why }, { status: 502 });
      }
    }
    if (key && place) return NextResponse.json(await googleDetails(place, key));
    if (q.length < 3) return NextResponse.json([]);
    if (!key) return NextResponse.json(await censusSearch(q));
    try {
      return NextResponse.json(await googleSearch(q, key));
    } catch (e) {
      // Google refused (key restricted, API not turned on, billing off…). Say why, and fall back to the Census lookup.
      const why = e instanceof GoogleError ? e.message : "Google did not answer.";
      console.error("[address] Google lookup failed:", why);
      return NextResponse.json(await censusSearch(q).catch(() => []), { headers: { "X-Lookup-Problem": encodeURIComponent(why) } });
    }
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

class GoogleError extends Error {}

/** Headers for Google. Referer lets keys that are limited to "websites" (portal domain) still work from the server. */
const gHeaders = (key: string, extra: Record<string, string> = {}) => ({ "X-Goog-Api-Key": key, Referer: `${appUrl()}/`, ...extra });

async function googleJson<T>(r: Response): Promise<T> {
  const j = (await r.json().catch(() => ({}))) as T & { error?: { message?: string; status?: string } };
  if (!r.ok || j.error) throw new GoogleError(explain(j.error?.message ?? `Google returned ${r.status}.`));
  return j;
}

/** Plain-language reason for the most common key problems. */
function explain(m: string): string {
  if (/referer|referrer/i.test(m)) return `Your Google key only allows certain websites. Add ${new URL(appUrl()).host}/* to its website list, or set Application Restrictions to None. (${m})`;
  if (/not been used|disabled|SERVICE_DISABLED|not enabled/i.test(m)) return `"Places API (New)" is not turned on for this Google key. Enable it in Google Cloud → APIs & Services → Library. (${m})`;
  if (/billing/i.test(m)) return `Google needs a billing account on this project before lookups work. (${m})`;
  if (/API_KEY_INVALID|key not valid/i.test(m)) return `Google says the key is not valid. Re-copy it into Vercel and redeploy. (${m})`;
  if (/blocked|restrict/i.test(m)) return `Your Google key's API restrictions block Places API (New). Add it to the key's allowed APIs. (${m})`;
  return m;
}

async function googleSearch(q: string, key: string): Promise<AddressSuggestion[]> {
  const r = await fetch("https://places.googleapis.com/v1/places:autocomplete", {
    method: "POST",
    headers: gHeaders(key, { "Content-Type": "application/json" }),
    // Favor results near Chattanooga (Selah's home base) without excluding the rest of the US.
    body: JSON.stringify({ input: q, includedRegionCodes: ["us"], locationBias: { circle: { center: { latitude: 35.0456, longitude: -85.3097 }, radius: 50000 } } }),
  });
  const j = await googleJson<{ suggestions?: { placePrediction?: { placeId: string; structuredFormat?: { mainText?: { text: string }; secondaryText?: { text: string } } } }[] }>(r);
  return (j.suggestions ?? []).filter((s) => s.placePrediction).map((s) => ({
    id: s.placePrediction!.placeId,
    label: s.placePrediction!.structuredFormat?.mainText?.text ?? "",
    sub: s.placePrediction!.structuredFormat?.secondaryText?.text,
  }));
}

async function googleDetails(id: string, key: string): Promise<AddressSuggestion> {
  const r = await fetch(`https://places.googleapis.com/v1/places/${encodeURIComponent(id)}`, { headers: gHeaders(key, { "X-Goog-FieldMask": "addressComponents" }) });
  const j = await googleJson<{ addressComponents?: { longText: string; shortText: string; types: string[] }[] }>(r);
  const get = (t: string, short = false) => { const c = j.addressComponents?.find((x) => x.types.includes(t)); return c ? (short ? c.shortText : c.longText) : ""; };
  const address1 = [get("street_number"), get("route", true)].filter(Boolean).join(" ");
  return { id, label: address1, address1, city: get("locality") || get("sublocality") || get("postal_town"), state: get("administrative_area_level_1", true), postal_code: get("postal_code") };
}

/** A business found on Google, ready to fill a company form. */
export type BusinessDetails = {
  place_id: string; name: string; phone: string; website: string; category: string;
  address1: string; city: string; state: string; postal_code: string; full_address: string;
  maps_url: string; rating: number | null; review_count: number | null; hours: string[]; status: string;
};

async function businessSearch(q: string, key: string): Promise<AddressSuggestion[]> {
  if (q.length < 3) return [];
  const r = await fetch("https://places.googleapis.com/v1/places:autocomplete", {
    method: "POST",
    headers: gHeaders(key, { "Content-Type": "application/json" }),
    body: JSON.stringify({ input: q, includedPrimaryTypes: ["establishment"], includedRegionCodes: ["us"], locationBias: { circle: { center: { latitude: 35.0456, longitude: -85.3097 }, radius: 50000 } } }),
  });
  const j = await googleJson<{ suggestions?: { placePrediction?: { placeId: string; structuredFormat?: { mainText?: { text: string }; secondaryText?: { text: string } } } }[] }>(r);
  return (j.suggestions ?? []).filter((s) => s.placePrediction).map((s) => ({
    id: s.placePrediction!.placeId,
    label: s.placePrediction!.structuredFormat?.mainText?.text ?? "",
    sub: s.placePrediction!.structuredFormat?.secondaryText?.text,
  }));
}

const BIZ_FIELDS = ["id", "displayName", "formattedAddress", "addressComponents", "nationalPhoneNumber", "websiteUri", "primaryTypeDisplayName", "googleMapsUri", "rating", "userRatingCount", "regularOpeningHours.weekdayDescriptions", "businessStatus"].join(",");

async function businessDetails(id: string, key: string): Promise<BusinessDetails> {
  const r = await fetch(`https://places.googleapis.com/v1/places/${encodeURIComponent(id)}`, { headers: gHeaders(key, { "X-Goog-FieldMask": BIZ_FIELDS }) });
  const j = await googleJson<{
    id?: string; displayName?: { text: string }; formattedAddress?: string; addressComponents?: { longText: string; shortText: string; types: string[] }[];
    nationalPhoneNumber?: string; websiteUri?: string; primaryTypeDisplayName?: { text: string }; googleMapsUri?: string;
    rating?: number; userRatingCount?: number; regularOpeningHours?: { weekdayDescriptions?: string[] }; businessStatus?: string;
  }>(r);
  const get = (t: string, short = false) => { const c = j.addressComponents?.find((x) => x.types.includes(t)); return c ? (short ? c.shortText : c.longText) : ""; };
  const site = (j.websiteUri ?? "").replace(/^https?:\/\//i, "").replace(/^www\./i, "").replace(/\/.*$/, "");
  return {
    place_id: j.id ?? id, name: j.displayName?.text ?? "", phone: j.nationalPhoneNumber ?? "", website: site,
    category: j.primaryTypeDisplayName?.text ?? "",
    address1: [get("street_number"), get("route", true)].filter(Boolean).join(" "),
    city: get("locality") || get("sublocality") || get("postal_town"), state: get("administrative_area_level_1", true), postal_code: get("postal_code"),
    full_address: j.formattedAddress ?? "", maps_url: j.googleMapsUri ?? "",
    rating: j.rating ?? null, review_count: j.userRatingCount ?? null,
    hours: (j.regularOpeningHours?.weekdayDescriptions ?? []).map((h) => h.replace(/\u2009|\u202f/g, " ")),
    status: j.businessStatus ?? "",
  };
}
