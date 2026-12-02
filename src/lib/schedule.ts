import type { PlaySource, Playlist, Schedule, Screen, State } from './types';

export const DAY_LETTERS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
export const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

export const toMinutes = (hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
};

/** Is the schedule active at this moment? End before start means it runs past midnight. */
export function isActive(s: Schedule, now: Date) {
  const mins = now.getHours() * 60 + now.getMinutes();
  const start = toMinutes(s.start);
  const end = toMinutes(s.end);
  const day = now.getDay();
  if (start <= end) return s.days.includes(day) && mins >= start && mins < end;
  const yesterday = (day + 6) % 7;
  return (s.days.includes(day) && mins >= start) || (s.days.includes(yesterday) && mins < end);
}

export interface Resolution {
  playlist: Playlist | null;
  source: PlaySource;
  schedule?: Schedule;
}

/**
 * What a group's screens should play right now: the highest-priority active
 * schedule wins; otherwise the group's default playlist; otherwise nothing.
 * The server would compile this into a per-device manifest; here the player runs it.
 */
export function resolveForGroup(state: State, groupId: string, now = new Date()): Resolution {
  const active = state.schedules
    .filter((s) => s.groupId === groupId && isActive(s, now))
    .sort((a, b) => b.priority - a.priority);
  for (const s of active) {
    const playlist = state.playlists.find((p) => p.id === s.playlistId);
    if (playlist && playlist.items.length) return { playlist, source: 'schedule', schedule: s };
  }
  const group = state.groups.find((g) => g.id === groupId);
  const fallback = state.playlists.find((p) => p.id === group?.defaultPlaylistId);
  if (fallback && fallback.items.length) return { playlist: fallback, source: 'default' };
  return { playlist: null, source: 'none' };
}

/** A screen's own playlist override wins; otherwise it follows its group. */
export function resolveForScreen(state: State, screen: Screen, now = new Date()): Resolution {
  if (screen.playlistOverride) {
    const playlist = state.playlists.find((p) => p.id === screen.playlistOverride);
    if (playlist && playlist.items.length) return { playlist, source: 'override' };
  }
  return resolveForGroup(state, screen.groupId, now);
}

export const playlistSeconds = (p: Playlist) => p.items.reduce((t, i) => t + i.duration, 0);

export function formatDuration(sec: number) {
  if (sec < 60) return `${sec}s`;
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return s ? `${m}m ${s}s` : `${m}m`;
}

export function formatDays(days: number[]) {
  const sorted = [...days].sort();
  if (sorted.length === 7) return 'Every day';
  if (sorted.join() === '1,2,3,4,5') return 'Weekdays';
  if (sorted.join() === '0,6') return 'Weekends';
  return sorted.map((d) => DAY_NAMES[d].slice(0, 3)).join(', ');
}
