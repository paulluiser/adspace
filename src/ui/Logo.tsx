/** The InfoDotNet mark: a screen with its top-right corner peeled over. Geometry matches scripts/icons.mjs. */
export const MARK_BLUE = 'M24 0H112L160 48V96A24 24 0 0 1 136 120H24A24 24 0 0 1 0 96V24A24 24 0 0 1 24 0Z';
export const MARK_FOLD = 'M112 0L160 48H112Z';

export function Mark({ size = 28, className }: { size?: number; className?: string }) {
  return (
    <svg className={className} width={size} height={(size * 120) / 160} viewBox="0 0 160 120" aria-hidden="true">
      <path fill="var(--accent-fill)" d={MARK_BLUE} />
      <path fill="var(--sunbeam)" d={MARK_FOLD} />
    </svg>
  );
}

export function Logo({ size = 28 }: { size?: number }) {
  return (
    <span className="logo" style={{ fontSize: size * 0.82 }}>
      <Mark size={size} />
      <span className="wordmark">InfoDotNet</span>
    </span>
  );
}
