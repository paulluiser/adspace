import { update, uid } from './store';
import { uploadMedia, type Progress } from './upload';
import type { Group, Layout, Media, Playlist, Schedule, Screen, TextContent, Wall, Zone } from './types';
import { layoutFromPreset, type Preset } from './layouts';

// Media ---------------------------------------------------------------------
export async function uploadFile(file: File, onProgress?: (p: Progress) => void, signal?: AbortSignal) {
  const kind: Media['kind'] = file.type.startsWith('video/') ? 'video' : 'image';
  let duration = 10;
  if (kind === 'video') duration = await videoSeconds(file).catch(() => 15);
  const dims = await mediaSize(file, kind).catch(() => null);
  const url = await uploadMedia(file, onProgress, signal);
  const media: Media = { id: uid('m'), kind, url, name: file.name.replace(/\.[^.]+$/, ''), duration, createdAt: Date.now(), size: file.size, ...dims };
  update((s) => ({ ...s, media: [media, ...s.media] }));
  return media;
}

/** Pixel size of an image or video, for zone-shape warnings in layouts. */
function mediaSize(file: File, kind: Media['kind']) {
  return new Promise<{ width: number; height: number }>((resolve, reject) => {
    const src = URL.createObjectURL(file);
    const done = (width: number, height: number) => {
      URL.revokeObjectURL(src);
      if (width && height) resolve({ width, height });
      else reject(new Error('no size'));
    };
    if (kind === 'video') {
      const v = document.createElement('video');
      v.preload = 'metadata';
      v.onloadedmetadata = () => done(v.videoWidth, v.videoHeight);
      v.onerror = reject;
      v.src = src;
    } else {
      const img = new Image();
      img.onload = () => done(img.naturalWidth, img.naturalHeight);
      img.onerror = reject;
      img.src = src;
    }
  });
}

function videoSeconds(file: File) {
  return new Promise<number>((resolve, reject) => {
    const v = document.createElement('video');
    v.preload = 'metadata';
    v.onloadedmetadata = () => {
      URL.revokeObjectURL(v.src);
      resolve(Math.max(1, Math.round(v.duration)));
    };
    v.onerror = reject;
    v.src = URL.createObjectURL(file);
  });
}

export function addWebPage(name: string, url: string, duration: number) {
  const media: Media = { id: uid('m'), kind: 'web', name, url, duration, createdAt: Date.now() };
  update((s) => ({ ...s, media: [media, ...s.media] }));
  return media;
}

export function addTextSlide(name: string, text: TextContent, duration: number) {
  const media: Media = { id: uid('m'), kind: 'text', name, text, duration, createdAt: Date.now() };
  update((s) => ({ ...s, media: [media, ...s.media] }));
  return media;
}

export function addClock() {
  const media: Media = { id: uid('m'), kind: 'clock', name: 'Clock', duration: 8, createdAt: Date.now() };
  update((s) => ({ ...s, media: [media, ...s.media] }));
}

export function updateMedia(id: string, patch: Partial<Media>) {
  update((s) => ({ ...s, media: s.media.map((m) => (m.id === id ? { ...m, ...patch } : m)) }));
}

export function deleteMedia(id: string) {
  update((s) => {
    return {
      ...s,
      media: s.media.filter((x) => x.id !== id),
      playlists: s.playlists.map((p) => ({ ...p, items: p.items.filter((i) => i.mediaId !== id) })),
    };
  });
}

// Playlists -----------------------------------------------------------------
export function createPlaylist(name: string) {
  const p: Playlist = { id: uid('p'), name, items: [], updatedAt: Date.now() };
  update((s) => ({ ...s, playlists: [...s.playlists, p] }));
  return p;
}

export function updatePlaylist(id: string, patch: Partial<Playlist>) {
  update((s) => ({ ...s, playlists: s.playlists.map((p) => (p.id === id ? { ...p, ...patch, updatedAt: Date.now() } : p)) }));
}

export function addToPlaylist(playlistId: string, media: Media[]) {
  update((s) => ({
    ...s,
    playlists: s.playlists.map((p) =>
      p.id === playlistId
        ? { ...p, updatedAt: Date.now(), items: [...p.items, ...media.map((m) => ({ id: uid('pi'), mediaId: m.id, duration: m.duration }))] }
        : p,
    ),
  }));
}

export function deletePlaylist(id: string) {
  update((s) => ({
    ...s,
    playlists: s.playlists.filter((p) => p.id !== id),
    schedules: s.schedules.filter((x) => x.playlistId !== id),
    groups: s.groups.map((g) => (g.defaultPlaylistId === id ? { ...g, defaultPlaylistId: null } : g)),
    screens: s.screens.map((x) => (x.playlistOverride === id ? { ...x, playlistOverride: null } : x)),
    layouts: (s.layouts ?? []).map((l) => ({ ...l, zones: l.zones.map((z) => (z.playlistId === id ? { ...z, playlistId: null } : z)) })),
    walls: (s.walls ?? []).map((w) => (w.contentId === id ? { ...w, contentId: null } : w)),
  }));
}

// Groups & schedules ----------------------------------------------------------
export function createGroup(name: string) {
  const g: Group = { id: uid('g'), name, defaultPlaylistId: null };
  update((s) => ({ ...s, groups: [...s.groups, g] }));
  return g;
}

