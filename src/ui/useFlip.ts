import { useLayoutEffect, useRef } from 'react';

const reduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * FLIP animation for lists: children with a `data-flip` key glide to their new
 * position when the order changes, and new ones fade up into place.
 */
export function useFlip<T extends HTMLElement>(deps: unknown) {
  const ref = useRef<T>(null);
  const last = useRef(new Map<string, DOMRect>());

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const next = new Map<string, DOMRect>();
    const nodes = Array.from(el.querySelectorAll<HTMLElement>(':scope > [data-flip]'));
    for (const node of nodes) next.set(node.dataset.flip!, node.getBoundingClientRect());
    if (!reduced() && last.current.size) {
      for (const node of nodes) {
        const key = node.dataset.flip!;
        const before = last.current.get(key);
        const after = next.get(key)!;
        if (before) {
          const dx = before.left - after.left;
          const dy = before.top - after.top;
          if (dx || dy)
            node.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'none' }], {
              duration: 320,
              easing: 'cubic-bezier(.2,.8,.2,1)',
            });
        } else {
          node.animate([{ opacity: 0, transform: 'translateY(8px) scale(.98)' }, { opacity: 1, transform: 'none' }], {
            duration: 280,
            easing: 'cubic-bezier(.2,.8,.2,1)',
          });
        }
      }
    }
    last.current = next;
  }, [deps]);

  return ref;
}
