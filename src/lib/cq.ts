/**
 * Container units for every browser. Slides size their text relative to the
 * screen or zone they sit in. Modern browsers can do that in CSS (cqw/cqh), but
 * TV browsers before about 2023 can't, so we measure each container here and
 * set --cqw / --cqh / --cqmin (1% of its width, height, smaller side) on it.
 */
const SELECTOR = '.stage, .stage-full, .zone, .wall-preview-canvas, .wall-slice > div';

function apply(el: HTMLElement, w: number, h: number) {
  if (!w || !h) return;
  el.style.setProperty('--cqw', `${w / 100}px`);
  el.style.setProperty('--cqh', `${h / 100}px`);
  el.style.setProperty('--cqmin', `${Math.min(w, h) / 100}px`);
}

const observer =
  typeof ResizeObserver !== 'undefined'
    ? new ResizeObserver((entries) => entries.forEach((e) => apply(e.target as HTMLElement, e.contentRect.width, e.contentRect.height)))
    : null;
const tracked = new Set<HTMLElement>();

function scan() {
  document.querySelectorAll<HTMLElement>(SELECTOR).forEach((el) => {
    if (tracked.has(el)) return;
    tracked.add(el);
    apply(el, el.clientWidth, el.clientHeight);
    observer?.observe(el);
  });
  // Forget elements that left the page.
  tracked.forEach((el) => {
    if (!el.isConnected) {
      observer?.unobserve(el);
      tracked.delete(el);
    }
  });
}

export function startContainerUnits() {
  scan();
  new MutationObserver(scan).observe(document.body, { childList: true, subtree: true });
  // Without ResizeObserver (very old browsers), re-measure on resize and now and then.
  if (!observer) {
    const all = () => tracked.forEach((el) => apply(el, el.clientWidth, el.clientHeight));
    window.addEventListener('resize', all);
    window.setInterval(all, 1000);
  }
}
