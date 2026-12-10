import { useState } from 'react';
import { flush, useStore } from '../lib/store';
import { claimPairingCode, deviceCount, deviceSummary, lastSeen, offlineReadiness, outageSummary, playerLink, screenWarning, sendCommand, statusOf, useHeartbeats, type CommandType } from '../lib/live';
import { ApiError } from '../lib/api';
import { resolveForScreen, wallOf } from '../lib/schedule';
import { createScreen, deleteScreen, updateScreen } from '../lib/actions';
import type { Screen } from '../lib/types';
import { Stage } from '../components/Stage';
import { ScreenLive } from '../components/ScreenLive';
import { Button, EmptyState, GroupedList, ListRow, SegmentedControl, Select, Sheet, StatusPill, TextField } from '../ui/adspace';
import { IconExternal, IconPlus } from '../ui/icons';
import { toast } from '../ui/toast';
import { ContentOptions } from '../components/ContentOptions';
import { contentById } from '../lib/layouts';
import { go } from '../App';

/** "Wall tile 2 of Lobby wall", or null when the screen isn't on a wall. */
function tileLabel(state: ReturnType<typeof useStore>, screenId: string) {
  const t = wallOf(state, screenId);
  return t ? `Wall tile ${t.r * t.wall.cols + t.c + 1} of ${t.wall.name}` : null;
}

const SOURCE_LABEL = { wall: 'Wall', override: 'Override', schedule: 'Time slot', default: 'Default', none: 'Nothing' } as const;

/** Opens a player tab: a fresh one that shows a pairing code, or one already signed in as a screen. */
export function openPlayer(screenId?: string) {
  if (!screenId) return void window.open(`${location.pathname}#/player/new`, '_blank');
  // Open the tab first (inside the click) so pop-up blockers allow it, then point it at the screen.
  const tab = window.open('about:blank', `adspace-player-${screenId}`);
  playerLink(screenId)
    .then((url) => {
      if (tab) tab.location.href = url;
    })
    .catch(() => {
      tab?.close();
      toast('Couldn’t open the player. Try again.');
    });
}

async function command(screenId: string, type: CommandType, message: string) {
  try {
    await sendCommand(screenId, type);
    toast(message);
  } catch {
    toast('Couldn’t reach the server. Try again.');
  }
}

export function ScreensPage({ selectedId }: { selectedId?: string }) {
  const state = useStore();
  const readHb = useHeartbeats();
  const [adding, setAdding] = useState(false);
  const now = Date.now();
  const screen = state.screens.find((s) => s.id === selectedId);
  const online = state.screens.filter((s) => statusOf(readHb(s.id), now) === 'online').length;

  return (
    <div className="page">
      <header className="page-head">
        <div>
          <h1>Screens</h1>
          <p className="page-sub">
            {online} of {state.screens.length} online · {state.groups.length} groups
          </p>
        </div>
        <div className="row-gap wrap">
          <Button icon={<IconExternal />} onClick={() => openPlayer()}>Open new player</Button>
          <Button variant="filled" icon={<IconPlus />} onClick={() => setAdding(true)}>Add screen</Button>
        </div>
      </header>

      {state.screens.length === 0 ? (
        <EmptyState
          title="No screens yet"
          body="Open a player on a display, then pair it here with the code it shows."
          action={<Button variant="filled" onClick={() => setAdding(true)}>Add screen</Button>}
        />
      ) : (
        <div className="stack stagger">
          {state.groups.map((g) => {
            const screens = state.screens.filter((s) => s.groupId === g.id);
            if (!screens.length) return null;
            return (
              <GroupedList key={g.id} header={g.name}>
                {screens.map((s) => {
                  const hb = readHb(s.id);
                  const status = statusOf(hb, now);
                  const res = resolveForScreen(state, s);
                  return (
                    <ListRow
                      key={s.id}
                      href={`#/screens/${s.id}`}
                      leading={
                        <div className="row-thumb">
                          <Stage orientation={s.orientation}><ScreenLive screenId={s.id} state={state} res={res} hb={hb} show={status === 'online' || status === 'stale'} /></Stage>
                        </div>
                      }
                      title={s.name}
                      subtitle={[tileLabel(state, s.id), status === 'online' ? `Playing ${res.name ?? 'nothing'}${res.source === 'override' ? ' (override)' : ''}` : lastSeen(hb, now), s.location].filter(Boolean).join(' · ')}
                      accessory={screenWarning(hb, now) ? <StatusPill status="warning">{screenWarning(hb, now)}</StatusPill> : <StatusPill status={status} />}
                    />
                  );
                })}
              </GroupedList>
            );
          })}
        </div>
      )}

      {screen && <ScreenSheet screen={screen} onClose={() => location.hash.startsWith(`#/screens/${screen.id}`) && go('screens')} />}
      {adding && <AddScreenSheet onClose={() => setAdding(false)} />}
    </div>
  );
}

