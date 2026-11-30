/** Selah lion logo. Drawn as a mask so its color follows the theme (gold on navy, deep gold on light). */
export function BrandMark({ size = 36, label = "Selah Consulting" }: { size?: number; label?: string }) {
  return <span className="brandmark" role="img" aria-label={label} style={{ height: size, width: Math.round(size * 0.96) }} />;
}

/** Full stacked logo: lion, SELAH, CONSULTING, tagline. Used on the login page. */
export function BrandLockup({ tagline = "Turn Insight Into Action" }: { tagline?: string }) {
  return (
    <div className="lockup" role="img" aria-label={`Selah Consulting — ${tagline}`}>
      <span className="brandmark lockup-lion" />
      <span className="lockup-name">Selah</span>
      <span className="lockup-sub">Consulting</span>
      <span className="lockup-tag">{tagline}</span>
    </div>
  );
}
