/** Map helpers for the left-rail map on company and contact pages (client-safe: no key here). */

/** One-line address from its parts, skipping blanks. */
export const addressLine = (parts: (string | null | undefined)[]) => parts.map((x) => (x ?? "").trim()).filter(Boolean).join(", ");

/** Opens the address in Google Maps (new tab). */
export const mapLink = (address: string) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`;

/** Map picture served by the portal (`/api/map`), which adds the key on the server. Fails (404) when no key is set up. */
export const mapImageSrc = (address: string) => `/api/map?q=${encodeURIComponent(address)}`;
