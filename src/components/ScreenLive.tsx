import type { Heartbeat, State } from '../lib/types';
import type { Resolution } from '../lib/schedule';
import { Slide } from './Slide';
import { LayoutPlayer } from './LayoutPlayer';

/**
 * What a screen is showing right now, for admin thumbnails: the reported slide,
 * or for layouts every zone with the item that zone reported.
 */
export function ScreenLive({ state, res, hb, show, empty }: { state: State; res: Resolution; hb: Heartbeat | null; show: boolean; empty?: string }) {
  if (show && res.layout && hb) {
    return <LayoutPlayer layout={res.layout} playlists={state.playlists} media={state.media} live={false} zoneMedia={hb.zones ?? {}} />;
  }
  const media = show && hb?.mediaId ? state.media.find((m) => m.id === hb.mediaId) : undefined;
  if (media) return <Slide key={media.id} media={media} />;
  return empty ? <div className="stage-empty">{empty}</div> : null;
}
