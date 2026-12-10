import { useEffect, useRef, useState } from 'react';
import { Component, type ReactNode } from 'react';
import { hasState, loadPlayerCache, playerGoodbye, playerSync, preparePlaying, setPlayerPrepare, useStore, type PlayerCommand } from '../lib/store';
import { cleanupMedia, neededUrls, prepareMedia, requestPersistentStorage, type Readiness } from '../lib/offline';
import { PAIR_TTL_MS, pollPairing, requestPairingCode } from '../lib/live';
import { resolveForScreen, wallOf } from '../lib/schedule';
import { WallContent, WallSlice } from '../components/WallCanvas';
import type { PlaySource } from '../lib/types';
import { PlaylistPlayer } from '../components/PlaylistPlayer';
import { LayoutPlayer } from '../components/LayoutPlayer';
import { mainZone } from '../lib/layouts';
import { detectCaps } from '../lib/caps';
import { canFullscreen, exitFullscreen, isFullscreen, onFullscreenChange, requestFullscreen } from '../lib/fullscreen';
import { Logo, Mark } from '../ui/Logo';

/**
 * The display. Open #/player on any screen (Samsung URL Launcher, Chrome kiosk,
 * a TV browser, a phone). Unpaired it shows a code; once an admin claims the
 * code it plays its schedule, reports a heartbeat and obeys remote commands.
 *
 *   #/player          resume this device's screen, or pair
 *   #/player/new      always pair as a new screen
 *   #/player/<token>  play as a specific screen (link copied from the admin)
 */
const DEVICE = 'adspace.device';
const readDevice = () => {
  try {
    return localStorage.getItem(DEVICE);
  } catch {
    return null;
  }
};
const saveDevice = (t: string | null) => {
  try {
    if (t) localStorage.setItem(DEVICE, t);
    else localStorage.removeItem(DEVICE);
  } catch {
    /* storage blocked */
  }
};

const OUTAGE = 'adspace.outage';
function readOutage(): { since: number; plays: number } | null {
  try {
    return JSON.parse(localStorage.getItem(OUTAGE) ?? 'null');
  } catch {
    return null;
  }
}
function saveOutage(o: { since: number; plays: number } | null) {
  try {
    if (o) localStorage.setItem(OUTAGE, JSON.stringify(o));
    else localStorage.removeItem(OUTAGE);
  } catch {
    /* storage blocked */
  }
}

export function PlayerPage({ param }: { param?: string }) {
  const token = param === 'new' ? null : param ?? readDevice();

  useEffect(() => {
    document.title = 'InfoDotNet Player';
  }, []);

  if (!token) return <Pairing />;
  return (
    <Recover>
      <Playback key={token} token={token} />
    </Recover>
  );
}

function Pairing() {
  const [code, setCode] = useState<string | null>(null);
  const [problem, setProblem] = useState('');

  useEffect(() => {
    let alive = true;
    let poll: number | undefined;
    let renew: number | undefined;
    const start = async () => {
      try {
        const c = await requestPairingCode();
        if (!alive) return;
        setCode(c);
        setProblem('');
        renew = window.setTimeout(start, PAIR_TTL_MS - 30_000);
        window.clearInterval(poll);
        poll = window.setInterval(async () => {
          try {
            const r = await pollPairing(c);
            if (r.status === 'paired' && r.token) {
              saveDevice(r.token);
              window.location.hash = `#/player/${r.token}`;
            } else if (r.status === 'expired') {
              window.clearTimeout(renew);
              start();
            }
          } catch {
            /* keep polling */
          }
        }, 2000);
      } catch {
        if (!alive) return;
        setProblem('Can’t reach InfoDotNet. Retrying…');
        renew = window.setTimeout(start, 5000);
      }
    };
    start();
    return () => {
      alive = false;
      window.clearInterval(poll);
      window.clearTimeout(renew);
    };
  }, []);

  return (
    <div className="player player-pair">
      <div className="pair-card">
        <Logo size={44} />
        <p className="pair-lead">To connect this screen, open InfoDotNet and choose Add screen. Then enter this code.</p>
        {code ? (
          <div className="pair-code" key={code} aria-label={`Pairing code ${code.split('').join(' ')}`}>
            {code.split('').map((c, i) => (
              <span key={i}>{c}</span>
            ))}
          </div>
        ) : (
          <div className="pair-code pair-code-loading" aria-label="Getting a code">
            {Array.from({ length: 6 }, (_, i) => (
              <span key={i} />
            ))}
          </div>
        )}
        <p className="pair-foot">{problem || 'The code renews every 15 minutes.'}</p>
      </div>
    </div>
  );
}

