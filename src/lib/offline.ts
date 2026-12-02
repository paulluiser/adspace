import type { State } from './types';
import { layoutPlaylistIds } from './layouts';
import { mediaSrc } from './caps';

/**
 * Offline media for the player. Every image and video a screen might need is
 * downloaded into Cache Storage before the screen switches to new content.
 * The service worker (public/sw.js) then serves media from this cache, so
 * playback keeps going with no network.
 */
export const MEDIA_CACHE = 'adspace-media-v1';
const supported = () => typeof caches !== 'undefined';

/** Media files this screen could play: its override, its group's default and scheduled content, and every zone of any layout among them. */
export function neededUrls(state: State, screenId: string): string[] {
  const screen = state.screens.find((s) => s.id === screenId);
  if (!screen) return [];
  const group = state.groups.find((g) => g.id === screen.groupId);
  const playlistIds = new Set<string>();
  if (screen.playlistOverride) playlistIds.add(screen.playlistOverride);
  for (const w of state.walls ?? []) if (w.contentId && Object.values(w.tiles).includes(screenId)) playlistIds.add(w.contentId);
  if (group?.defaultPlaylistId) playlistIds.add(group.defaultPlaylistId);
  for (const s of state.schedules) if (s.groupId === screen.groupId) playlistIds.add(s.playlistId);
  // Layouts: add the playlists of every zone.
  for (const l of state.layouts ?? []) if (playlistIds.has(l.id)) layoutPlaylistIds(l).forEach((id) => playlistIds.add(id));
  const byId = new Map(state.media.map((m) => [m.id, m]));
  const urls = new Set<string>();
  for (const p of state.playlists) {
    if (!playlistIds.has(p.id)) continue;
    for (const item of p.items) {
      const m = byId.get(item.mediaId);
      if (m && (m.kind === 'image' || m.kind === 'video') && m.url) urls.add(new URL(mediaSrc(m.url)!, location.href).href);
    }
  }
  return [...urls];
}

export type Readiness = { cached: number; needed: number };

/** Download what's missing. Resolves with how many of the needed files are saved. */
export async function prepareMedia(urls: string[], onProgress?: (r: Readiness) => void): Promise<Readiness> {
  if (!supported()) return { cached: urls.length, needed: urls.length };
  const cache = await caches.open(MEDIA_CACHE);
  let cached = 0;
  for (const url of urls) {
    if (await cache.match(url)) {
      cached++;
      continue;
    }
    try {
      // CORS mode gives a readable response, so videos can be served with seeking (Range) support.
      let res = await fetch(url, { mode: 'cors', cache: 'no-store' }).catch(() => null);
      if (!res || !res.ok) res = await fetch(url, { mode: 'no-cors' });
      if (res.ok || res.type === 'opaque') {
        await cache.put(url, res);
        cached++;
      }
    } catch {
      /* offline or the file is gone; try again on the next sync */
    }
    onProgress?.({ cached, needed: urls.length });
  }
  const result = { cached, needed: urls.length };
  onProgress?.(result);
  return result;
}

/** Remove saved media this screen no longer needs. */
export async function cleanupMedia(keep: string[]) {
  if (!supported()) return;
  const cache = await caches.open(MEDIA_CACHE);
  const keepSet = new Set(keep);
  for (const req of await cache.keys()) if (!keepSet.has(req.url)) await cache.delete(req);
}

/** Ask the browser not to evict our saved files when space runs low. */
export function requestPersistentStorage() {
  navigator.storage?.persist?.().catch(() => {});
}