function ScreenSheet({ screen, onClose }: { screen: Screen; onClose: () => void }) {
  const state = useStore();
  const readHb = useHeartbeats(1000);
  const hb = readHb(screen.id);
  const status = statusOf(hb);
  const res = resolveForScreen(state, screen);
  const groupName = state.groups.find((g) => g.id === screen.groupId)?.name ?? 'group';
  const tile = wallOf(state, screen.id);
  const [confirm, setConfirm] = useState(false);

  return (
    <Sheet title={screen.name} onClose={onClose} wide>
      {(close) => (
        <div className="screen-detail">
          <div className="screen-detail-preview">
            <div className="frame">
              <Stage orientation={screen.orientation} className={status !== 'online' ? 'stage-dim' : ''}>
                <ScreenLive screenId={screen.id} state={state} res={res} hb={hb} show={status === 'online' || status === 'stale'} empty={status === 'idle' ? 'Not connected' : 'Offline'} />
              </Stage>
            </div>
            <div className="row-gap wrap">
              <StatusPill status={status} />
              <span className="muted small">
                {status === 'online'
                  ? `${SOURCE_LABEL[res.source]}: ${res.name ?? 'nothing'}${res.layout ? ' (layout)' : ''} · ${hb?.width}×${hb?.height}`
                  : lastSeen(hb)}
              </span>
            </div>
            {(offlineReadiness(hb) || outageSummary(hb) || deviceSummary(hb)) && (
              <div className="detail-notes">
                {deviceSummary(hb) && <p className="small muted">Device: {deviceSummary(hb)}</p>}
                {offlineReadiness(hb) && <p className="small">{offlineReadiness(hb)}</p>}
                {outageSummary(hb) && <p className="small muted">{outageSummary(hb)}</p>}
              </div>
            )}
            {deviceCount(hb) > 1 && (
              <p className="warning-note" role="status">
                This screen is open on {deviceCount(hb)} devices or tabs. Closing one keeps it online until the last one closes. Close the extras, or remove and re-pair the screen.
              </p>
            )}
            {deviceCount(hb) === 1 && hb?.visible === false && (
              <p className="warning-note" role="status">The player tab is hidden or minimized, so the display may not be showing it.</p>
            )}
            <div className="row-gap wrap">
              <Button variant="tinted" icon={<IconExternal />} onClick={() => openPlayer(screen.id)}>Open player</Button>
              <Button
                onClick={async () => {
                  try {
                    const url = await playerLink(screen.id);
                    await navigator.clipboard.writeText(url);
                    toast('Player link copied. Open it on the display to show this screen.');
                  } catch {
                    toast('Couldn’t copy the link.');
                  }
                }}
              >
                Copy player link
              </Button>
            </div>
            <div className="row-gap wrap">
              <Button disabled={status !== 'online'} onClick={() => command(screen.id, 'identify', `Showing the name on ${screen.name}`)}>
                Identify
              </Button>
              {hb?.fullscreen && status === 'online' ? (
                <Button onClick={() => command(screen.id, 'exit-fullscreen', `Asked ${screen.name} to leave full screen`)}>Exit full screen</Button>
              ) : (
                <Button
                  disabled={status !== 'online'}
                  onClick={() => command(screen.id, 'fullscreen', `Asked ${screen.name} to go full screen. If the browser needs a tap first, the screen shows a prompt.`)}
                >
                  Full screen
                </Button>
              )}
              <Button
                disabled={status !== 'online' && status !== 'stale'}
                onClick={() => command(screen.id, 'reload', `Restart queued for ${screen.name}`)}
              >
                Restart player
              </Button>
            </div>
            <p className="muted small">
              {status === 'stale'
                ? 'A queued restart runs if the player checks in within one minute.'
                : status === 'online'
                  ? `Commands reach the screen within a few seconds.${hb?.fullscreen ? ' It is in full screen now.' : ''}`
                  : 'Remote controls need the screen to be online.'}
            </p>
          </div>
          <div className="form">
            <TextField label="Name" value={screen.name} onChange={(e) => updateScreen(screen.id, { name: e.target.value })} />
            <TextField label="Location" placeholder="Reception, ground floor" value={screen.location} onChange={(e) => updateScreen(screen.id, { location: e.target.value })} />
            <Select label="Group" value={screen.groupId} onChange={(e) => updateScreen(screen.id, { groupId: e.target.value })}>
              {state.groups.map((g) => (
                <option key={g.id} value={g.id}>{g.name}</option>
              ))}
            </Select>
            {tile && (
              <p className="warning-note">
                Plays tile {tile.r * tile.wall.cols + tile.c + 1} of the video wall “{tile.wall.name}”. The wall decides what it shows.{' '}
                <a href={`#/walls/${tile.wall.id}`}>Manage the wall</a>
              </p>
            )}
            <Select
              disabled={!!tile}
              label="Plays"
              value={screen.playlistOverride ?? ''}
              onChange={(e) => {
                const id = e.target.value || null;
                updateScreen(screen.id, { playlistOverride: id });
                const name = contentById(state, id)?.name;
                toast(id ? `${screen.name} now always plays ${name}` : `${screen.name} follows the ${groupName} schedule again`);
              }}
            >
              <option value="">Follow the {groupName} schedule</option>
              <ContentOptions state={state} prefix="Always play: " />
            </Select>
            {screen.playlistOverride && !tile && (
              <p className="ds-field-hint override-hint">This screen ignores its group’s schedule and time slots until you choose “Follow the {groupName} schedule”.</p>
            )}
            <div className="ds-field">
              <span className="ds-field-label">Orientation</span>
              <SegmentedControl
                label="Orientation"
                value={screen.orientation}
                onChange={(v) => updateScreen(screen.id, { orientation: v })}
                options={[{ value: 'landscape', label: 'Landscape' }, { value: 'portrait', label: 'Portrait' }]}
              />
            </div>
            <p className="muted small">Changes save automatically.</p>
            <div className="danger-zone">
              {confirm ? (
                <div className="row-gap wrap">
                  <span className="small">Remove this screen? Its player goes back to the pairing screen.</span>
                  <Button
                    variant="destructive"
                    onClick={() => {
                      const name = screen.name;
                      close();
                      setTimeout(() => deleteScreen(screen.id), 180);
                      toast(status === 'online' ? `Removed ${name}. Its player returns to the pairing screen.` : `Removed ${name}. It stops playing as soon as it next connects.`);
                    }}
                  >
                    Remove
                  </Button>
                  <Button onClick={() => setConfirm(false)}>Cancel</Button>
                </div>
              ) : (
                <Button variant="destructive" onClick={() => setConfirm(true)}>Remove screen</Button>
              )}
            </div>
          </div>
        </div>
      )}
    </Sheet>
  );
}

