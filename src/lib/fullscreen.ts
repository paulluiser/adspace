/** Full screen across browsers, including older WebKit/Chromium TV browsers that only have prefixed versions. */
type FsDoc = Document & { webkitFullscreenElement?: Element | null; webkitExitFullscreen?: () => void; webkitFullscreenEnabled?: boolean };
type FsEl = HTMLElement & { webkitRequestFullscreen?: () => void };
const d = document as FsDoc;

export const isFullscreen = () => !!(d.fullscreenElement || d.webkitFullscreenElement);
export const canFullscreen = () => {
  const el = document.documentElement as FsEl;
  return (!!el.requestFullscreen && d.fullscreenEnabled !== false) || (!!el.webkitRequestFullscreen && d.webkitFullscreenEnabled !== false);
};

export function requestFullscreen(): Promise<void> {
  const el = document.documentElement as FsEl;
  if (el.requestFullscreen) return el.requestFullscreen();
  if (el.webkitRequestFullscreen) {
    el.webkitRequestFullscreen();
    // The prefixed version doesn't return a promise; check shortly after.
    return new Promise((resolve, reject) => setTimeout(() => (isFullscreen() ? resolve() : reject(new Error('refused'))), 300));
  }
  return Promise.reject(new Error('unsupported'));
}

export function exitFullscreen() {
  if (d.exitFullscreen) d.exitFullscreen().catch(() => {});
  else d.webkitExitFullscreen?.();
}

export function onFullscreenChange(fn: () => void) {
  document.addEventListener('fullscreenchange', fn);
  document.addEventListener('webkitfullscreenchange', fn);
  return () => {
    document.removeEventListener('fullscreenchange', fn);
    document.removeEventListener('webkitfullscreenchange', fn);
  };
}
