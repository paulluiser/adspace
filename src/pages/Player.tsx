import { useEffect, useRef, useState } from 'react';
import { hasState, loadPlayerCache, playerGoodbye, playerSync, useStore, type PlayerCommand } from '../lib/store';
import { PAIR_TTL_MS, pollPairing, requestPairingCode } from '../lib/live';
import { resolveForScreen } from '../lib/schedule';
import { PlaylistPlayer } from '../components/PlaylistPlayer';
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

export function PlayerPage({ param }: { param?: string }) {
  const token = param === 'new' ? null : param ?? readDevice();

  useEffect(() => {
    document.title = 'AdSpace Player';
  }, []);

  if (!token) return <Pairing />;
  return <Playback key={token} token={token} />;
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
        setProblem('Can’t reach AdSpace. Retrying…');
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
        <p className="pair-lead">To connect this screen, open AdSpace and choose Add screen. Then enter this code.</p>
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
  const meta = useRef({ playlistId: null as string | null, source: 'none' as 'schedule' | 'default' | 'none' });
  const syncNow = useRef<() => void>(() => {});
  const seen = useRef(new Set<string>());
  const instance = useRef(crypto.randomUUID?.() ?? Math.random().toString(36).slice(2));

  // Poll the server: heartbeat out, updates and commands back.
  useEffect(() => {
    loadPlayerCache();
    if (hasState()) setReady(true);
    let alive = true;
    let timer: number | undefined;
    const tick = async () => {
      window.clearTimeout(timer);
      try {
        const res = await playerSync(token, instance.current, {
          playlistId: meta.current.playlistId,
          mediaId: mediaId.current,
          source: meta.current.source,
          width: window.innerWidth,
          height: window.innerHeight,
          online: navigator.onLine,
          fullscreen: !!document.fullscreenElement,
          visible: document.visibilityState === 'visible',
        });
        if (!alive) return;
        setOnline(true);
        if (res.unpaired) {
          if (readDevice() === token) saveDevice(null);
          window.location.hash = '#/player/new';
          return;
        }
        setReady(hasState());
        res.commands.forEach(run);
      } catch {
        if (alive) setOnline(false);
      }
      if (alive) timer = window.setTimeout(tick, 3500);
    };
    syncNow.current = () => void tick();
    tick();
    // Report closing right away, and report hide/show without waiting for the next poll.
    const bye = () => playerGoodbye(token, instance.current);
    const onVisibility = () => void tick();
    window.addEventListener('pagehide', bye);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      alive = false;
      window.clearTimeout(timer);
      window.removeEventListener('pagehide', bye);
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
      document.exitFullscreen?.().catch(() => {});
    }
  }

  // Browsers only allow full screen after a tap or key press, so a remote
  // request that is refused turns into a prompt on the screen itself.
  function enterFullscreen(fromTap = false) {
    const el = document.documentElement;
    if (document.fullscreenElement) return setNeedTap(false);
    const unsupported = () => {
      setNeedTap(false);
      setNotice('This browser can’t switch to full screen. Use kiosk mode or the display’s own full-screen setting.');
      window.setTimeout(() => setNotice(''), 7000);
    };
    if (!el.requestFullscreen || document.fullscreenEnabled === false) return unsupported();
    el.requestFullscreen()
      .then(() => setNeedTap(false))
      .catch(() => (fromTap ? unsupported() : setNeedTap(true)));
  }

  useEffect(() => {
    const report = () => {
      if (document.fullscreenElement) setNeedTap(false);
      syncNow.current();
    };
    document.addEventListener('fullscreenchange', report);
    return () => document.removeEventListener('fullscreenchange', report);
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
          <p className="pair-foot">{online ? 'Connecting…' : 'Can’t reach AdSpace. Retrying…'}</p>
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
      onItem={(id, playlistId, source) => {
        mediaId.current = id;
        meta.current = { playlistId, source };
      }}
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
  onItem: (mediaId: string | null, playlistId: string | null, source: 'schedule' | 'default' | 'none') => void;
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
    if (screen) document.title = `${screen.name} · AdSpace Player`;
  }, [screen?.name]);

  if (!screen) return <div className="player stage-full" />;
  const res = resolveForScreen(state, screen);
  if (!res.playlist) p.onItem(null, null, 'none');

  return (
    <div className="player stage-full" onDoubleClick={p.onTap}>
      {res.playlist ? (
        <PlaylistPlayer playlist={res.playlist} media={state.media} onItem={(id) => p.onItem(id, res.playlist!.id, res.source)} />
      ) : (
        <div className="player-idle">
          <Mark />
          <p>{screen.name}</p>
          <p className="player-idle-sub">Nothing is scheduled for this screen right now.</p>
        </div>
      )}
      {p.identify && (
        <div className="identify" role="status">
          <div className="identify-name">{screen.name}</div>
          <div className="identify-sub">{screen.location}</div>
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
      {!p.online && <div className="offline-badge">Offline · playing saved content</div>}
      <div className="player-hint">Double-click for full screen</div>
    </div>
  );
}
