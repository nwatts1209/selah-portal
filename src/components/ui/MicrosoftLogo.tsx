/** Microsoft's four-square logo (required on "Sign In With Microsoft" buttons). Colors are theme tokens (--sl-ms-*). */
export function MicrosoftLogo({ size = 18 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 21 21" aria-hidden="true" focusable="false" style={{ flex: "none" }}>
      <rect x="1" y="1" width="9" height="9" fill="var(--sl-ms-red)" />
      <rect x="11" y="1" width="9" height="9" fill="var(--sl-ms-green)" />
      <rect x="1" y="11" width="9" height="9" fill="var(--sl-ms-blue)" />
      <rect x="11" y="11" width="9" height="9" fill="var(--sl-ms-yellow)" />
    </svg>
  );
}
