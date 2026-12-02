import type { Heartbeat, State } from '../lib/types';
import type { Resolution } from '../lib/schedule';
import { Slide } from './Slide';
import { LayoutPlayer } from './LayoutPlayer';
import { WallSlice } from './WallCanvas';
import { wallOf } from '../lib/schedule';

/**
 * What a screen is showing right now, for admin thumbnails: the reported slide,
 * or for layouts every zone with the item that zone reported.
 */
export function ScreenLive({ state, res, hb, show, empty, screenId }: { state: State; res: Resolution; hb: Heartbeat | null; show: boolean; empty?: string; screenId?: string }) {
  // A wall tile shows only its slice of the wall, so the preview does too.
  const tile = screenId && res.source === 'wall' ? wallOf(state, screenId) : null;
  if (tile && show && hb) {
    const media = hb.mediaId ? state.media.find((m) => m.id === hb.mediaId) : undefined;
    return (
      <WallSlice wall={tile.wall} c={tile.c} r={tile.r}>
        {res.layout ? (
          <LayoutPlayer layout={res.layout} playlists={state.playlists} media={state.media} live={false} zoneMedia={hb.zones ?? {}} />
        ) : media ? (
          <Slide key={media.id} media={media} />
        ) : null}
      </WallSlice>
    );
  }
  if (show && res.layout && hb) {
    return <LayoutPlayer layout={res.layout} playlists={state.playlists} media={state.media} live={false} zoneMedia={hb.zones ?? {}} />;
  }
  const media = show && hb?.mediaId ? state.media.find((m) => m.id === hb.mediaId) : undefined;
  if (media) return <Slide key={media.id} media={media} />;
  return empty ? <div className="stage-empty">{empty}</div> : null;
}
