import { update, uid } from './store';
import { uploadMedia, type Progress } from './upload';
import type { Group, Media, Playlist, Schedule, Screen, TextContent } from './types';

// Media ---------------------------------------------------------------------
export async function uploadFile(file: File, onProgress?: (p: Progress) => void, signal?: AbortSignal) {
  const kind: Media['kind'] = file.type.startsWith('video/') ? 'video' : 'image';
  let duration = 10;
  if (kind === 'video') duration = await videoSeconds(file).catch(() => 15);
  const url = await uploadMedia(file, onProgress, signal);
  const media: Media = { id: uid('m'), kind, url, name: file.name.replace(/\.[^.]+$/, ''), duration, createdAt: Date.now(), size: file.size };
  update((s) => ({ ...s, media: [media, ...s.media] }));
  return media;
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
  update((s) => ({ ...s, screens: s.screens.filter((x) => x.id !== id) }));
}
