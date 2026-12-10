import { useEffect, useState } from 'react';
import { IconCalendar, IconLayout, IconMedia, IconOverview, IconPlaylist, IconScreen, IconWall } from './ui/icons';
import { Button, TextField } from './ui/adspace';
import { Logo } from './ui/Logo';
import { Toaster, toast } from './ui/toast';
import { UploadTray } from './components/UploadTray';
import { adminSync, resetDemo, startAdminSync } from './lib/store';
import { ApiError, fetchConfig, getAdminKey, onAuthRequired, setAdminKey, type ServerConfig } from './lib/api';
import { setUploadConfig } from './lib/upload';
import { Overview } from './pages/Overview';
import { MediaPage } from './pages/Media';
import { PlaylistsPage } from './pages/Playlists';
import { LayoutsPage } from './pages/Layouts';
import { WallsPage } from './pages/Walls';
import { SchedulesPage } from './pages/Schedules';
import { ScreensPage } from './pages/Screens';
import { PlayerPage } from './pages/Player';
import { CheckPage } from './pages/Check';

declare global {
  interface Window {
    __hideSplash?: () => void;
  }
}

function useHashRoute() {
  const read = () => window.location.hash.replace(/^#\/?/, '').split('/').filter(Boolean);
  const [route, setRoute] = useState(read);
  useEffect(() => {
    const on = () => setRoute(read());
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  return route;
}

export const go = (path: string) => {
  window.location.hash = `#/${path}`;
};

const NAV = [
  { path: '', label: 'Overview', icon: <IconOverview /> },
  { path: 'screens', label: 'Screens', icon: <IconScreen /> },
  { path: 'media', label: 'Media', icon: <IconMedia /> },
  { path: 'playlists', label: 'Playlists', icon: <IconPlaylist /> },
  { path: 'layouts', label: 'Layouts', icon: <IconLayout /> },
  { path: 'walls', label: 'Walls', icon: <IconWall /> },
  { path: 'schedules', label: 'Schedules', icon: <IconCalendar /> },
];

const TITLES: Record<string, string> = { '': 'Overview', screens: 'Screens', media: 'Media', playlists: 'Playlists', layouts: 'Layouts', walls: 'Video walls', schedules: 'Schedules' };

export function App() {
  const [section = '', param] = useHashRoute();
  if (section === 'player') return <PlayerShell param={param} />;
  if (section === 'check') return <PlayerShell check />;
  return <Admin section={section} param={param} />;
}

function PlayerShell({ param, check }: { param?: string; check?: boolean }) {
  useEffect(() => {
    window.__hideSplash?.();
  }, []);
  return check ? <CheckPage /> : <PlayerPage param={param} />;
}

type Phase = 'loading' | 'login' | 'ready' | 'offline';

function Admin({ section, param }: { section: string; param?: string }) {
  const [phase, setPhase] = useState<Phase>('loading');
  const [config, setConfig] = useState<ServerConfig | null>(null);

  async function connect() {
    try {
      const c = await fetchConfig();
      setConfig(c);
      setUploadConfig(c);
      if (c.auth && !getAdminKey()) return setPhase('login');
      await adminSync();
      startAdminSync();
      setPhase('ready');
    } catch (e) {
      setPhase(e instanceof ApiError && e.status === 401 ? 'login' : 'offline');
    }
  }

  useEffect(() => {
    connect();
    return onAuthRequired(() => {
      setAdminKey('');
      setPhase('login');
    });
  }, []);

  useEffect(() => {
    if (phase !== 'loading') window.__hideSplash?.();
  }, [phase]);

  useEffect(() => {
    document.title = `${TITLES[section] ?? 'InfoDotNet'} · InfoDotNet`;
    window.scrollTo({ top: 0 });
  }, [section]);

  if (phase === 'loading') return null;
  if (phase === 'login') return <Login onDone={connect} />;
  if (phase === 'offline')
    return (
      <div className="gate">
        <div className="gate-card">
          <Logo size={36} />
          <h1>Can’t reach the InfoDotNet server</h1>
          <p className="muted">Check your connection, then try again.</p>
          <Button variant="filled" onClick={() => { setPhase('loading'); connect(); }}>Try again</Button>
        </div>
      </div>
    );
  return <Shell section={section} param={param} config={config!} />;
}

function Login({ onDone }: { onDone: () => void }) {
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setAdminKey(password);
    try {
      await adminSync();
      onDone();
    } catch (err) {
      setAdminKey('');
      setError(err instanceof ApiError && err.status === 401 ? 'That password isn’t right. Try again.' : 'Can’t reach the server. Try again.');
      setBusy(false);
    }
  }
  return (
    <div className="gate">
      <form className="gate-card" onSubmit={submit}>
        <Logo size={36} />
        <h1>Sign in to InfoDotNet</h1>
        <p className="muted">Enter the admin password for this workspace.</p>
        <TextField label="Password" type="password" autoComplete="current-password" value={password} onChange={(e) => { setPassword(e.target.value); setError(''); }} autoFocus aria-invalid={!!error} />
        {error && <p className="error" role="alert">{error}</p>}
        <Button type="submit" variant="filled" size="lg" disabled={!password || busy}>{busy ? 'Signing in…' : 'Sign in'}</Button>
      </form>
    </div>
  );
}

function Shell({ section, param, config }: { section: string; param?: string; config: ServerConfig }) {
  const [confirmReset, setConfirmReset] = useState(false);
  const missing = config.onVercel ? [config.storage === 'memory' && 'Upstash Redis', !config.blob && 'Vercel Blob'].filter(Boolean) : [];

  async function reset() {
    try {
      await resetDemo();
      toast('Demo data reset');
    } catch {
      toast('Couldn’t reset. Try again.');
    }
    setConfirmReset(false);
    go('');
  }

  return (
    <div className="shell">
      <a className="skip-link" href="#main">Skip to content</a>
      <aside className="sidebar">
        <a className="brand" href="#/" aria-label="InfoDotNet overview">
          <Logo size={30} />
        </a>
        <nav className="nav" aria-label="Sections">
          {NAV.map((n) => (
            <a key={n.path} href={`#/${n.path}`} className="nav-item" aria-current={section === n.path ? 'page' : undefined}>
              {n.icon}
              <span className="nav-label">{n.label}</span>
            </a>
          ))}
        </nav>
        <div className="sidebar-foot">
          <p className="demo-note">{config.storage === 'redis' ? 'Demo workspace, saved in the cloud.' : 'Local mode: data lives on this server until it restarts.'}</p>
          {confirmReset ? (
            <div className="reset-confirm">
              <span>Erase all changes and restore the sample data on every screen?</span>
              <div className="row-gap">
                <Button size="sm" variant="destructive" onClick={reset}>Reset</Button>
                <Button size="sm" onClick={() => setConfirmReset(false)}>Cancel</Button>
              </div>
            </div>
          ) : (
            <Button size="sm" variant="plain" onClick={() => setConfirmReset(true)}>Reset demo data</Button>
          )}
          {config.auth && (
            <Button size="sm" variant="plain" onClick={() => { setAdminKey(''); location.reload(); }}>Sign out</Button>
          )}
        </div>
      </aside>
      <main className="content" id="main" tabIndex={-1}>
        {__ADMIN_BUILD_LABEL__ && <p className="ds-build-label">{__ADMIN_BUILD_LABEL__}</p>}
        {missing.length > 0 && (
          <div className="setup-banner" role="alert">
            <strong>Finish setup in Vercel.</strong> Connect {missing.join(' and ')} to this project, then redeploy. Until then, changes and uploads won’t be saved reliably.
          </div>
        )}
        <div className="route" key={section}>
          {section === '' && <Overview />}
          {section === 'screens' && <ScreensPage selectedId={param} />}
          {section === 'media' && <MediaPage />}
          {section === 'playlists' && <PlaylistsPage selectedId={param} />}
          {section === 'layouts' && <LayoutsPage selectedId={param} />}
          {section === 'walls' && <WallsPage selectedId={param} />}
          {section === 'schedules' && <SchedulesPage />}
        </div>
      </main>
      <UploadTray />
      <Toaster />
    </div>
  );
}
