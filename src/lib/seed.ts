import type { Layout, Playlist, State } from './types';
import { departmentStoreDemo } from './departmentStore.js';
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
  return departmentStoreDemo({
    version: 1,
    media: [],
    playlists: [],
    groups: [
      { id: 'g_lobby', name: 'Main Entrance', defaultPlaylistId: null },
      { id: 'g_cafe', name: 'Beauty & Fashion', defaultPlaylistId: null },
      { id: 'g_floor3', name: 'Home & Living', defaultPlaylistId: null },
    ],
    screens: [
      { id: 's_lobby_main', name: 'Entrance · Main display', groupId: 'g_lobby', location: 'Ground floor, entrance', orientation: 'landscape', pairedAt: now - 9 * DAY },
      { id: 's_lobby_lifts', name: 'Entrance · Elevator display', groupId: 'g_lobby', location: 'Ground floor, elevators', orientation: 'landscape', pairedAt: now - 9 * DAY },
      { id: 's_cafe_menu', name: 'Beauty · Counter display', groupId: 'g_cafe', location: 'Level 1, beauty counter', orientation: 'portrait', pairedAt: now - 8 * DAY },
      { id: 's_l3_kitchen', name: 'Home & Living · Floor display', groupId: 'g_floor3', location: 'Level 3, homewares', orientation: 'landscape', pairedAt: now - 4 * DAY },
    ],
    layouts: sampleLayouts(),
    walls: [],
    schedules: [],
  }, now);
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
