/** Server-rendered, keyboard-readable explanation; reusable in listing cards. */
export function Badge({
  id,
  label,
  explanation,
  verified = false,
}: {
  id: string;
  label: string;
  explanation: string;
  verified?: boolean;
}) {
  return (
    <span
      className="gw-profile-badge"
      tabIndex={0}
      aria-describedby={id}
      data-verified={verified || undefined}
    >
      <span className="gw-pill">{label}</span>
      <span className="gw-profile-badge-tip" id={id} role="tooltip">
        {explanation}
      </span>
    </span>
  );
}
