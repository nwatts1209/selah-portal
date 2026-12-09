import "server-only";

/** The portal's Google Maps / Places key (Vercel env). Empty when not set up. Used by address lookup and the rail map. */
export const googleMapsKey = () => (process.env.GOOGLE_MAPS_API_KEY || process.env.Google_Maps_Api_Key || "").trim();
