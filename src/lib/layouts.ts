import type { Layout, Media, State, Zone } from './types';

type ZoneSeed = Omit<Zone, 'id' | 'fit'> & { fit?: Zone['fit'] };
export interface Preset {
  id: string;
  name: string;
  description: string;
  orientation: Layout['orientation'];
  cols: number[];
  rows: number[];
  zones: ZoneSeed[];
}

const pl = (name: string, c: number, r: number, cs = 1, rs = 1): ZoneSeed => ({ name, c, r, cs, rs, kind: 'playlist' });
const clock = (name: string, c: number, r: number, cs = 1, rs = 1): ZoneSeed => ({ name, c, r, cs, rs, kind: 'clock' });
const ticker = (name: string, c: number, r: number, cs = 1, rs = 1): ZoneSeed => ({ name, c, r, cs, rs, kind: 'ticker', text: 'Welcome · Add your announcements here' });

export const PRESETS: Preset[] = [
  { id: 'main-side', name: 'Main + sidebar', description: 'A big hero area with a narrow column beside it.', orientation: 'landscape', cols: [3, 1], rows: [1], zones: [pl('Main', 0, 0), pl('Sidebar', 1, 0)] },
  { id: 'main-side-ticker', name: 'Main + sidebar + ticker', description: 'Hero, a sidebar split into clock and ads, and a news ticker.', orientation: 'landscape', cols: [3, 1], rows: [3, 5, 1], zones: [pl('Main', 0, 0, 1, 2), clock('Clock', 1, 0), pl('Sidebar', 1, 1), ticker('Ticker', 0, 2, 2)] },
  { id: 'l-shape', name: 'L-shape', description: 'A main area wrapped by a side column and a bottom band.', orientation: 'landscape', cols: [3, 1], rows: [3, 1], zones: [pl('Main', 0, 0), pl('Side', 1, 0, 1, 2), pl('Bottom', 0, 1)] },
  { id: 'grid-2x2', name: '2 × 2 grid', description: 'Four equal areas, each with its own rotation.', orientation: 'landscape', cols: [1, 1], rows: [1, 1], zones: [pl('Top left', 0, 0), pl('Top right', 1, 0), pl('Bottom left', 0, 1), pl('Bottom right', 1, 1)] },
  { id: 'halves', name: 'Side by side', description: 'Two equal halves.', orientation: 'landscape', cols: [1, 1], rows: [1], zones: [pl('Left', 0, 0), pl('Right', 1, 0)] },
  { id: 'header-3', name: 'Header + 3', description: 'A strip on top and three columns below.', orientation: 'landscape', cols: [1, 1, 1], rows: [1, 4], zones: [clock('Header', 0, 0, 3), pl('Left', 0, 1), pl('Center', 1, 1), pl('Right', 2, 1)] },
  { id: 'bento', name: 'Bento', description: 'One large tile with three smaller tiles around it.', orientation: 'landscape', cols: [2, 1, 1], rows: [1, 1], zones: [pl('Feature', 0, 0, 1, 2), pl('Top', 1, 0, 2), pl('Bottom left', 1, 1), clock('Clock', 2, 1)] },
  { id: 'stack', name: 'Portrait stack', description: 'For portrait screens: top area, middle area and a ticker.', orientation: 'portrait', cols: [1], rows: [3, 2, 0.4], zones: [pl('Top', 0, 0), pl('Middle', 0, 1), ticker('Ticker', 0, 2)] },
  { id: 'portrait-menu', name: 'Portrait menu board', description: 'Clock header, a big menu area and a promo strip.', orientation: 'portrait', cols: [1, 1], rows: [0.6, 4, 2], zones: [clock('Header', 0, 0, 2), pl('Menu', 0, 1, 2), pl('Promo left', 0, 2), pl('Promo right', 1, 2)] },
];