function AddScreenSheet({ onClose }: { onClose: () => void }) {
  const state = useStore();
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [groupId, setGroupId] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  return (
    <Sheet title="Add screen" onClose={onClose}>
      {(close) => {
        async function submit(e: React.FormEvent) {
          e.preventDefault();
          const gid = groupId || state.groups[0]?.id;
          if (!gid) return setError('Create a group in Schedules first.');
          setBusy(true);
          const screen = createScreen({ name: name.trim() || 'New screen', groupId: gid, location: '', orientation: 'landscape' });
          try {
            await flush(); // the screen must exist on the server before the player asks for it
            await claimPairingCode(code.trim(), screen.id);
            toast(`${screen.name} is paired. It starts playing within a few seconds.`);
            close();
          } catch (err) {
            deleteScreen(screen.id);
            setError(
              err instanceof ApiError && err.status === 404
                ? 'No player is showing that code, or it has expired. Check the code on the screen and try again.'
                : 'Couldn’t reach the server. Try again.',
            );
          }
          setBusy(false);
        }
        return (
          <form className="form" onSubmit={submit} noValidate>
            <p className="muted">
              Open a player on the display, or click Open new player to use a tab here. It shows a six-character code. Enter it below to pair.
            </p>
            <TextField
              className="code-field"
              label="Pairing code"
              placeholder="K7Q2XM"
              maxLength={6}
              value={code}
              autoComplete="off"
              spellCheck={false}
              aria-invalid={!!error}
              onChange={(e) => {
                setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''));
                setError('');
              }}
              autoFocus
              hint={error ? undefined : `${code.length} of 6 characters`}
            />
            {error && <p className="error" role="alert">{error}</p>}
            <TextField label="Screen name" placeholder="Lobby — Main wall" value={name} onChange={(e) => setName(e.target.value)} />
            <Select label="Group" value={groupId} onChange={(e) => setGroupId(e.target.value)}>
              {state.groups.map((g) => (
                <option key={g.id} value={g.id}>{g.name}</option>
              ))}
            </Select>
            <div className="row-gap end wrap">
              <Button onClick={() => openPlayer()} icon={<IconExternal />}>Open new player</Button>
              <Button type="submit" variant="filled" disabled={code.length !== 6 || busy}>{busy ? 'Pairing…' : 'Pair screen'}</Button>
            </div>
          </form>
        );
      }}
    </Sheet>
  );
}
