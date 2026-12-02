import type { ReactNode } from 'react';

/** A black screen frame at the screen's aspect ratio. Content inside sizes itself with container units. */
export function Stage({ orientation = 'landscape', children, className = '' }: { orientation?: 'landscape' | 'portrait'; children: ReactNode; className?: string }) {
  return <div className={`stage stage-${orientation} ${className}`}>{children}</div>;
}