let seq = 0;
const zid = () => `z_${Date.now().toString(36)}${(seq++).toString(36)}${Math.random().toString(36).slice(2, 5)}`;

export function layoutFromPreset(p: Preset, id: string, name = p.name): Layout {
  return {
    id,
    name,
    orientation: p.orientation,
    cols: [...p.cols],
    rows: [...p.rows],
    gap: 0.6,
    updatedAt: Date.now(),
    zones: p.zones.map((z) => ({ fit: 'fill', ...z, id: zid() })),
  };
}

const sum = (a: number[], from: number, n: number) => a.slice(from, from + n).reduce((t, v) => t + v, 0);

/** A zone's shape (width ÷ height) on a 16:9 or 9:16 screen. */
export function zoneAspect(layout: Layout, z: Zone) {
  const W = layout.orientation === 'landscape' ? 16 : 9;
  const H = layout.orientation === 'landscape' ? 9 : 16;
  const w = (sum(layout.cols, z.c, z.cs) / sum(layout.cols, 0, layout.cols.length)) * W;
  const h = (sum(layout.rows, z.r, z.rs) / sum(layout.rows, 0, layout.rows.length)) * H;
  return w / h;
}

export const shapeName = (aspect: number) => (aspect > 1.25 ? 'wide' : aspect < 0.8 ? 'tall' : 'square');

/** Warn when most of a zone's media is a different shape from the zone (it'll be cropped or letterboxed). */
export function zoneWarning(state: State, layout: Layout, z: Zone): string | null {
  if (z.kind !== 'playlist' || !z.playlistId) return null;
  const playlist = state.playlists.find((p) => p.id === z.playlistId);
  if (!playlist?.items.length) return null;
  const byId = new Map(state.media.map((m) => [m.id, m]));
  const zoneShape = shapeName(zoneAspect(layout, z));
  const shapes = playlist.items.map((i) => mediaShape(byId.get(i.mediaId))).filter((s): s is string => !!s);
  const off = shapes.filter((s) => s !== zoneShape).length;
  if (!shapes.length || off / shapes.length < 0.5) return null;
  const advice = z.fit === 'fill' ? 'Parts of them will be cropped; switch to Fit to show them whole.' : 'They’ll show with a blurred backdrop around them.';
  return `${off} of ${shapes.length} items are a different shape from this ${zoneShape} zone. ${advice}`;
}

function mediaShape(m: Media | undefined): string | null {
  if (!m) return null;
  if (m.width && m.height) return shapeName(m.width / m.height);
  if (m.kind === 'text' || m.kind === 'clock' || m.kind === 'web') return 'wide';
  return null;
}

/** Look up what a playlistId field points at: a playlist, a layout, or nothing. */
export function contentById(state: State, id: string | null | undefined) {
  if (!id) return null;
  const playlist = state.playlists.find((p) => p.id === id);
  if (playlist) return { type: 'playlist' as const, playlist, name: playlist.name, playable: playlist.items.length > 0 };
  const layout = (state.layouts ?? []).find((l) => l.id === id);
  if (layout) return { type: 'layout' as const, layout, name: layout.name, playable: layoutPlayable(state, layout) };
  return null;
}

export function layoutPlayable(state: State, layout: Layout) {
  return layout.zones.some((z) => z.kind !== 'playlist' || !!state.playlists.find((p) => p.id === z.playlistId)?.items.length);
}

/** Playlists a layout uses. */
export const layoutPlaylistIds = (layout: Layout) => layout.zones.filter((z) => z.kind === 'playlist' && z.playlistId).map((z) => z.playlistId!);

/** The zone with the largest area: its current item stands in for the whole layout in single-item views. */
export function mainZone(layout: Layout) {
  return [...layout.zones].sort((a, b) => zoneArea(layout, b) - zoneArea(layout, a))[0];
}
const zoneArea = (l: Layout, z: Zone) => sum(l.cols, z.c, z.cs) * sum(l.rows, z.r, z.rs);
