import { useStore } from '../lib/store';
import { lastSeen, screenWarning, statusOf, useHeartbeats } from '../lib/live';
import { resolveForScreen } from '../lib/schedule';
import { Stage } from '../components/Stage';
import { Slide } from '../components/Slide';
import { Button, StatusPill } from '../ui/adspace';
import { IconExternal } from '../ui/icons';
import { openPlayer } from './Screens';

export function Overview() {
  const state = useStore();
  const readHb = useHeartbeats();
  const now = Date.now();
  const rows = state.screens.map((s) => {
    const hb = readHb(s.id);
    return { screen: s, hb, status: statusOf(hb, now), warning: screenWarning(hb, now), resolution: resolveForScreen(state, s) };
  });
  const online = rows.filter((r) => r.status === 'online').length;
  const mediaById = new Map(state.media.map((m) => [m.id, m]));

  const alerts = [
    ...rows.filter((r) => r.warning).map((r) => ({ tone: 'warning' as const, text: `${r.screen.name}: ${r.warning!.toLowerCase()}`, meta: r.warning!.startsWith('Open on') ? 'Close the extra player tabs so only one device shows this screen' : 'It may not be visible on the display' })),
    ...rows.filter((r) => r.status === 'stale').map((r) => ({ tone: 'warning' as const, text: `${r.screen.name} isn’t reporting`, meta: lastSeen(r.hb, now) })),
    ...rows.filter((r) => r.status === 'offline').map((r) => ({ tone: 'offline' as const, text: `${r.screen.name}: player closed`, meta: lastSeen(r.hb, now) })),
    ...state.groups
      .filter((g) => state.screens.some((s) => s.groupId === g.id))
      .filter((g) => !rows.find((r) => r.screen.groupId === g.id)?.resolution.playlist)
      .map((g) => ({ tone: 'warning' as const, text: `Nothing is scheduled for ${g.name}`, meta: 'Set a default playlist in Schedules' })),
  ];

  return (
    <div className="page">
      <header className="page-head">
        <div>
          <h1>Overview</h1>
          <p className="page-sub">{new Date().toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' })}</p>
        </div>
      </header>

      <section className="stats stagger" aria-label="Summary">
        <div className="stat">
          <span className="stat-label">Screens online</span>
          <span className="stat-value">{online}<span className="stat-of"> / {state.screens.length}</span></span>
        </div>
        <div className="stat">
          <span className="stat-label">Playing a schedule</span>
          <span className="stat-value">{rows.filter((r) => r.resolution.source === 'schedule').length}</span>
        </div>
        <div className="stat">
          <span className="stat-label">Playlists</span>
          <span className="stat-value">{state.playlists.length}</span>
        </div>
        <div className="stat">
          <span className="stat-label">Media items</span>
          <span className="stat-value">{state.media.length}</span>
        </div>
      </section>

      {online === 0 && (
        <div className="callout">
          <div>
            <strong>No screens are connected yet.</strong>
            <p>Open a screen in a new tab to act as the display. It starts playing its schedule and reports back here.</p>
          </div>
          <Button variant="filled" icon={<IconExternal />} onClick={() => state.screens[0] && openPlayer(state.screens[0].id)}>
            Open {state.screens[0]?.name ?? 'a screen'}
          </Button>
        </div>
      )}

      <div className="split">
        <section className="section">
          <h2 className="section-title">Live screens</h2>
          <div className="screen-grid stagger">
            {rows.map(({ screen, hb, status, warning, resolution }) => {
              const live = (status === 'online' || status === 'stale') && hb?.mediaId ? mediaById.get(hb.mediaId) : undefined;
              return (
                <a key={screen.id} className="screen-card" href={`#/screens/${screen.id}`} aria-label={`${screen.name}, ${status === 'online' ? 'online' : status === 'stale' ? 'not reporting' : status === 'idle' ? 'not connected' : 'offline'}`}>
                  <div className="frame">
                  <Stage orientation={screen.orientation} className={status !== 'online' ? 'stage-dim' : ''}>
                    {live ? <Slide key={live.id} media={live} /> : <div className="stage-empty">{status === 'idle' ? 'Not connected' : 'Offline'}</div>}
                  </Stage>
                  </div>
                  <div className="screen-card-meta">
                    <div className="min0">
                      <div className="screen-card-name">{screen.name}</div>
                      <div className="screen-card-sub">
                        {status === 'online' ? `${resolution.playlist?.name ?? 'Nothing scheduled'}${resolution.source === 'override' ? ' · override' : ''}` : `${lastSeen(hb, now)}`}
                      </div>
                    </div>
                    {warning ? <StatusPill status="warning">{warning}</StatusPill> : <StatusPill status={status} />}
                  </div>
                </a>
              );
            })}
          </div>
        </section>

        <section className="section">
          <h2 className="section-title">Alerts</h2>
          {alerts.length === 0 ? (
            <div className="ds-card quiet-card">All screens are healthy.</div>
          ) : (
            <ul className="alerts ds-card">
              {alerts.map((a, i) => (
                <li key={i}>
                  <StatusPill status={a.tone}>{a.tone === 'offline' ? 'Offline' : 'Warning'}</StatusPill>
                  <div className="min0">
                    <div>{a.text}</div>
                    <div className="muted small">{a.meta}</div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
