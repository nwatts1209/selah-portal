import "./PageLoading.css";

/** Shown the instant a link is tapped, while the next page loads on the server.
 *  Keeps the sidebar in place and draws placeholder tiles so the tap feels answered right away. */
export function PageLoading({ tiles = 6 }: { tiles?: number }) {
  return (
    <div className="pl-wrap" role="status" aria-live="polite" aria-busy="true">
      <span className="pl-sr">Loading…</span>
      <div className="pl-bar" aria-hidden="true" />
      <div className="pl-head" aria-hidden="true">
        <div className="pl-line pl-eyebrow" />
        <div className="pl-line pl-title" />
      </div>
      <div className="pl-grid" aria-hidden="true">
        {Array.from({ length: tiles }, (_, i) => (
          <div key={i} className={`card pl-tile${i === 0 ? " pl-wide" : ""}`}>
            <div className="pl-line pl-t1" />
            <div className="pl-line pl-t2" />
            <div className="pl-line pl-t3" />
          </div>
        ))}
      </div>
    </div>
  );
}
