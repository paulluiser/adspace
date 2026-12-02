import type { Layout, Media, Playlist, State } from './types';
import { PRESETS, layoutFromPreset } from './layouts.js';

const DAY = 86_400_000;

/** Built-in ad campaign, served from public/samples. [id, name, file, seconds, width, height] */
const ADS: [string, string, string, number, number?, number?][] = [
  ['m_lobby', 'Welcome lobby', 'hq-welcome-lobby', 8, 1672, 941],
  ['m_townhall', 'Q4 Town Hall', 'hq-town-hall', 10, 1122, 1402],
  ['m_atlas', 'Meet Atlas launch', 'hq-product-launch', 10, 1672, 941],
  ['m_yoga', 'Lunchtime Yoga', 'hq-lunchtime-yoga', 8, 1672, 941],
  ['m_hiring', 'We’re hiring', 'hq-hiring', 10, 1672, 941],
  ['m_firedrill', 'Fire drill notice', 'hq-fire-drill', 10, 1672, 941],
  ['m_results', 'Q3 results', 'hq-q3-results', 8, 1672, 941],
  ['m_latte', 'Iced Oat Latte', 'cafe-iced-latte', 8, 1672, 941],
  ['m_breakfast', 'Breakfast till 10', 'cafe-breakfast', 10, 1672, 941],
  ['m_ramen', 'Ramen Friday', 'cafe-ramen-friday', 10, 1672, 941],
  ['m_cup', 'Bring your cup', 'cafe-byo-cup', 8, 1448, 1086],
  ['m_pastry', 'Pastry 2 for 1', 'cafe-pastry', 8, 1199, 1312],
];

export function seedState(): State {
  const now = Date.now();
  const media: Media[] = [
    ...ADS.map(([id, name, file, duration, width, height], i): Media => ({
      id, name, kind: 'image', duration, createdAt: now - (12 - i) * DAY / 2, url: `/samples/${file}.webp`, width, height,
    })),
    { id: 'm_clock', name: 'Clock', kind: 'clock', duration: 6, createdAt: now - 9 * DAY },
  ];

  const list = (ids: string[]) =>
    ids.map((mediaId, i) => ({ id: `pi_${mediaId}_${i}`, mediaId, duration: media.find((m) => m.id === mediaId)!.duration }));

  return {
    version: 1,
    media,
    playlists: [
      { id: 'p_morning', name: 'Lobby mornings', updatedAt: now - DAY, items: list(['m_lobby', 'm_townhall', 'm_atlas', 'm_yoga', 'm_clock']) },
      { id: 'p_day', name: 'Lobby daytime', updatedAt: now - 2 * DAY, items: list(['m_results', 'm_hiring', 'm_firedrill', 'm_latte', 'm_atlas', 'm_clock']) },
      { id: 'p_evening', name: 'Evening', updatedAt: now - 4 * DAY, items: list(['m_lobby', 'm_atlas', 'm_clock']) },
      { id: 'p_cafe', name: 'Café menu board', updatedAt: now - DAY, items: list(['m_breakfast', 'm_pastry', 'm_ramen', 'm_latte', 'm_cup']) },
      { id: 'p_l3', name: 'Level 3 kitchen', updatedAt: now - 3 * DAY, items: list(['m_cup', 'm_yoga', 'm_hiring', 'm_ramen', 'm_clock']) },
      sidePlaylist(now),
    ],
    groups: [
      { id: 'g_lobby', name: 'Lobby', defaultPlaylistId: 'p_day' },
      { id: 'g_cafe', name: 'Café', defaultPlaylistId: 'p_cafe' },
      { id: 'g_floor3', name: 'Level 3 offices', defaultPlaylistId: 'l_bento' },
    ],
    screens: [
      { id: 's_lobby_main', name: 'Lobby — Main wall', groupId: 'g_lobby', location: 'Reception, ground floor', orientation: 'landscape', pairedAt: now - 9 * DAY },
      { id: 's_lobby_lifts', name: 'Lobby — Elevator bank', groupId: 'g_lobby', location: 'Ground floor', orientation: 'landscape', pairedAt: now - 9 * DAY },
      { id: 's_cafe_menu', name: 'Café — Menu board', groupId: 'g_cafe', location: 'Level 2, counter', orientation: 'portrait', pairedAt: now - 8 * DAY },
      { id: 's_l3_kitchen', name: 'Level 3 — Kitchen', groupId: 'g_floor3', location: 'Level 3, east', orientation: 'landscape', pairedAt: now - 4 * DAY },
    ],
    layouts: sampleLayouts(),
    walls: [],
    schedules: [
      { id: 'sc_morning', groupId: 'g_lobby', playlistId: 'p_morning', days: [1, 2, 3, 4, 5], start: '07:00', end: '11:00', priority: 2 },
      { id: 'sc_evening', groupId: 'g_lobby', playlistId: 'p_evening', days: [1, 2, 3, 4, 5], start: '17:00', end: '22:00', priority: 2 },
      { id: 'sc_cafe_evening', groupId: 'g_cafe', playlistId: 'p_evening', days: [0, 1, 2, 3, 4, 5, 6], start: '19:00', end: '23:00', priority: 1 },
    ],
  };
}