export function updateGroup(id: string, patch: Partial<Group>) {
  update((s) => ({ ...s, groups: s.groups.map((g) => (g.id === id ? { ...g, ...patch } : g)) }));
}

export function deleteGroup(id: string) {
  update((s) => ({ ...s, groups: s.groups.filter((g) => g.id !== id), schedules: s.schedules.filter((x) => x.groupId !== id) }));
}

export function createSchedule(groupId: string, playlistId: string) {
  const sc: Schedule = { id: uid('sc'), groupId, playlistId, days: [1, 2, 3, 4, 5], start: '09:00', end: '17:00', priority: 1 };
  update((s) => ({ ...s, schedules: [...s.schedules, sc] }));
}

export function updateSchedule(id: string, patch: Partial<Schedule>) {
  update((s) => ({ ...s, schedules: s.schedules.map((x) => (x.id === id ? { ...x, ...patch } : x)) }));
}

export function deleteSchedule(id: string) {
  update((s) => ({ ...s, schedules: s.schedules.filter((x) => x.id !== id) }));
}

// Screens -------------------------------------------------------------------
export function createScreen(data: Omit<Screen, 'id' | 'pairedAt'>) {
  const screen: Screen = { ...data, id: uid('s'), pairedAt: Date.now() };
  update((s) => ({ ...s, screens: [...s.screens, screen] }));
  return screen;
}

export function updateScreen(id: string, patch: Partial<Screen>) {
  update((s) => ({ ...s, screens: s.screens.map((x) => (x.id === id ? { ...x, ...patch } : x)) }));
}

export function deleteScreen(id: string) {
  update((s) => ({
    ...s,
    screens: s.screens.filter((x) => x.id !== id),
    walls: (s.walls ?? []).map((w) => ({ ...w, tiles: Object.fromEntries(Object.entries(w.tiles).filter(([, sid]) => sid !== id)) })),
  }));
}

// Layouts -------------------------------------------------------------------
export function createLayout(preset: Preset, name?: string) {
  const layout = layoutFromPreset(preset, uid('l'), name);
  update((s) => ({ ...s, layouts: [...(s.layouts ?? []), layout] }));
  return layout;
}

export function updateLayout(id: string, patch: Partial<Layout>) {
  update((s) => ({ ...s, layouts: (s.layouts ?? []).map((l) => (l.id === id ? { ...l, ...patch, updatedAt: Date.now() } : l)) }));
}

export function updateZone(layoutId: string, zoneId: string, patch: Partial<Zone>) {
  update((s) => ({
    ...s,
    layouts: (s.layouts ?? []).map((l) =>
      l.id === layoutId ? { ...l, updatedAt: Date.now(), zones: l.zones.map((z) => (z.id === zoneId ? { ...z, ...patch } : z)) } : l,
    ),
  }));
}

export function duplicateLayout(id: string) {
  let copy: Layout | undefined;
  update((s) => {
    const src = (s.layouts ?? []).find((l) => l.id === id);
    if (!src) return s;
    copy = { ...structuredClone(src), id: uid('l'), name: `${src.name} copy`, updatedAt: Date.now() };
    return { ...s, layouts: [...(s.layouts ?? []), copy] };
  });
  return copy;
}

/** Deleting a layout also removes the schedules, defaults and overrides that pointed at it. */
export function deleteLayout(id: string) {
  update((s) => ({
    ...s,
    layouts: (s.layouts ?? []).filter((l) => l.id !== id),
    walls: (s.walls ?? []).map((w) => (w.contentId === id ? { ...w, contentId: null } : w)),
    schedules: s.schedules.filter((x) => x.playlistId !== id),
    groups: s.groups.map((g) => (g.defaultPlaylistId === id ? { ...g, defaultPlaylistId: null } : g)),
    screens: s.screens.map((x) => (x.playlistOverride === id ? { ...x, playlistOverride: null } : x)),
  }));
}

// Video walls ---------------------------------------------------------------
export function createWall(name: string, cols = 2, rows = 2) {
  const wall: Wall = { id: uid('w'), name, cols, rows, orientation: 'landscape', bezel: 1, contentId: null, tiles: {}, updatedAt: Date.now() };
  update((s) => ({ ...s, walls: [...(s.walls ?? []), wall] }));
  return wall;
}

export function updateWall(id: string, patch: Partial<Wall>) {
  update((s) => ({ ...s, walls: (s.walls ?? []).map((w) => (w.id === id ? { ...w, ...patch, updatedAt: Date.now() } : w)) }));
}

/** Put a screen on a tile (or clear the tile with null). A screen can only be on one tile of one wall. */
export function assignTile(wallId: string, c: number, r: number, screenId: string | null) {
  update((s) => ({
    ...s,
    walls: (s.walls ?? []).map((w) => {
      const tiles = Object.fromEntries(Object.entries(w.tiles).filter(([, sid]) => sid !== screenId));
      if (w.id === wallId) {
        if (screenId) tiles[`${c},${r}`] = screenId;
        else delete tiles[`${c},${r}`];
      }
      return { ...w, tiles, updatedAt: w.id === wallId ? Date.now() : w.updatedAt };
    }),
  }));
}

export function deleteWall(id: string) {
  update((s) => ({ ...s, walls: (s.walls ?? []).filter((w) => w.id !== id) }));
}