function Playback({ token }: { token: string }) {
  const [ready, setReady] = useState(hasState);
  const [screenId, setScreenId] = useState(() => token.slice(0, token.lastIndexOf('.')));
  const [identify, setIdentify] = useState(false);
  const [needTap, setNeedTap] = useState(false);
  const [notice, setNotice] = useState('');
  const [online, setOnline] = useState(true);
  const mediaId = useRef<string | null>(null);
  const meta = useRef({ playlistId: null as string | null, source: 'none' as PlaySource });
  const syncNow = useRef<() => void>(() => {});
  const seen = useRef(new Set<string>());
  const instance = useRef(crypto.randomUUID?.() ?? Math.random().toString(36).slice(2));
  const readiness = useRef<Readiness>({ cached: 0, needed: 0 });
  // The outage record survives reloads, so a screen that restarts while cut off still reports the whole stretch.
  const outage = useRef<{ since: number; plays: number } | null>(readOutage());
  const lastItemAt = useRef(Date.now());
  const zones = useRef<Record<string, string>>({});
  const wallRef = useRef<{ id: string; c: number; r: number } | undefined>(undefined);

  // Download every file this screen needs before new content goes live; drop files it no longer needs.
  useEffect(() => {
    requestPersistentStorage();
    setPlayerPrepare(async (s) => {
      const urls = neededUrls(s, screenId);
      const r = await prepareMedia(urls, (p) => (readiness.current = p));
      readiness.current = r;
      if (r.cached === r.needed) cleanupMedia(urls).catch(() => {});
      return r.cached === r.needed;
    });
    preparePlaying().catch(() => {});
  }, [screenId]);

  // Watchdog: if nothing has advanced for 5 minutes, restart the player (it reopens from saved content).
  useEffect(() => {
    const id = window.setInterval(() => {
      if (Date.now() - lastItemAt.current > 5 * 60_000) window.location.reload();
    }, 30_000);
    return () => clearInterval(id);
  }, []);

  // Poll the server: heartbeat out, updates and commands back.
  useEffect(() => {
    loadPlayerCache();
    if (hasState()) setReady(true);
    let alive = true;
    let timer: number | undefined;
    let failures = 0;
    let checkingIn = false;
    const tick = async () => {
      if (checkingIn) return;
      checkingIn = true;
      window.clearTimeout(timer);
      // While cut off, keep a note of how long and how much played, and send it once back online.
      const o = outage.current;
      const report = o && Date.now() - o.since > 15_000 ? { ms: Date.now() - o.since, plays: o.plays } : undefined;
      try {
        const res = await playerSync(
          token,
          instance.current,
          {
          playlistId: meta.current.playlistId,
          mediaId: mediaId.current,
          source: meta.current.source,
          width: window.innerWidth,
          height: window.innerHeight,
          online: navigator.onLine,
          fullscreen: isFullscreen(),
          visible: document.visibilityState === 'visible',
          offline: { ...readiness.current },
          zones: { ...zones.current },
          wall: wallRef.current,
          caps: detectCaps(),
          },
          report,
        );
        if (!alive) return;
        setOnline(true);
        failures = 0;
        outage.current = null;
        saveOutage(null);
        if (res.unpaired) {
          if (readDevice() === token) saveDevice(null);
          window.location.hash = '#/player/new';
          return;
        }
        setReady(hasState());
        res.commands.forEach(run);
        // Pick up a new deploy. Content is saved on the device, so the reload is quick and can happen offline.
        if (res.outdated) window.setTimeout(() => window.location.reload(), 2000);
      } catch {
        if (!alive) return;
        setOnline(false);
        failures++;
        outage.current ??= { since: Date.now(), plays: 0 };
        saveOutage(outage.current);
      } finally {
        checkingIn = false;
      }
      // Back off while the network or server is down: 3.5s, 7s, 14s… up to 30s.
      if (alive) timer = window.setTimeout(tick, Math.min(30_000, 3500 * 2 ** Math.min(failures, 4)));
    };
    syncNow.current = () => void tick();
    tick();
    // Report closing right away, and report hide/show without waiting for the next poll.
    const bye = () => playerGoodbye(token, instance.current);
    const onVisibility = () => void tick();
    const onOnline = () => void tick();
    window.addEventListener('pagehide', bye);
    window.addEventListener('online', onOnline);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      alive = false;
      window.clearTimeout(timer);
      window.removeEventListener('pagehide', bye);
      window.removeEventListener('online', onOnline);
      document.removeEventListener('visibilitychange', onVisibility);
      bye();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  function run(c: PlayerCommand) {
    if (seen.current.has(c.id)) return;
    seen.current.add(c.id);
    if (c.type === 'reload') window.location.reload();
    if (c.type === 'identify') {
      setIdentify(true);
      window.setTimeout(() => setIdentify(false), 5000);
    }
    if (c.type === 'fullscreen') enterFullscreen();
    if (c.type === 'exit-fullscreen') {
      setNeedTap(false);
      exitFullscreen();
    }
  }

  // Browsers only allow full screen after a tap or key press, so a remote
  // request that is refused turns into a prompt on the screen itself.
  function enterFullscreen(fromTap = false) {
    const el = document.documentElement;
    if (isFullscreen()) return setNeedTap(false);
    const unsupported = () => {
      setNeedTap(false);
      setNotice('This browser can’t switch to full screen. Use kiosk mode or the display’s own full-screen setting.');
      window.setTimeout(() => setNotice(''), 7000);
    };
    if (!canFullscreen()) return unsupported();
    requestFullscreen()
      .then(() => setNeedTap(false))
      .catch(() => (fromTap ? unsupported() : setNeedTap(true)));
  }

  useEffect(() => {
    const report = () => {
      if (isFullscreen()) setNeedTap(false);
      syncNow.current();
    };
    return onFullscreenChange(report);
  }, []);

  useEffect(() => {
    if (!needTap) return;
    const go = () => enterFullscreen(true);
    window.addEventListener('keydown', go);
    return () => window.removeEventListener('keydown', go);
  }, [needTap]);

  if (!ready) {
    return (
      <div className="player player-pair">
        <div className="pair-card">
          <Logo size={44} />
          <p className="pair-foot">{online ? 'Connecting…' : 'Can’t reach InfoDotNet. Retrying…'}</p>
        </div>
      </div>
    );
  }
  return (
    <PlaybackStage
      screenId={screenId}
      onScreenId={setScreenId}
      identify={identify}
      online={online}
      needTap={needTap}
      onTap={() => enterFullscreen(true)}
      notice={notice}
      onAlive={() => (lastItemAt.current = Date.now())}
      onItem={(id, playlistId, source) => {
        if (id && id !== mediaId.current && outage.current) {
          outage.current.plays++;
          saveOutage(outage.current);
        }
        lastItemAt.current = Date.now();
        mediaId.current = id;
        meta.current = { playlistId, source };
      }}
      onZones={(map) => (zones.current = map)}
      onZoneItem={(zoneId, id) => (zones.current = { ...zones.current, [zoneId]: id })}
      onWall={(w) => (wallRef.current = w)}
    />
  );
}

function PlaybackStage(p: {
  screenId: string;
  onScreenId: (id: string) => void;
  identify: boolean;
  online: boolean;
  needTap: boolean;
  onTap: () => void;
  notice: string;
  onAlive: () => void;
  onZones: (zones: Record<string, string>) => void;
  onZoneItem: (zoneId: string, mediaId: string) => void;
  onWall: (w: { id: string; c: number; r: number } | undefined) => void;
  onItem: (mediaId: string | null, playlistId: string | null, source: PlaySource) => void;
}) {
  const state = useStore();
  const [, setTick] = useState(0);
  const screen = state.screens.find((s) => s.id === p.screenId);

  // Re-check the schedule every 15s so time-slot changes apply without a reload.
  useEffect(() => {
    const id = setInterval(() => setTick((t) => t + 1), 15_000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    if (screen) document.title = `${screen.name} · InfoDotNet Player`;
  }, [screen?.name]);

  if (!screen) return <div className="player stage-full" />;
  const res = resolveForScreen(state, screen);
  if (!res.playlist && !res.layout) p.onItem(null, null, 'none');
  if (!res.layout) p.onZones({});
  // Content that never advances (one slide, a layout of clocks, nothing scheduled) still counts as alive for the watchdog.
  if (res.layout || !res.playlist || res.playlist.items.length < 2) p.onAlive();
  const tile = wallOf(state, screen.id);
  p.onWall(tile ? { id: tile.wall.id, c: tile.c, r: tile.r } : undefined);
  const layout = tile ? null : res.layout;
  const main = layout ? mainZone(layout) : null;

  return (
    <div className="player stage-full" onDoubleClick={p.onTap}>
      {tile ? (
        res.playlist || res.layout ? (
          <WallSlice wall={tile.wall} c={tile.c} r={tile.r}>
            <WallContent
              state={state}
              res={res}
              skipWeb={!p.online}
              onItem={(id) => p.onItem(id, res.playlist?.id ?? res.layout?.id ?? null, 'wall')}
            />
          </WallSlice>
        ) : (
          <div className="player-idle">
            <Mark />
            <p>{tile.wall.name}</p>
            <p className="player-idle-sub">Nothing is set to play on this wall yet.</p>
          </div>
        )
      ) : layout ? (
        <LayoutPlayer
          layout={layout}
          playlists={state.playlists}
          media={state.media}
          skipWeb={!p.online}
          onZoneItem={(zoneId, mediaId) => {
            p.onZoneItem(zoneId, mediaId);
            // The largest zone stands in for the layout in single-item reports.
            if (zoneId === main?.id) p.onItem(mediaId, layout.id, res.source);
          }}
        />
      ) : res.playlist ? (
        <PlaylistPlayer playlist={res.playlist} media={state.media} skipWeb={!p.online} onItem={(id) => p.onItem(id, res.playlist!.id, res.source)} />
      ) : (
        <div className="player-idle">
          <Mark />
          <p>{screen.name}</p>
          <p className="player-idle-sub">Nothing is scheduled for this screen right now.</p>
        </div>
      )}
      {p.identify && (
        <div className="identify" role="status">
          <div className="identify-name">{tile ? `Tile ${tile.r * tile.wall.cols + tile.c + 1}` : screen.name}</div>
          <div className="identify-sub">
            {tile ? `${tile.wall.name} · column ${tile.c + 1}, row ${tile.r + 1} · ${screen.name}` : screen.location}
          </div>
        </div>
      )}
      {p.needTap && (
        <button type="button" className="fs-prompt" onClick={p.onTap} autoFocus>
          <span className="fs-prompt-card">
            <Mark size={40} />
            <strong>Tap anywhere to go full screen</strong>
            <span>Or press OK on the remote. Your admin asked this screen to fill the display.</span>
          </span>
        </button>
      )}
      {p.notice && <div className="player-notice" role="status">{p.notice}</div>}
      {/* No offline badge: the audience shouldn't see connection problems. The admin sees them instead. */}
      <div className="player-hint">Double-click for full screen</div>
    </div>
  );
}

/** If anything in the player crashes, show nothing alarming and restart from saved content. */
class Recover extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch() {
    window.setTimeout(() => window.location.reload(), 5000);
  }
  render() {
    return this.state.failed ? <div className="player stage-full" /> : this.props.children;
  }
}
