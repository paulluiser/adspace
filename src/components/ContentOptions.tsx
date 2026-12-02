import type { State } from '../lib/types';
import { plural } from '../lib/format';
import { layoutPlayable } from '../lib/layouts';

/** <option>s for anything a screen can play: playlists and multi-zone layouts. Empty ones can't be picked. */
export function ContentOptions({ state, prefix = '' }: { state: State; prefix?: string }) {
  const layouts = state.layouts ?? [];
  return (
    <>
      <optgroup label={`${prefix}Playlists`}>
        {state.playlists.map((p) => (
          <option key={p.id} value={p.id} disabled={!p.items.length}>
            {p.name}
            {p.items.length ? '' : ' (empty)'}
          </option>
        ))}
      </optgroup>
      {layouts.length > 0 && (
        <optgroup label={`${prefix}Layouts`}>
          {layouts.map((l) => (
            <option key={l.id} value={l.id} disabled={!layoutPlayable(state, l)}>
              {l.name} ({plural(l.zones.length, 'zone')}){layoutPlayable(state, l) ? '' : ' (no content yet)'}
            </option>
          ))}
        </optgroup>
      )}
    </>
  );
}
