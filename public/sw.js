// InfoDotNet service worker: lets the player start and keep playing with no network.
//
// - App files (HTML, JS, CSS, icons, fonts): network first, falling back to the
//   last copy saved, so updates arrive when online and the app still opens offline.
// - Media (images and videos the player downloaded into the media cache):
//   served from the device, with Range support so videos can seek.
// - API calls are never cached.
const SHELL = 'adspace-shell-v3';
const MEDIA = 'adspace-media-v1';

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(SHELL).then((c) => c.addAll(['/', '/index.html']).catch(() => {})));
  self.skipWaiting();
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== SHELL && k !== MEDIA).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin === self.location.origin && url.pathname.startsWith('/api/')) return;
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return;
  e.respondWith(handle(req, url));
});

async function handle(req, url) {
  // 1. Media saved for offline play.
  const media = await caches.open(MEDIA);
  const saved = await media.match(req.url, { ignoreVary: true });
  if (saved) return req.headers.has('range') ? ranged(req, saved) : saved;

  // 2. App files and fonts: network first, then the saved copy.
  const cacheable = url.origin === self.location.origin || url.hostname.endsWith('fonts.googleapis.com') || url.hostname.endsWith('fonts.gstatic.com');
  if (!cacheable) return fetch(req);
  const shell = await caches.open(SHELL);
  try {
    const res = await fetch(req);
    if (res.ok && !req.headers.has('range')) shell.put(req, res.clone()).catch(() => {});
    return res;
  } catch (err) {
    const copy = (await shell.match(req, { ignoreSearch: req.mode === 'navigate' })) || (req.mode === 'navigate' ? await shell.match('/') : null);
    if (copy) return copy;
    throw err;
  }
}

// Answer a byte-range request (videos) from a fully saved file.
async function ranged(req, saved) {
  if (saved.type === 'opaque') return saved;
  const buf = await saved.arrayBuffer();
  const m = /bytes=(\d*)-(\d*)/.exec(req.headers.get('range') || '');
  const size = buf.byteLength;
  let start = m && m[1] ? Number(m[1]) : 0;
  let end = m && m[2] ? Number(m[2]) : size - 1;
  if (m && !m[1] && m[2]) {
    start = size - Number(m[2]);
    end = size - 1;
  }
  if (start >= size) return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${size}` } });
  end = Math.min(end, size - 1);
  return new Response(buf.slice(start, end + 1), {
    status: 206,
    headers: {
      'Content-Type': saved.headers.get('Content-Type') || 'application/octet-stream',
      'Content-Range': `bytes ${start}-${end}/${size}`,
      'Content-Length': String(end - start + 1),
      'Accept-Ranges': 'bytes',
    },
  });
}
