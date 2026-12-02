/**
 * Colors for the installed app (home-screen icon splash, phone status bar, window title bar).
 * The app manifest and browser meta tags can't read CSS variables, so these mirror tokens.css:
 * navy = --sl-navy, light = --sl-bg in light mode. Change both places together.
 */
export const APP_COLORS = { navy: "#111A2E", light: "#F4F4F4" } as const;
