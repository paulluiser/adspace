import type { CSSProperties, ReactNode } from 'react';
import type { State, Wall } from '../lib/types';
import type { Resolution } from '../lib/schedule';
import { PlaylistPlayer } from './PlaylistPlayer';
import { LayoutPlayer } from './LayoutPlayer';
import { serverNow } from '../lib/clock';

/** Aspect ratio (width ÷ height) of the whole wall, including the bezels. */
export function wallAspect(w: Wall) {
  const tw = w.orientation === 'landscape' ? 16 : 9;
  const th = w.orientation === 'landscape' ? 9 : 16;
  const b = w.bezel / 100;
  return (w.cols * tw + (w.cols - 1) * b * tw) / (w.rows * th + (w.rows - 1) * b * tw);
}

/** The wall's content on one big canvas, timed by the server clock so all tiles agree. */
export function WallContent({ state, res, skipWeb, onItem }: { state: State; res: Resolution; skipWeb?: boolean; onItem?: (mediaId: string) => void }) {
  if (res.layout)
    return <LayoutPlayer layout={res.layout} playlists={state.playlists} media={state.media} skipWeb={skipWeb} sync={serverNow} onZoneItem={(_, id) => onItem?.(id)} />;
  if (res.playlist) return <PlaylistPlayer playlist={res.playlist} media={state.media} skipWeb={skipWeb} sync={serverNow} onItem={onItem} />;
  return null;
}

/**
 * One tile's view of the wall. The full canvas is laid out at wall size and
 * shifted so only this tile's rectangle shows. Bezel compensation adds the
 * frame width between tiles, so content hidden behind the frames keeps lines straight.
 */
export function WallSlice({ wall, c, r, children }: { wall: Wall; c: number; r: number; children: ReactNode }) {
  const b = wall.bezel;
  // Bezel as % of tile width; convert to % of tile height for vertical offsets.
  const bH = wall.orientation === 'landscape' ? (b * 16) / 9 : (b * 9) / 16;
  const style: CSSProperties = {
    position: 'absolute',
    width: `${wall.cols * 100 + (wall.cols - 1) * b}%`,
    height: `${wall.rows * 100 + (wall.rows - 1) * bH}%`,
    left: `${-c * (100 + b)}%`,
    top: `${-r * (100 + bH)}%`,
    containerType: 'size',
  };
  return (
    <div className="wall-slice">
      <div style={style}>{children}</div>
    </div>
  );
}
