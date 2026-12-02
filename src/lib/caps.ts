import { canFullscreen } from './fullscreen';

/** What this device's browser can do, for the #/check page and each screen's report to the admin. */
export interface Caps {
  browser: string;
  platform: string;
  screen: string;
  storage: boolean;
  offline: boolean;
  video: boolean;
  webp: boolean;
  fullscreen: boolean;
  modern: boolean;
  lite: boolean;
}

function browserName(ua: string) {
  const m = (re: RegExp) => ua.match(re)?.[1];
  if (m(/SamsungBrowser\/([\d.]+)/)) return `Samsung Internet ${m(/SamsungBrowser\/([\d.]+)/)}`;
  if (m(/Edg\/([\d.]+)/)) return `Edge ${m(/Edg\/(\d+)/)}`;
  if (m(/(?:Chrome|CriOS)\/(\d+)/)) return `Chromium ${m(/(?:Chrome|CriOS)\/(\d+)/)}`;
  if (m(/Firefox\/(\d+)/)) return `Firefox ${m(/Firefox\/(\d+)/)}`;
  if (m(/Version\/([\d.]+).*Safari/)) return `Safari ${m(/Version\/([\d.]+)/)}`;
  return 'Unknown browser';
}

function platformName(ua: string) {
  const tizen = ua.match(/Tizen\s?([\d.]+)/);
  if (tizen) return `Samsung Tizen ${tizen[1]}`;
  if (/Web0S|webOS/i.test(ua)) return 'LG webOS';
  if (/AFT[A-Z]/.test(ua) || /Silk/.test(ua)) return 'Amazon Fire TV';
  if (/Android/.test(ua) && /TV|AFT|BRAVIA|SMART-TV/i.test(ua)) return 'Android TV';
  if (/Android/.test(ua)) return 'Android';
  if (/CrOS/.test(ua)) return 'ChromeOS';
  if (/Raspbian|armv7l|aarch64/.test(ua) && /Linux/.test(ua)) return 'Raspberry Pi / ARM Linux';
  if (/iPad|iPhone/.test(ua)) return 'iOS';
  if (/Mac OS X/.test(ua)) return 'macOS';
  if (/Windows/.test(ua)) return 'Windows';
  if (/Linux/.test(ua)) return 'Linux';
  return 'Unknown';
}

function testStorage() {
  try {
    localStorage.setItem('adspace.test', '1');
    const ok = localStorage.getItem('adspace.test') === '1';
    localStorage.removeItem('adspace.test');
    return ok;
  } catch {
    return false;
  }
}

function testWebp() {
  try {
    return document.createElement('canvas').toDataURL('image/webp').startsWith('data:image/webp');
  } catch {
    return false;
  }
}

let cached: Caps | null = null;
export function detectCaps(): Caps {
  if (cached) return cached;
  const ua = navigator.userAgent;
  const nav = navigator as Navigator & { deviceMemory?: number };
  const chrome = Number(ua.match(/(?:Chrome|CriOS)\/(\d+)/)?.[1] ?? 0);
  // Weak hardware or an old engine: turn off costly effects (blurred backdrops, zooming crossfades).
  const lite = (nav.hardwareConcurrency ?? 4) <= 2 || (nav.deviceMemory ?? 4) <= 1 || (chrome > 0 && chrome < 80) || /Tizen|Web0S|webOS|SMART-TV/i.test(ua);
  cached = {
    browser: browserName(ua),
    platform: platformName(ua),
    screen: `${screen.width}×${screen.height}${window.devicePixelRatio > 1 ? ` @${window.devicePixelRatio}x` : ''}`,
    storage: testStorage(),
    offline: 'serviceWorker' in navigator && typeof caches !== 'undefined' && window.isSecureContext !== false,
    video: !!document.createElement('video').canPlayType?.('video/mp4; codecs="avc1.42E01E"'),
    webp: testWebp(),
    fullscreen: canFullscreen(),
    modern: 'noModule' in HTMLScriptElement.prototype,
    lite,
  };
  return cached;
}

/** Built-in sample images ship as WebP with a JPEG twin for browsers that can't show WebP. */
export function mediaSrc(url: string | undefined) {
  if (!url) return url;
  if (url.startsWith('/samples/') && url.endsWith('.webp') && !detectCaps().webp) return url.replace(/\.webp$/, '.jpg');
  return url;
}
