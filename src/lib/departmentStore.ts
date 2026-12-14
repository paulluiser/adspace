import { zoneAspect } from './layouts.js';
import type { Media, Playlist, Schedule, Screen, State } from './types';

const campaigns = {
  landscape: [
    ['entry-landscape', 'New Season'],
    ['beauty-landscape', 'Beauty Edit'],
    ['home-landscape', 'Set the Table'],
    ['weekend-landscape', 'Weekend Finds'],
  ],
  portrait: [
    ['fashion-portrait', 'Everyday Style'],
    ['beauty-portrait', 'Beauty Picks'],
    ['home-portrait', 'Home Refresh'],
    ['weekend-portrait', 'Weekend Edit'],
  ],
} as const;

const rotations = [
  { key: 'highlights', name: 'Store Highlights', order: [0, 2, 1] },
  { key: 'weekday', name: 'Weekday Department Edit', order: [0, 1, 2] },
  { key: 'weekend', name: 'Weekend Shopping Edit', order: [3, 0, 1, 2] },
] as const;

type Orientation = Screen['orientation'];
type Rotation = typeof rotations[number]['key'];
const playlistId = (orientation: Orientation, rotation: Rotation) => `p_retail_${orientation}_${rotation}`;
const mediaId = (file: string) => `m_retail_${file}`;
const orientations = ['landscape', 'portrait'] as const;
const aspectOrientation = (ratio: number): Orientation => ratio < 1 ? 'portrait' : 'landscape';

/** Replace the demo campaigns while keeping screen identities, pairings and wall geometry. */
export function departmentStoreDemo(state: State, now = Date.now()): State {
  const media = orientations.flatMap((orientation): Media[] => campaigns[orientation].map(([file, title]) => ({
    id: mediaId(file),
    name: `${title} · ${orientation === 'portrait' ? 'Portrait' : 'Landscape'}`,
    kind: 'image',
    duration: 10,
    createdAt: now,
    url: `/department-store/${file}.jpg`,
    width: orientation === 'landscape' ? 1600 : 900,
    height: orientation === 'landscape' ? 900 : 1600,
  })));
  const playlists = orientations.flatMap((orientation): Playlist[] => rotations.map((rotation) => {
    const id = playlistId(orientation, rotation.key);
    return {
      id,
      name: `${rotation.name} · ${orientation === 'portrait' ? 'Portrait' : 'Landscape'}`,
      updatedAt: now,
      items: rotation.order.map((index) => ({
        id: `${id}_${index}`,
        mediaId: mediaId(campaigns[orientation][index][0]),
        duration: 10,
      })),
    };
  }));

  // Schedules are group-based, so a group with both orientations needs two assignments.
  const screenGroups = new Map<string, string>();
  const schedules: Schedule[] = [];
  const groups = state.groups.flatMap((group) => {
    const screens = state.screens.filter((screen) => screen.groupId === group.id);
    const formats = [...new Set(screens.map((screen) => screen.orientation))];
    if (!formats.length) formats.push('landscape');
    return formats.map((orientation, index) => {
      const id = index === 0 ? group.id : `${group.id}_retail_${orientation}`;
      for (const screen of screens) {
        if (screen.orientation === orientation) screenGroups.set(screen.id, id);
      }
      schedules.push(
        { id: `sc_retail_weekday_${id}`, groupId: id, playlistId: playlistId(orientation, 'weekday'), days: [1, 2, 3, 4, 5], start: '10:00', end: '21:00', priority: 1 },
        { id: `sc_retail_weekend_${id}`, groupId: id, playlistId: playlistId(orientation, 'weekend'), days: [0, 6], start: '10:00', end: '22:00', priority: 1 },
      );
      return {
        ...group,
        id,
        name: index === 0 ? group.name : `${group.name} · ${orientation === 'portrait' ? 'Portrait' : 'Landscape'}`,
        defaultPlaylistId: playlistId(orientation, 'highlights'),
      };
    });
  });

  const layoutIds = new Set(state.layouts.map((layout) => layout.id));
  return {
    ...state,
    media,
    playlists,
    groups,
    schedules,
    screens: state.screens.map((screen) => ({
      ...screen,
      groupId: screenGroups.get(screen.id) ?? screen.groupId,
      // Let the campaign schedule control screens that were pinned to demo content.
      playlistOverride: screen.playlistOverride ? null : screen.playlistOverride,
    })),
    layouts: state.layouts.map((layout) => ({
      ...layout,
      updatedAt: now,
      zones: layout.zones.map((zone) => {
        if (zone.kind === 'playlist' && zone.playlistId) {
          const orientation = aspectOrientation(zoneAspect(layout, zone));
          return { ...zone, playlistId: playlistId(orientation, 'highlights'), fit: 'fit' };
        }
        if (zone.kind === 'ticker' && layout.id === 'l_lobby_split') {
          return { ...zone, text: 'Fashion & Beauty · Level 1    •    Home & Living · Level 3' };
        }
        return zone;
      }),
    })),
    walls: state.walls.map((wall) => {
      if (!wall.contentId || layoutIds.has(wall.contentId)) return wall;
      const tileRatio = wall.orientation === 'portrait' ? 9 / 16 : 16 / 9;
      const orientation = aspectOrientation((wall.cols / wall.rows) * tileRatio);
      return { ...wall, contentId: playlistId(orientation, 'highlights'), updatedAt: now };
    }),
  };
}
