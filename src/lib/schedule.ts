import type { Layout, PlaySource, Playlist, Schedule, Screen, State, Wall } from './types';
import { contentById } from './layouts';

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
  /** Set when a plain playlist plays full screen. */
  playlist: Playlist | null;
  /** Set when a multi-zone layout plays. */
  layout?: Layout | null;
  /** Display name of whatever plays (playlist or layout). */
  name?: string;
  source: PlaySource;
  schedule?: Schedule;
}

function play(state: State, id: string | null | undefined, source: PlaySource, schedule?: Schedule): Resolution | null {
  const c = contentById(state, id);
  if (!c || !c.playable) return null;
  return c.type === 'playlist'
    ? { playlist: c.playlist, name: c.name, source, schedule }
    : { playlist: null, layout: c.layout, name: c.name, source, schedule };
}

/**
 * What a group's screens should play right now: the highest-priority active
 * schedule wins; otherwise the group's default; otherwise nothing. Each of these
 * can be a playlist or a multi-zone layout.
 */
export function resolveForGroup(state: State, groupId: string, now = new Date()): Resolution {
  const active = state.schedules
    .filter((s) => s.groupId === groupId && isActive(s, now))
    .sort((a, b) => b.priority - a.priority);
  for (const s of active) {
    const r = play(state, s.playlistId, 'schedule', s);
    if (r) return r;
  }
  const group = state.groups.find((g) => g.id === groupId);
  return play(state, group?.defaultPlaylistId, 'default') ?? { playlist: null, source: 'none' };
}

/** The wall a screen belongs to, and its tile position. */
export function wallOf(state: State, screenId: string): { wall: Wall; c: number; r: number } | null {
  for (const wall of state.walls ?? []) {
    for (const [pos, id] of Object.entries(wall.tiles)) {
      if (id !== screenId) continue;
      const [c, r] = pos.split(',').map(Number);
      if (c < wall.cols && r < wall.rows) return { wall, c, r };
    }
  }
  return null;
}

/** A wall tile plays the wall's content; otherwise the screen's own override wins; otherwise it follows its group. */
export function resolveForScreen(state: State, screen: Screen, now = new Date()): Resolution {
  const w = wallOf(state, screen.id);
  if (w) return play(state, w.wall.contentId, 'wall') ?? { playlist: null, source: 'none' };
  return play(state, screen.playlistOverride, 'override') ?? resolveForGroup(state, screen.groupId, now);
}

/** True when something plays (a playlist or a layout). */
export const hasContent = (r: Resolution) => !!(r.playlist || r.layout);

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
