import type { Media, State } from './types';

const DAY = 86_400_000;

/** Built-in ad campaign, served from public/samples. [id, name, file, seconds] */
const ADS: [string, string, string, number][] = [
  ['m_lobby', 'Welcome lobby', 'hq-welcome-lobby', 8],
  ['m_townhall', 'Q4 Town Hall', 'hq-town-hall', 10],
  ['m_atlas', 'Meet Atlas launch', 'hq-product-launch', 10],
  ['m_yoga', 'Lunchtime Yoga', 'hq-lunchtime-yoga', 8],
  ['m_hiring', 'We’re hiring', 'hq-hiring', 10],
  ['m_firedrill', 'Fire drill notice', 'hq-fire-drill', 10],
  ['m_results', 'Q3 results', 'hq-q3-results', 8],
  ['m_latte', 'Iced Oat Latte', 'cafe-iced-latte', 8],
  ['m_breakfast', 'Breakfast till 10', 'cafe-breakfast', 10],
  ['m_ramen', 'Ramen Friday', 'cafe-ramen-friday', 10],
  ['m_cup', 'Bring your cup', 'cafe-byo-cup', 8],
  ['m_pastry', 'Pastry 2 for 1', 'cafe-pastry', 8],
];

export function seedState(): State {
  const now = Date.now();
  const media: Media[] = [
    ...ADS.map(([id, name, file, duration], i): Media => ({
      id, name, kind: 'image', duration, createdAt: now - (12 - i) * DAY / 2, url: `/samples/${file}.webp`,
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
    ],
    groups: [
      { id: 'g_lobby', name: 'Lobby', defaultPlaylistId: 'p_day' },
      { id: 'g_cafe', name: 'Café', defaultPlaylistId: 'p_cafe' },
      { id: 'g_floor3', name: 'Level 3 offices', defaultPlaylistId: 'p_l3' },
    ],
    screens: [
      { id: 's_lobby_main', name: 'Lobby — Main wall', groupId: 'g_lobby', location: 'Reception, ground floor', orientation: 'landscape', pairedAt: now - 9 * DAY },
      { id: 's_lobby_lifts', name: 'Lobby — Elevator bank', groupId: 'g_lobby', location: 'Ground floor', orientation: 'landscape', pairedAt: now - 9 * DAY },
      { id: 's_cafe_menu', name: 'Café — Menu board', groupId: 'g_cafe', location: 'Level 2, counter', orientation: 'portrait', pairedAt: now - 8 * DAY },
      { id: 's_l3_kitchen', name: 'Level 3 — Kitchen', groupId: 'g_floor3', location: 'Level 3, east', orientation: 'landscape', pairedAt: now - 4 * DAY },
    ],
    schedules: [
      { id: 'sc_morning', groupId: 'g_lobby', playlistId: 'p_morning', days: [1, 2, 3, 4, 5], start: '07:00', end: '11:00', priority: 2 },
      { id: 'sc_evening', groupId: 'g_lobby', playlistId: 'p_evening', days: [1, 2, 3, 4, 5], start: '17:00', end: '22:00', priority: 2 },
      { id: 'sc_cafe_evening', groupId: 'g_cafe', playlistId: 'p_evening', days: [0, 1, 2, 3, 4, 5, 6], start: '19:00', end: '23:00', priority: 1 },
    ],
  };
}
