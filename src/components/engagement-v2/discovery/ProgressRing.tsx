/** Small progress ring with "5/6" in the middle (Discovery rail). Gold while in progress, green when done. Text shrinks to stay inside. */
export function ProgressRing({ done, total, size = 38 }: { done: number; total: number; size?: number }) {
  const r = 15, C = 2 * Math.PI * r, p = total ? Math.min(1, done / total) : 0;
  const label = `${done}/${total}`;
  const fs = label.length <= 3 ? 10 : label.length === 4 ? 9 : label.length === 5 ? 7.6 : 6.4;
  return (
    <svg className="dv-ring" viewBox="0 0 38 38" width={size} height={size} role="img" aria-label={`${done} of ${total} answered`}>
      <circle cx="19" cy="19" r={r} fill="none" className="trk" strokeWidth="4" />
      <circle cx="19" cy="19" r={r} fill="none" className={p >= 1 ? "bar done" : "bar"} strokeWidth="4" strokeLinecap="round"
        strokeDasharray={C} strokeDashoffset={C * (1 - p)} transform="rotate(-90 19 19)" style={{ "--full": C } as React.CSSProperties} />
      <text x="19" y="19" textAnchor="middle" dominantBaseline="central" fontSize={fs}>{label}</text>
    </svg>
  );
}
