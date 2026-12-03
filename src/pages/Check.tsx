import { useEffect, useState } from 'react';
import { detectCaps } from '../lib/caps';
import { Logo } from '../ui/Logo';

/**
 * #/check: open this on any TV or device before installing to see whether it
 * can run InfoDotNet and which features work. No sign-in needed.
 */
export function CheckPage() {
  const caps = detectCaps();
  const [server, setServer] = useState<'checking' | 'ok' | 'fail'>('checking');
  useEffect(() => {
    document.title = 'Device check · InfoDotNet';
    fetch('/api/config', { cache: 'no-store' })
      .then((r) => setServer(r.ok ? 'ok' : 'fail'))
      .catch(() => setServer('fail'));
  }, []);

  const rows: { label: string; ok: boolean | null; good: string; bad: string; required?: boolean }[] = [
    { label: 'Runs InfoDotNet', ok: true, good: caps.modern ? 'Modern browser' : 'Older browser: uses the compatibility version', bad: '', required: true },
    { label: 'Reaches the InfoDotNet server', ok: server === 'checking' ? null : server === 'ok', good: 'Connected', bad: 'Can’t connect. Check the network or firewall.', required: true },
    { label: 'Remembers pairing after a restart', ok: caps.storage, good: 'Yes', bad: 'No: storage is blocked (private mode?). Use the screen’s player link as the start page.', required: true },
    { label: 'Plays without internet', ok: caps.offline, good: 'Yes: ads are saved on the device', bad: 'No: plays only while online' },
    { label: 'Plays MP4 video (H.264)', ok: caps.video, good: 'Yes', bad: 'No: use image slides on this device' },
    { label: 'Shows WebP images', ok: caps.webp, good: 'Yes', bad: 'No: InfoDotNet uses JPEG copies of the samples; upload JPEG or PNG' },
    { label: 'Full screen from InfoDotNet', ok: caps.fullscreen, good: 'Yes (may need one tap)', bad: 'No: use the TV’s own full-screen or kiosk setting' },
  ];
  const blocking = rows.filter((r) => r.required && r.ok === false);
  const verdict =
    server === 'checking'
      ? 'Checking…'
      : blocking.length
        ? 'This device can’t run InfoDotNet reliably yet.'
        : caps.offline
          ? 'This device can run InfoDotNet, including offline playback.'
          : 'This device can run InfoDotNet while online. Offline playback isn’t supported.';

  return (
    <div className="check-page">
      <div className="check-card">
        <Logo size={36} />
        <h1>Device check</h1>
        <p className={`check-verdict ${blocking.length ? 'is-bad' : server === 'checking' ? '' : 'is-good'}`} role="status">{verdict}</p>
        <ul className="check-list">
          {rows.map((r) => (
            <li key={r.label}>
              <span className={`check-mark ${r.ok === null ? 'is-wait' : r.ok ? 'is-ok' : 'is-no'}`} aria-hidden="true">{r.ok === null ? '…' : r.ok ? '✓' : '✕'}</span>
              <div>
                <strong>{r.label}</strong>
                <span>{r.ok === null ? 'Checking…' : r.ok ? r.good : r.bad}</span>
              </div>
            </li>
          ))}
        </ul>
        <dl className="check-device">
          <div><dt>Browser</dt><dd>{caps.browser}</dd></div>
          <div><dt>Platform</dt><dd>{caps.platform}</dd></div>
          <div><dt>Screen</dt><dd>{caps.screen}</dd></div>
          <div><dt>Mode</dt><dd>{caps.lite ? 'Lite (lighter effects for this hardware)' : 'Full effects'}</dd></div>
        </dl>
        <p className="check-next">
          Ready? Open <strong>{location.host}/#/player</strong> on this device to show a pairing code.
        </p>
      </div>
    </div>
  );
}