/** A rotation of tall and square promos, made for narrow layout zones. */
function sidePlaylist(now: number): Playlist {
  return {
    id: 'p_side',
    name: 'Sidebar promos',
    updatedAt: now,
    items: [
      { id: 'pi_side_1', mediaId: 'm_townhall', duration: 9 },
      { id: 'pi_side_2', mediaId: 'm_pastry', duration: 7 },
      { id: 'pi_side_3', mediaId: 'm_cup', duration: 7 },
    ],
  };
}

const preset = (id: string) => PRESETS.find((p) => p.id === id)!;

function sampleLayouts(): Layout[] {
  const lobby = layoutFromPreset(preset('main-side-ticker'), 'l_lobby_split', 'Lobby split');
  const [main, , side, tick] = lobby.zones;
  main.playlistId = 'p_day';
  side.playlistId = 'p_side';
  side.fit = 'fit';
  tick.text = 'Welcome to Northwind  ·  Q4 Town Hall, Thursday 3 pm, Atrium  ·  Fire drill Thursday 10 am  ·  Guest Wi-Fi: Northwind-Guest';

  const bento = layoutFromPreset(preset('bento'), 'l_bento', 'Bento showcase');
  const [feature, top, small] = bento.zones;
  feature.playlistId = 'p_side';
  feature.fit = 'fit';
  top.playlistId = 'p_day';
  small.playlistId = 'p_cafe';
  return [lobby, bento];
}

/**
 * Bring a workspace saved by an older version up to date. Layouts arrived later,
 * so older workspaces get the sample layouts (and the playlist they use) once.
 */
export function upgradeState(state: State): State {
  if (!Array.isArray(state.walls)) state = { ...state, walls: [] };
  // Sample ads saved before sizes were recorded: fill in their width and height (used by layouts).
  if (state.media.some((m) => !m.width && ADS.some((a) => a[0] === m.id))) {
    state = {
      ...state,
      media: state.media.map((m) => {
        const a = ADS.find((x) => x[0] === m.id);
        return !m.width && a ? { ...m, width: a[4], height: a[5] } : m;
      }),
    };
  }
  if (Array.isArray(state.layouts)) return state;
  const haveSidebarMedia = ['m_townhall', 'm_pastry', 'm_cup'].every((id) => state.media.some((m) => m.id === id));
  const playlists = haveSidebarMedia && !state.playlists.some((p) => p.id === 'p_side') ? [...state.playlists, sidePlaylist(Date.now())] : state.playlists;
  const known = new Set(playlists.map((p) => p.id));
  const layouts = haveSidebarMedia ? sampleLayouts().filter((l) => l.zones.every((z) => !z.playlistId || known.has(z.playlistId))) : [];
  return { ...state, playlists, layouts };
}
